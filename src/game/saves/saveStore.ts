/**
 * Persistência versionada com suporte a migração de saves antigos (Fase 5 & Fase 8).
 * Garante reconstrução determinística do universo e continuidade após salvar e recarregar.
 */

import type { McrCosmologyState } from '../cosmology/mcrEngine';
import { createInitialAutonomousExpansionState } from '../expansion/autonomousExpansion64';
import type {
  AutonomousExpansionState,
  CombatLogStats,
  DiscoveryEntry,
  TomasPlayerTelemetry,
  WorldTravelSaveState,
} from '../expansion/contracts';
import type { WorldSocietyState } from '../expansion/cowilaCosmicPlanner';
import type { PlanetEcologyState } from '../ecology/ecologyEngine';
import type { CharacterProfile } from '../characters/core/characterTypes';
import { normalizeAndValidateCharacter } from '../characters/creator/characterCreator';
import type { OpeningProgress } from '../opening/openingFlow';
import type { AaaGraphicsSettings, CngMode } from '../rendering/cng';
import {
  normalizeSpacecraftState,
  type FleetExpedition,
  type SpacecraftState,
} from '../space/spacecraftSystem';

export const SAVE_STORAGE_KEY = 'tomas.vagabundo.expansion.save';
export const SAVE_SCHEMA_VERSION = 3 as const;

export interface FullGameSavePayload {
  schemaVersion: number;
  savedAt: number;
  cngMode: CngMode;
  opening: OpeningProgress;
  telemetry: TomasPlayerTelemetry;
  spacecraft: SpacecraftState;
  travelState: WorldTravelSaveState;
  mcr: McrCosmologyState;
  exploredUniverseIds?: string[];
  autonomous?: AutonomousExpansionState;
  discoveries: DiscoveryEntry[];
  societiesByWorld: Record<string, WorldSocietyState>;
  ecologyByWorld?: Record<string, PlanetEcologyState>;
  fleetExpeditions?: FleetExpedition[];
  combatStats?: CombatLogStats;
  characterProfile?: CharacterProfile;
  savedCharacters?: CharacterProfile[];
  unlockedCharacterIds?: string[];
  aaaGraphics?: AaaGraphicsSettings;
}

/**
 * Migra saves v1/v2 (ex.: saves apenas de Cidade da Quarentena ou pré-MCR)
 * para o formato atual sem perder descobertas, mundos/universos explorados ou construções.
 */
export function migrateSavePayload(
  raw: unknown,
  defaults: Omit<FullGameSavePayload, 'schemaVersion' | 'savedAt'>,
): FullGameSavePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;
  if (version < 1 || version > SAVE_SCHEMA_VERSION) return null;

  const rawTelemetry =
    obj.telemetry && typeof obj.telemetry === 'object'
      ? (obj.telemetry as Partial<TomasPlayerTelemetry>)
      : {};

  const telemetry: TomasPlayerTelemetry = {
    ...defaults.telemetry,
    ...rawTelemetry,
    activeFormId: rawTelemetry.activeFormId ?? defaults.telemetry.activeFormId,
    unlockedForms: Array.isArray(rawTelemetry.unlockedForms)
      ? rawTelemetry.unlockedForms
      : defaults.telemetry.unlockedForms,
    inventory: {
      ...defaults.telemetry.inventory,
      ...(rawTelemetry.inventory ?? {}),
    },
  };

  const discoveriesRaw = Array.isArray(obj.discoveries) ? obj.discoveries : [];
  const discoveries: DiscoveryEntry[] = discoveriesRaw
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d) => ({
      id: String(d.id ?? ''),
      worldId: String(d.worldId ?? 'quarantine-city'),
      worldName: String(d.worldName ?? 'Mundo Catalogado'),
      compactCode: String(d.compactCode ?? 'u-000001-g-000001-s-000001-p-000001'),
      kind: (d.kind as DiscoveryEntry['kind']) ?? 'flora',
      name: String(d.name ?? 'Espécime'),
      scientificName: String(d.scientificName ?? 'Spec. indeterminata'),
      notes: String(d.notes ?? ''),
      discoveredBy: String(d.discoveredBy ?? 'Tomas'),
      visibility: d.visibility === 'public' ? 'public' : 'private',
      unlocksFormId: d.unlocksFormId as DiscoveryEntry['unlocksFormId'],
      rewardCredits: Number(d.rewardCredits ?? 150),
      rewardResource: (d.rewardResource as DiscoveryEntry['rewardResource']) ?? 'carbon',
      rewardAmount: Number(d.rewardAmount ?? 10),
      scannedAt: Number(d.scannedAt ?? Date.now()),
    }));

  const rawTravel =
    obj.travelState && typeof obj.travelState === 'object'
      ? (obj.travelState as WorldTravelSaveState)
      : defaults.travelState;

  const travelState: WorldTravelSaveState = {
    activeWorldId: rawTravel.activeWorldId ?? defaults.travelState.activeWorldId,
    worlds: rawTravel.worlds && typeof rawTravel.worlds === 'object' ? rawTravel.worlds : defaults.travelState.worlds,
    exploredWorlds:
      rawTravel.exploredWorlds && typeof rawTravel.exploredWorlds === 'object'
        ? rawTravel.exploredWorlds
        : defaults.travelState.exploredWorlds ?? {},
    currentSector:
      rawTravel.currentSector && typeof rawTravel.currentSector === 'object'
        ? rawTravel.currentSector
        : defaults.travelState.currentSector ?? { galaxyIndex: 0, x: 0, y: 0, z: 0 },
    returnAnchor: rawTravel.returnAnchor,
  };

  const mcr: McrCosmologyState =
    obj.mcr && typeof obj.mcr === 'object'
      ? (obj.mcr as McrCosmologyState)
      : defaults.mcr;

  const exploredUniverseIds = Array.isArray(obj.exploredUniverseIds)
    ? Array.from(new Set(obj.exploredUniverseIds.map((u) => String(u))))
    : Array.from(new Set([mcr.activeUniverseId, ...(defaults.exploredUniverseIds ?? [])]));

  const rawAuto =
    obj.autonomous && typeof obj.autonomous === 'object'
      ? (obj.autonomous as Partial<AutonomousExpansionState>)
      : null;
  const fallbackAuto = defaults.autonomous ?? createInitialAutonomousExpansionState();
  const autonomous: AutonomousExpansionState = {
    ...fallbackAuto,
    ...(rawAuto ?? {}),
    recentFrontier: Array.isArray(rawAuto?.recentFrontier)
      ? rawAuto.recentFrontier.slice(0, 8)
      : fallbackAuto.recentFrontier,
    recentAstros: Array.isArray(rawAuto?.recentAstros)
      ? rawAuto.recentAstros.slice(0, 16)
      : fallbackAuto.recentAstros,
    currentSector:
      rawAuto?.currentSector && typeof rawAuto.currentSector === 'object'
        ? rawAuto.currentSector
        : fallbackAuto.currentSector,
  };

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: typeof obj.savedAt === 'number' ? obj.savedAt : Date.now(),
    cngMode:
      obj.cngMode === 'auto' ||
      obj.cngMode === 'enhanced' ||
      obj.cngMode === 'balanced' ||
      obj.cngMode === 'compatibility'
        ? obj.cngMode
        : defaults.cngMode,
    opening:
      obj.opening && typeof obj.opening === 'object'
        ? (obj.opening as OpeningProgress)
        : defaults.opening,
    telemetry,
    spacecraft:
      obj.spacecraft && typeof obj.spacecraft === 'object'
        ? normalizeSpacecraftState({
            ...defaults.spacecraft,
            ...(obj.spacecraft as Partial<SpacecraftState>),
          })
        : normalizeSpacecraftState(defaults.spacecraft),
    travelState,
    mcr,
    exploredUniverseIds,
    autonomous,
    discoveries,
    societiesByWorld:
      obj.societiesByWorld && typeof obj.societiesByWorld === 'object'
        ? { ...defaults.societiesByWorld, ...(obj.societiesByWorld as Record<string, WorldSocietyState>) }
        : defaults.societiesByWorld,
    ecologyByWorld:
      obj.ecologyByWorld && typeof obj.ecologyByWorld === 'object'
        ? (obj.ecologyByWorld as Record<string, PlanetEcologyState>)
        : defaults.ecologyByWorld,
    fleetExpeditions: Array.isArray(obj.fleetExpeditions)
      ? (obj.fleetExpeditions as FleetExpedition[]).slice(0, 12)
      : defaults.fleetExpeditions,
    combatStats:
      obj.combatStats && typeof obj.combatStats === 'object'
        ? (obj.combatStats as CombatLogStats)
        : defaults.combatStats,
    characterProfile:
      obj.characterProfile && typeof obj.characterProfile === 'object'
        ? normalizeAndValidateCharacter(obj.characterProfile as CharacterProfile).profile
        : defaults.characterProfile,
    savedCharacters: Array.isArray(obj.savedCharacters)
      ? (obj.savedCharacters as CharacterProfile[])
          .slice(0, 24)
          .map((c) => normalizeAndValidateCharacter(c).profile)
      : defaults.savedCharacters,
    unlockedCharacterIds: Array.isArray(obj.unlockedCharacterIds)
      ? Array.from(new Set(obj.unlockedCharacterIds.map((id) => String(id))))
      : defaults.unlockedCharacterIds,
    aaaGraphics:
      obj.aaaGraphics && typeof obj.aaaGraphics === 'object'
        ? {
            ...(defaults.aaaGraphics ?? {}),
            ...(obj.aaaGraphics as Partial<AaaGraphicsSettings>),
          } as AaaGraphicsSettings
        : defaults.aaaGraphics,
  };
}

export function loadSavedGameState(
  defaults: Omit<FullGameSavePayload, 'schemaVersion' | 'savedAt'>,
): FullGameSavePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    return migrateSavePayload(JSON.parse(raw), defaults);
  } catch {
    return null;
  }
}

export function saveGameState(payload: Omit<FullGameSavePayload, 'schemaVersion' | 'savedAt'>): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const full: FullGameSavePayload = {
      ...payload,
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(full));
    return true;
  } catch {
    return false;
  }
}

export function exportSaveSnapshotJson(
  payload: Omit<FullGameSavePayload, 'schemaVersion' | 'savedAt'>,
): string {
  const full: FullGameSavePayload = {
    ...payload,
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: Date.now(),
  };
  return JSON.stringify(full, null, 2);
}

export function importSaveSnapshotJson(
  jsonText: string,
  defaults: Omit<FullGameSavePayload, 'schemaVersion' | 'savedAt'>,
): FullGameSavePayload | null {
  try {
    const parsed = JSON.parse(jsonText);
    return migrateSavePayload(parsed, defaults);
  } catch {
    return null;
  }
}

export function clearSavedGameState(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}
