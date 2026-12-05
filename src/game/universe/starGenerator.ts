/**
 * Módulo 1 — Gerador Estelar e Arquitetura Única de Sistema Solar & Lunar.
 * Determina tipo espectral, massa, luminosidade, temperatura efetiva, raio, idade,
 * estágio evolutivo, atividade de flares, sistema binário eventual e assinatura
 * orbital/lunar única (para que nenhum sistema procedural copie outro).
 */

import type {
  StarEvolutionStage,
  StarProfile,
  StarSpectralClass,
} from '../expansion/contracts';

interface StellarArchetype {
  spectralCode: string;
  spectralClass: StarSpectralClass;
  massRange: [number, number];
  tempRangeK: [number, number];
  colorHex: number;
  flareBase: number;
  weight: number;
}

const STELLAR_ARCHETYPES: readonly StellarArchetype[] = [
  {
    spectralCode: 'M4V–M6V',
    spectralClass: 'M5 Red Dwarf',
    massRange: [0.11, 0.48],
    tempRangeK: [2550, 3550],
    colorHex: 0xfb7185,
    flareBase: 0.72,
    weight: 28,
  },
  {
    spectralCode: 'K2V–K7V',
    spectralClass: 'K5 Amber',
    massRange: [0.52, 0.84],
    tempRangeK: [3900, 5150],
    colorHex: 0xf97316,
    flareBase: 0.36,
    weight: 24,
  },
  {
    spectralCode: 'G0V–G8V',
    spectralClass: 'G2 Yellow',
    massRange: [0.88, 1.12],
    tempRangeK: [5350, 6050],
    colorHex: 0xfde047,
    flareBase: 0.22,
    weight: 20,
  },
  {
    spectralCode: 'F2V–F8V',
    spectralClass: 'F4 White-Gold',
    massRange: [1.15, 1.48],
    tempRangeK: [6150, 7250],
    colorHex: 0xfef9c3,
    flareBase: 0.26,
    weight: 12,
  },
  {
    spectralCode: 'E8V',
    spectralClass: 'E8 Emerald',
    massRange: [1.22, 1.56],
    tempRangeK: [6400, 7400],
    colorHex: 0x34d399,
    flareBase: 0.29,
    weight: 6,
  },
  {
    spectralCode: 'A0V–A5V',
    spectralClass: 'A2 Blue-White',
    massRange: [1.55, 2.25],
    tempRangeK: [7600, 9900],
    colorHex: 0xe0f2fe,
    flareBase: 0.38,
    weight: 5,
  },
  {
    spectralCode: 'O4V–B1V',
    spectralClass: 'O1 Blue',
    massRange: [2.4, 5.2],
    tempRangeK: [12500, 26000],
    colorHex: 0x38bdf8,
    flareBase: 0.84,
    weight: 3,
  },
  {
    spectralCode: 'M2III',
    spectralClass: 'M2 Red Giant',
    massRange: [0.95, 1.8],
    tempRangeK: [3100, 3800],
    colorHex: 0xef4444,
    flareBase: 0.65,
    weight: 2,
  },
];

const ORBIT_ARCHITECTURES = [
  'Cadeia Ressonante Compacta (Estilo TRAPPIST)',
  'Sistema Solar Clássico (Rochosos Internos + Gigantes Externos)',
  'Júpiter Quente + Exoluas Migratórias',
  'Arquitetura Dual com Cinturão Gelado Amplo',
  'Sistema Excêntrico Perturbado de Alta Inclinação',
  'Carrossel Lunar Denso ao Redor de Super-Mundos',
] as const;

const LUNAR_ARCHITECTURES = [
  'Luas Pastoras & Anéis Silicáticos',
  'Luas Oceânicas Subsuperficiais Aquecidas por Maré',
  'Satélites Vulcânicos Ressonantes (Estilo Io)',
  'Captura Irregular & Fragmentos Criogênicos',
  'Sistema Binário Planeta–Lua Equilibrado',
  'Série Lunar Seca de Cratera Primordial',
] as const;

function splitU64(seed: bigint): { val: bigint; next: bigint } {
  const next = BigInt.asUintN(64, seed + 0x9e3779b97f4a7c15n);
  let z = next;
  z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
  z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn);
  z = BigInt.asUintN(64, z ^ (z >> 31n));
  return { val: z, next };
}

function frac(u: bigint, shift: bigint): number {
  return Number((u >> shift) & 0xfffn) / 4095;
}

export function generateStarProfile(
  systemSeed64: bigint,
  override?: Partial<StarProfile>,
): StarProfile {
  const s1 = splitU64(systemSeed64 ^ 0x4b72e68c9a11f033n);
  const s2 = splitU64(s1.next);
  const s3 = splitU64(s2.next);

  const totalWeight = STELLAR_ARCHETYPES.reduce((acc, a) => acc + a.weight, 0);
  let pick = Number(s1.val % BigInt(totalWeight));
  let arch = STELLAR_ARCHETYPES[2];
  for (const item of STELLAR_ARCHETYPES) {
    if (pick < item.weight) {
      arch = item;
      break;
    }
    pick -= item.weight;
  }

  if (override?.spectralClass) {
    const matched = STELLAR_ARCHETYPES.find((a) => a.spectralClass === override.spectralClass);
    if (matched) arch = matched;
  }

  const massSolar = Number(
    (
      override?.massSolar ??
      arch.massRange[0] + frac(s1.val, 12n) * (arch.massRange[1] - arch.massRange[0])
    ).toFixed(3),
  );
  const effectiveTempK = Math.round(
    override?.effectiveTempK ??
      arch.tempRangeK[0] + frac(s1.val, 24n) * (arch.tempRangeK[1] - arch.tempRangeK[0]),
  );

  // Sequência Principal aproximada: L ∝ M^3.5 (com escalas de anã vermelha e gigante vermelha)
  let luminositySolar: number;
  let radiusSolar: number;
  let evolutionStage: StarEvolutionStage = 'Sequência Principal';
  if (arch.spectralClass === 'M2 Red Giant') {
    evolutionStage = 'Gigante Vermelha';
    radiusSolar = Number((18 + frac(s2.val, 8n) * 34).toFixed(2));
    luminositySolar = Number(
      (Math.pow(radiusSolar, 2) * Math.pow(effectiveTempK / 5778, 4)).toFixed(2),
    );
  } else {
    const rawL =
      massSolar < 0.43
        ? 0.23 * Math.pow(massSolar, 2.3)
        : massSolar < 2.0
          ? Math.pow(massSolar, 3.6)
          : 1.4 * Math.pow(massSolar, 3.2);
    luminositySolar = Number(Math.max(0.0004, override?.luminositySolar ?? rawL).toFixed(5));
    radiusSolar = Number(
      Math.max(
        0.12,
        Math.sqrt(luminositySolar) / Math.pow(effectiveTempK / 5778, 2),
      ).toFixed(3),
    );
  }

  const mainSeqLifetimeGyr = Math.min(80, 10 / Math.pow(Math.max(0.12, massSolar), 2.5));
  const ageGyr = Number(
    (
      override?.ageGyr ??
      (evolutionStage === 'Gigante Vermelha'
        ? Math.min(12.8, mainSeqLifetimeGyr * 0.96)
        : 0.4 + frac(s2.val, 20n) * Math.min(11.8, mainSeqLifetimeGyr * 0.85))
    ).toFixed(2),
  );
  if (evolutionStage !== 'Gigante Vermelha' && ageGyr < 0.55) {
    evolutionStage = 'Pré-Sequência';
  } else if (evolutionStage !== 'Gigante Vermelha' && ageGyr > mainSeqLifetimeGyr * 0.82) {
    evolutionStage = 'Subgigante';
  }

  const isBinary = override?.isBinary ?? Number((s3.val >> 4n) % 6n) === 0;
  const companionLuminositySolar = isBinary
    ? Number((luminositySolar * (0.14 + frac(s3.val, 16n) * 0.42)).toFixed(4))
    : undefined;
  const companionSpectral = isBinary
    ? STELLAR_ARCHETYPES[Number((s3.val >> 28n) % 4n)].spectralCode
    : undefined;

  const flareActivityIndex = Number(
    Math.min(
      1,
      Math.max(0.05, arch.flareBase * (ageGyr < 1.5 ? 1.25 : 0.92) + (frac(s2.val, 36n) - 0.5) * 0.2),
    ).toFixed(2),
  );

  const orbitArchIdx = Number((s3.val >> 8n) % BigInt(ORBIT_ARCHITECTURES.length));
  const lunarArchIdx = Number((s3.val >> 14n) % BigInt(LUNAR_ARCHITECTURES.length));

  return {
    spectralCode: override?.spectralCode ?? arch.spectralCode,
    spectralClass: override?.spectralClass ?? arch.spectralClass,
    massSolar,
    luminositySolar:
      override?.luminositySolar ??
      Number(
        (luminositySolar + (companionLuminositySolar ? companionLuminositySolar * 0.75 : 0)).toFixed(5),
      ),
    effectiveTempK,
    radiusSolar,
    ageGyr,
    evolutionStage,
    flareActivityIndex,
    isBinary,
    companionSpectral,
    companionLuminositySolar,
    starColorHex: override?.starColorHex ?? arch.colorHex,
    orbitArchitectureLabel: override?.orbitArchitectureLabel ?? ORBIT_ARCHITECTURES[orbitArchIdx],
    lunarArchitectureLabel: override?.lunarArchitectureLabel ?? LUNAR_ARCHITECTURES[lunarArchIdx],
  };
}

export interface UniqueSystemOrbitalSlot {
  distanceAu: number;
  eccentricity: number;
  inclinationDeg: number;
  isMoon: boolean;
  parentBodyIdx?: number;
  preferGasGiant: boolean;
  preferIceGiant: boolean;
  moonFlavor: 'ice-ocean' | 'volcanic-io' | 'dry-cratered' | 'captured';
}

/**
 * Gera um layout orbital & lunar único para um sistema (1..6 corpos),
 * evitando espaçamentos repetidos entre sistemas diferentes e ajustando a escala em UA à luminosidade da estrela.
 */
export function generateUniqueSystemOrbitalLayout(
  systemSeed64: bigint,
  star: StarProfile,
  bodiesCount: number,
): UniqueSystemOrbitalSlot[] {
  const slots: UniqueSystemOrbitalSlot[] = [];
  const sArch = splitU64(systemSeed64 ^ 0xd1b54a32d192ed03n);
  const hzCenter = Math.sqrt(Math.max(0.0003, star.luminositySolar));
  const archKind = Number(sArch.val % 6n);

  // Escala inicial em UA proporcional à luminosidade estelar (mas com dispersão única por sistema)
  const innerFloor = Math.max(0.035, hzCenter * (0.22 + frac(sArch.val, 8n) * 0.25));
  let cursorAu = innerFloor;
  let cursorState = sArch.next;
  let lastPlanetIdx = 0;
  let lastPlanetAu = innerFloor;
  let lastPlanetGiant = false;

  for (let idx = 0; idx < bodiesCount; idx++) {
    const step = splitU64(cursorState);
    cursorState = step.next;

    // Decisão lunar única por sistema: gigantes ou super-mundos têm maior chance de gerar sistemas lunares próprios
    const moonChanceBase = idx === 0 ? 0 : lastPlanetGiant ? 0.62 : archKind === 5 ? 0.55 : 0.26;
    const isMoon = idx > 0 && frac(step.val, 4n) < moonChanceBase;

    if (isMoon) {
      const parentSlot = slots[lastPlanetIdx];
      const moonOffset = 0.002 + frac(step.val, 16n) * 0.008;
      const moonFlavorIdx = Number((step.val >> 28n) % 4n);
      const moonFlavor: UniqueSystemOrbitalSlot['moonFlavor'] =
        moonFlavorIdx === 0
          ? 'ice-ocean'
          : moonFlavorIdx === 1
            ? 'volcanic-io'
            : moonFlavorIdx === 2
              ? 'dry-cratered'
              : 'captured';
      slots.push({
        distanceAu: Number((lastPlanetAu + moonOffset).toFixed(4)),
        eccentricity: Number((0.005 + frac(step.val, 32n) * 0.09).toFixed(4)),
        inclinationDeg: Number((((frac(step.val, 40n) - 0.5) * (moonFlavor === 'captured' ? 24 : 9))).toFixed(2)),
        isMoon: true,
        parentBodyIdx: lastPlanetIdx,
        preferGasGiant: false,
        preferIceGiant: false,
        moonFlavor,
      });
      if (parentSlot) {
        lastPlanetGiant = parentSlot.preferGasGiant || parentSlot.preferIceGiant;
      }
      continue;
    }

    if (idx > 0) {
      // Progressão tipo Titius-Bode única por sistema
      const ratio =
        archKind === 0
          ? 1.32 + frac(step.val, 12n) * 0.35
          : archKind === 2
            ? 1.65 + frac(step.val, 12n) * 1.1
            : 1.48 + frac(step.val, 12n) * 0.85;
      cursorAu = Number((cursorAu * ratio).toFixed(3));
    }

    // Linha do gelo (snow line) ~ 2.7 * sqrt(L) UA favorece gigantes gasosos/gelados
    const snowLineAu = 2.7 * hzCenter;
    const hotJupiterTrigger = archKind === 2 && idx === 0 && frac(step.val, 20n) < 0.7;
    const preferGasGiant =
      hotJupiterTrigger ||
      (cursorAu >= snowLineAu * 0.85 && cursorAu <= snowLineAu * 4.5 && frac(step.val, 24n) < 0.65);
    const preferIceGiant = !preferGasGiant && cursorAu > snowLineAu * 2.4 && frac(step.val, 28n) < 0.68;

    const eccScale = archKind === 4 ? 0.32 : 0.14;
    const eccentricity = Number((0.006 + frac(step.val, 32n) * eccScale).toFixed(4));
    const incScale = archKind === 4 ? 18 : 7.5;
    const inclinationDeg = Number((((frac(step.val, 42n) - 0.5) * 2 * incScale)).toFixed(2));

    slots.push({
      distanceAu: Number(Math.min(48, cursorAu).toFixed(3)),
      eccentricity,
      inclinationDeg,
      isMoon: false,
      preferGasGiant,
      preferIceGiant,
      moonFlavor: 'dry-cratered',
    });

    lastPlanetIdx = idx;
    lastPlanetAu = cursorAu;
    lastPlanetGiant = preferGasGiant || preferIceGiant;
  }

  return slots;
}
