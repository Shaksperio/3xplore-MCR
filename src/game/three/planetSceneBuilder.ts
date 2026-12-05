import * as THREE from 'three';
import type {
  DiscoveryEntry,
  PlanetDefinition,
  ReadyConstructionPlacement,
  ResourceId,
} from '../expansion/contracts';
import { createSeededRng } from '../expansion/proceduralUniverse';
import type { OrganicFormId } from '../opening/openingFlow';
import { sampleGeologyAwareTerrainHeight } from '../planets/planetTerrain';
import type { GraphicsProfile } from '../rendering/cng';
import {
  ChunkContentStreamer,
  ChunkGridManager,
  ColliderRegistry,
  createChunkRng,
  makeChunkObjectId,
} from '../world/chunkCollisionManager';
import { createApprovedModuleMesh, getModuleColliderSpecs } from './moduleMeshes';
import {
  createBiomeTerrainTextures,
  createRockPbrTextures,
  createWaterCausticsTexture,
} from './proceduralTextures';
import { SpaceshipRig } from './spaceshipRig';

export interface ScannableTargetData {
  discovery: Omit<DiscoveryEntry, 'scannedAt'>;
  scanned: boolean;
}

export interface MinableTargetData {
  resourceId: ResourceId;
  amount: number;
  hp: number;
  maxHp: number;
}

export interface RoamingCreature {
  id: string;
  group: THREE.Group;
  originX: number;
  originZ: number;
  radius: number;
  speed: number;
  phase: number;
  isSentinel: boolean;
  legs: THREE.Mesh[];
  head?: THREE.Mesh;
  wings?: THREE.Mesh[];
  scanCone?: THREE.Mesh;
}

export interface PlanetSceneUpdateOptions {
  sunLight?: THREE.DirectionalLight;
  hemiLight?: THREE.HemisphereLight;
  rimLight?: THREE.DirectionalLight;
  fog?: THREE.FogExp2 | null;
  scene?: THREE.Scene;
  dayNightEnabled?: boolean;
}

export interface BuiltPlanetScene {
  root: THREE.Group;
  placementsGroup: THREE.Group;
  shipRig: SpaceshipRig;
  scannableMeshes: THREE.Object3D[];
  minableMeshes: THREE.Object3D[];
  portalTriggerMesh: THREE.Object3D;
  creatures: RoamingCreature[];
  hazardParticles: THREE.Points | null;
  microDetailMesh: THREE.InstancedMesh | null;
  colliders: ColliderRegistry;
  waterLevelY: number | null;
  worldBounds: number;
  loadedChunkCount: () => number;
  markObjectDepleted: (objectId: string) => void;
  updateChunks: (playerX: number, playerZ: number, force?: boolean) => void;
  heightAt: (x: number, z: number) => number;
  syncPlacements: (placements: readonly ReadyConstructionPlacement[]) => void;
  update: (dt: number, elapsed: number, opts?: PlanetSceneUpdateOptions) => void;
  dispose: () => void;
}

interface ChunkPropPayload {
  group: THREE.Group;
  scannables: THREE.Object3D[];
  minables: THREE.Object3D[];
  sways: THREE.Object3D[];
}

interface SharedPropResources {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  trunkMat: THREE.MeshStandardMaterial;
  crownMat: THREE.MeshStandardMaterial;
  podMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  veinMat: THREE.MeshPhysicalMaterial;
  ruinMat: THREE.MeshStandardMaterial;
  unitCylGeo: THREE.BufferGeometry;
  unitConeGeo: THREE.BufferGeometry;
  unitSphereGeo: THREE.BufferGeometry;
  unitDodecaGeo: THREE.BufferGeometry;
  unitDodecaLowGeo: THREE.BufferGeometry;
  unitOctaGeo: THREE.BufferGeometry;
  unitBoxGeo: THREE.BufferGeometry;
}

const FLORA_PREFIXES = ['Lumen', 'Sylva', 'Myco', 'Cryo', 'Xeno', 'Aether'];
const FLORA_SUFFIXES = ['folia', 'dendron', 'spore', 'bloom', 'lichen', 'frond'];
const MINERAL_PREFIXES = ['Ferro', 'Silica', 'Krysta', 'Basalt', 'Pyro', 'Chroma'];
const MINERAL_SUFFIXES = ['lith', 'ite', 'quartz', 'ore', 'shard', 'node'];
const FAUNA_PREFIXES = ['Felis', 'Velo', 'Strider', 'Nautilus', 'Sentinela', 'Prowler'];
const FAUNA_SUFFIXES = ['minor', 'alpha', 'orbis', 'terra', 'umbra', 'vox'];

const _dayHorizonColor = new THREE.Color();
const _nightHorizonColor = new THREE.Color(0x060b18);
const _goldenSunColor = new THREE.Color(0xfdba74);
const _baseSunColor = new THREE.Color();
const _sunPosScratch = new THREE.Vector3();

function ensureUv2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv);
  }
  return geo;
}

function buildShaderSkyDome(
  planet: PlanetDefinition,
  atmoDensity: number,
  auroraStrength: number,
): THREE.Mesh {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(planet.palette.skyTop) },
      uHorizonColor: { value: new THREE.Color(planet.palette.skyHorizon) },
      uSunColor: { value: new THREE.Color(planet.palette.sunColor) },
      uCrystalColor: { value: new THREE.Color(planet.palette.crystalEmissive) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.36, -0.82).normalize() },
      uAtmoDensity: { value: atmoDensity },
      uAuroraStrength: { value: auroraStrength },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uCrystalColor;
      uniform vec3 uSunDir;
      uniform float uAtmoDensity;
      uniform float uAuroraStrength;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float atmoMix = clamp(uAtmoDensity, 0.0, 1.25);

        // Vácuo estelar real quando uAtmoDensity == 0; dispersão Rayleigh/Mie quando há atmosfera
        vec3 vacuumCol = vec3(0.008, 0.012, 0.025);
        float horizonGlow = pow(1.0 - h, mix(3.8, 2.2, clamp(atmoMix, 0.0, 1.0)));
        vec3 atmoCol = mix(uTopColor, uHorizonColor, horizonGlow);
        vec3 col = mix(vacuumCol, atmoCol, clamp(atmoMix * 0.95, 0.0, 1.0));

        // Banda auroral acoplada a campo magnético e atmosfera
        if (uAuroraStrength > 0.02) {
          float aurora = sin(dir.x * 6.0 + uTime * 0.25) * cos(dir.z * 5.0 - uTime * 0.18);
          col += uCrystalColor * smoothstep(0.25, 0.72, h) * max(0.0, aurora) * 0.14 * uAuroraStrength;
        }

        // Disco solar e halo atmosférico proporcional à densidade do ar
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, mix(42.0, 10.0, clamp(atmoMix, 0.0, 1.0))) * (0.12 + 0.36 * clamp(atmoMix, 0.0, 1.0));
        col += mix(uSunColor, vec3(1.0), 0.55) * smoothstep(0.994, 0.9985, sunDot) * 1.45;

        // Estrelas nítidas até próximo do horizonte em atmosferas rarefeitas/vácuo
        float starMinH = mix(0.02, 0.2, clamp(atmoMix, 0.0, 1.0));
        if (h > starMinH) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 95.0);
          float s = hash21(starUv);
          float threshold = mix(0.986, 0.993, clamp(atmoMix, 0.0, 1.0));
          if (s > threshold) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + s * 60.0);
            float vis = mix(1.0, 0.72, clamp(atmoMix, 0.0, 1.0));
            col += vec3(0.9, 0.95, 1.0) * smoothstep(starMinH, starMinH + 0.32, h) * twinkle * vis;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  return new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), skyMat);
}

function buildCompositeCreature(
  rng: () => number,
  isSentinel: boolean,
  accentColor: number,
  isNativeCat = false,
): {
  group: THREE.Group;
  legs: THREE.Mesh[];
  head?: THREE.Mesh;
  wings?: THREE.Mesh[];
  scanCone?: THREE.Mesh;
} {
  const g = new THREE.Group();
  const legs: THREE.Mesh[] = [];

  if (isSentinel) {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.84,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.0,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), bodyMat);
    core.position.y = 1.75;
    core.castShadow = true;
    g.add(core);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), eyeMat);
    visor.position.set(0, 1.75, 0.38);
    g.add(visor);

    const scanCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.85, 2.1, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    scanCone.position.set(0, 0.82, 0.68);
    scanCone.rotation.x = -0.35;
    g.add(scanCone);

    const wingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.28 });
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.38), wingMat);
    leftWing.position.set(-0.52, 1.78, -0.05);
    leftWing.rotation.z = 0.25;
    g.add(leftWing);
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.38), wingMat);
    rightWing.position.set(0.52, 1.78, -0.05);
    rightWing.rotation.z = -0.25;
    g.add(rightWing);
    return { group: g, legs, wings: [leftWing, rightWing], scanCone };
  }

  const hueColor = isNativeCat ? 0x475569 : new THREE.Color().setHSL(rng(), 0.62, 0.54).getHex();
  const bodyMat = new THREE.MeshStandardMaterial({ color: hueColor, roughness: 0.68, metalness: 0.12 });
  const crestMat = new THREE.MeshStandardMaterial({
    color: isNativeCat ? 0xf59e0b : accentColor,
    emissive: isNativeCat ? 0xf59e0b : accentColor,
    emissiveIntensity: isNativeCat ? 1.25 : 0.65,
    roughness: 0.3,
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.48, 8, 14), bodyMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.y = 0.56;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), bodyMat);
  head.position.set(0, 0.76, 0.38);
  head.castShadow = true;
  g.add(head);

  if (isNativeCat) {
    const earGeo = new THREE.ConeGeometry(0.065, 0.18, 4);
    const lEar = new THREE.Mesh(earGeo, bodyMat);
    lEar.position.set(-0.11, 0.94, 0.38);
    g.add(lEar);
    const rEar = new THREE.Mesh(earGeo, bodyMat);
    rEar.position.set(0.11, 0.94, 0.38);
    g.add(rEar);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.032, 8, 24), crestMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    halo.userData.spinPulse = true;
    g.add(halo);
  } else {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 5), crestMat);
    crest.position.set(0, 0.98, 0.36);
    crest.rotation.x = -0.22;
    g.add(crest);
  }

  for (const [lx, lz] of [
    [-0.16, 0.2],
    [0.16, 0.2],
    [-0.16, -0.22],
    [0.16, -0.22],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.48, 8), bodyMat);
    leg.position.set(lx, 0.24, lz);
    leg.castShadow = true;
    g.add(leg);
    legs.push(leg);
  }
  return { group: g, legs, head };
}

function buildPooledFlora(
  rng: () => number,
  res: SharedPropResources,
): { group: THREE.Group; trunkRadius: number; totalHeight: number } {
  const g = new THREE.Group();
  const height = 2.0 + rng() * 2.4;
  const trunkScale = 0.85 + rng() * 0.45;
  const baseRadius = 0.52 * trunkScale;

  const rootBase = new THREE.Mesh(res.unitCylGeo, res.trunkMat);
  rootBase.scale.set(baseRadius, 0.48, baseRadius);
  rootBase.position.y = 0.24;
  rootBase.castShadow = true;
  rootBase.receiveShadow = true;
  g.add(rootBase);

  const swayPivot = new THREE.Group();
  swayPivot.position.y = 0.3;
  swayPivot.userData.swayPhase = rng() * Math.PI * 2;
  g.add(swayPivot);

  const trunk = new THREE.Mesh(res.unitCylGeo, res.trunkMat);
  trunk.scale.set(0.24 * trunkScale, height, 0.24 * trunkScale);
  trunk.position.y = height * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  swayPivot.add(trunk);

  const capRadius = (0.98 + rng() * 0.54) * Math.max(0.95, trunkScale * 0.92);
  const lowerCap = new THREE.Mesh(res.unitDodecaGeo, res.crownMat);
  lowerCap.scale.set(capRadius * 1.15, capRadius * 0.48, capRadius * 1.15);
  lowerCap.position.y = height + 0.08;
  lowerCap.castShadow = true;
  lowerCap.receiveShadow = true;
  swayPivot.add(lowerCap);

  const upperCap = new THREE.Mesh(res.unitConeGeo, res.crownMat);
  upperCap.scale.set(capRadius * 0.72, 1.1, capRadius * 0.72);
  upperCap.position.y = height + 0.68;
  upperCap.castShadow = true;
  swayPivot.add(upperCap);

  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2 + rng() * 0.5;
    const armLen = 0.58 + rng() * 0.3;
    const arm = new THREE.Mesh(res.unitCylGeo, res.trunkMat);
    arm.scale.set(0.065, armLen, 0.065);
    arm.position.set(Math.cos(a) * armLen * 0.48, height * 0.72, Math.sin(a) * armLen * 0.48);
    arm.rotation.z = -Math.cos(a) * 0.75;
    arm.rotation.x = Math.sin(a) * 0.75;
    arm.castShadow = true;
    swayPivot.add(arm);

    const frond = new THREE.Mesh(res.unitSphereGeo, res.crownMat);
    frond.scale.set(0.35, 0.12, 0.22);
    frond.position.set(Math.cos(a) * armLen * 0.92, height * 0.8, Math.sin(a) * armLen * 0.92);
    frond.rotation.y = a;
    frond.castShadow = true;
    swayPivot.add(frond);

    if (p < 2) {
      const pod = new THREE.Mesh(res.unitSphereGeo, res.podMat);
      pod.scale.setScalar(0.15);
      pod.position.set(Math.cos(a + 0.4) * 0.56, height * 0.7, Math.sin(a + 0.4) * 0.56);
      swayPivot.add(pod);
    }
  }

  return { group: g, trunkRadius: Math.max(0.42, baseRadius * 0.98), totalHeight: height + 1.25 };
}

function buildPooledMineral(
  rng: () => number,
  res: SharedPropResources,
): { group: THREE.Group; boundRadius: number; totalHeight: number } {
  const g = new THREE.Group();
  const baseRadius = 0.78 + rng() * 0.35;
  const base = new THREE.Mesh(res.unitDodecaGeo, res.rockMat);
  base.scale.set(baseRadius * 1.22, baseRadius * 0.74, baseRadius * 1.15);
  base.position.y = 0.42;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  for (let i = 0; i < 4; i++) {
    const shard = new THREE.Mesh(res.unitOctaGeo, res.veinMat);
    shard.scale.set(0.21, 0.72 + rng() * 0.36, 0.21);
    shard.position.set((rng() - 0.5) * 0.65, 0.98, (rng() - 0.5) * 0.65);
    shard.rotation.set((rng() - 0.5) * 0.55, rng() * Math.PI, (rng() - 0.5) * 0.55);
    shard.castShadow = true;
    g.add(shard);
  }
  return { group: g, boundRadius: baseRadius * 1.15, totalHeight: 2.4 };
}

function buildPooledRockOutcrop(
  rng: () => number,
  res: SharedPropResources,
): { group: THREE.Group; boundRadius: number; totalHeight: number } {
  const g = new THREE.Group();
  const mainScale = 1.5 + rng() * 2.0;
  const heightScale = 0.7 + rng() * 0.45;
  const mainRock = new THREE.Mesh(res.unitDodecaGeo, res.rockMat);
  mainRock.scale.set(mainScale * 1.25, mainScale * heightScale, mainScale * 0.92);
  mainRock.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
  mainRock.position.y = mainScale * 0.36;
  mainRock.castShadow = true;
  mainRock.receiveShadow = true;
  g.add(mainRock);

  const subCount = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < subCount; i++) {
    const s = mainScale * (0.42 + rng() * 0.35);
    const sub = new THREE.Mesh(res.unitDodecaLowGeo, res.rockMat);
    const ang = (i / subCount) * Math.PI * 2 + rng() * 0.5;
    sub.position.set(
      Math.cos(ang) * mainScale * 0.85,
      s * 0.32,
      Math.sin(ang) * mainScale * 0.85,
    );
    sub.scale.set(s * 1.15, s * (0.58 + rng() * 0.4), s * 0.95);
    sub.rotation.set(0.2, ang, (rng() - 0.5) * 0.4);
    sub.castShadow = true;
    sub.receiveShadow = true;
    g.add(sub);
  }
  return {
    group: g,
    boundRadius: mainScale * 1.18,
    totalHeight: mainScale * (0.45 + heightScale),
  };
}

function buildPooledAncientRuin(
  rng: () => number,
  res: SharedPropResources,
): { group: THREE.Group; boundRadius: number; totalHeight: number } {
  const g = new THREE.Group();
  const pillar = new THREE.Mesh(res.unitBoxGeo, res.ruinMat);
  pillar.scale.set(1.25, 3.8, 1.25);
  pillar.position.y = 1.9;
  pillar.rotation.z = (rng() - 0.5) * 0.14;
  pillar.castShadow = true;
  pillar.receiveShadow = true;
  g.add(pillar);

  const glyphRing = new THREE.Mesh(res.unitOctaGeo, res.veinMat);
  glyphRing.scale.setScalar(0.42);
  glyphRing.position.y = 4.15;
  g.add(glyphRing);

  return { group: g, boundRadius: 1.05, totalHeight: 4.5 };
}

function unlockFormForBiome(planet: PlanetDefinition): OrganicFormId | undefined {
  if (planet.id === 'planet-001') return 'feline';
  if (planet.biome === 'crystal-archipelago') return 'aquatic';
  if (planet.biome === 'bioluminescent-canopy') return 'glider';
  if (planet.biome === 'obsidian-forge' || planet.biome === 'toxic-mire') return 'armored';
  return undefined;
}

function removeObjectsFromArray(arr: THREE.Object3D[], toRemove: readonly THREE.Object3D[]): void {
  if (toRemove.length === 0) return;
  const set = new Set(toRemove);
  for (let i = arr.length - 1; i >= 0; i--) {
    if (set.has(arr[i])) {
      arr.splice(i, 1);
    }
  }
}

export function buildPlanetScene(
  planet: PlanetDefinition,
  cngProfile?: GraphicsProfile,
): BuiltPlanetScene {
  const root = new THREE.Group();
  root.name = `world:${planet.id}`;
  const rng = createSeededRng(planet.seed);

  const scannableMeshes: THREE.Object3D[] = [];
  const minableMeshes: THREE.Object3D[] = [];
  const creatures: RoamingCreature[] = [];
  const animatedNodes: THREE.Object3D[] = [];
  const swayNodes: THREE.Object3D[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const colliders = new ColliderRegistry();
  let chunkGrid: ChunkGridManager | null = null;
  let chunkStreamer: ChunkContentStreamer<ChunkPropPayload> | null = null;
  let proceduralOceanMesh: THREE.Mesh | null = null;

  const isArchipelago = planet.biome === 'crystal-archipelago';
  const isMetropolis = planet.biome === 'quarantine-metropolis';
  const isGasGiant = Boolean(planet.physical?.isGasGiant);
  const worldBounds = isGasGiant ? 25 : isArchipelago ? 120 : isMetropolis ? 115 : 1400;

  // Parâmetros atmosféricos acoplados à física do planeta
  const pressureBar = planet.atmosphere?.pressureBar ?? 1.0;
  const atmoDensity = isGasGiant
    ? 1.0
    : pressureBar < 0.02
      ? 0
      : Math.min(1.4, Math.log1p(pressureBar * 1.45) / Math.log1p(1.45));
  const cloudCoverPct = planet.atmosphere?.cloudCoverPct ?? (pressureBar < 0.02 ? 0 : 38);
  const windSpeedKmh = planet.atmosphere?.windSpeedKmh ?? (pressureBar < 0.02 ? 0 : 18);
  const magneticFieldGauss = planet.physical?.magneticFieldGauss ?? 0.35;
  const auroraStrength =
    atmoDensity > 0.15 && magneticFieldGauss >= 0.15 ? Math.min(1.0, magneticFieldGauss * 0.85) : 0;

  const oceanCoveragePct = planet.geology?.oceanCoveragePct ?? 0;
  const iceCoveragePct = planet.geology?.iceCoveragePct ?? 0;
  const hasProceduralOcean =
    !isArchipelago &&
    !isGasGiant &&
    Boolean(planet.geology?.liquidWaterPossible) &&
    oceanCoveragePct >= 22;
  const hasWindDunes =
    !isArchipelago &&
    !isMetropolis &&
    !isGasGiant &&
    oceanCoveragePct < 18 &&
    iceCoveragePct < 24 &&
    pressureBar >= 0.05 &&
    (planet.temperatureC > 18 || planet.biome === 'obsidian-forge');
  const waterLevelY: number | null = isArchipelago || hasProceduralOcean ? -1.1 : null;
  const reliefAmp = planet.id === 'planet-001' ? 2.4 : 1.85;

  const archipelagoIslands = [
    { id: 'sanctuary', x: 0, z: 18, rx: 38, rz: 34 },
    { id: 'west', x: -66, z: -28, rx: 22, rz: 20 },
    { id: 'east', x: 68, z: -22, rx: 24, rz: 21 },
    { id: 'north', x: 4, z: 88, rx: 21, rz: 18 },
    { id: 'south', x: -12, z: -78, rx: 19, rz: 18 },
  ];

  const heightAt = (x: number, z: number): number => {
    if (isMetropolis || isGasGiant) return 0;
    if (isArchipelago) {
      for (const isl of archipelagoIslands) {
        const nx = (x - isl.x) / (isl.rx * 0.94);
        const nz = (z - isl.z) / (isl.rz * 0.94);
        if (nx * nx + nz * nz <= 1) return 0;
      }
      return -2.4;
    }
    return sampleGeologyAwareTerrainHeight(planet.seed, x, z, {
      reliefAmplitude: reliefAmp,
      tectonicIndex: planet.geology?.tectonicIndex,
      craterDensity: planet.geology?.craterDensity,
      volcanismIndex: planet.geology?.volcanismIndex,
      oceanCoveragePct,
      iceCoveragePct,
      hasWaterPlane: hasProceduralOcean,
      hasWindDunes,
    });
  };

  // SkyDome com gradiente shader acoplado à densidade atmosférica, aurora e estrelas
  const skyDome = buildShaderSkyDome(planet, atmoDensity, auroraStrength);
  root.add(skyDome);

  // Planeta gigante anelado e lua visíveis no horizonte do céu
  const skyHorizonGroup = new THREE.Group();
  const giantPlanet = new THREE.Mesh(
    new THREE.SphereGeometry(22, 28, 20),
    new THREE.MeshStandardMaterial({
      color: planet.palette.crystalEmissive,
      emissive: planet.palette.skyTop,
      emissiveIntensity: 0.45,
      roughness: 0.78,
      fog: false,
    }),
  );
  giantPlanet.position.set(-85, 58, -145);
  skyHorizonGroup.add(giantPlanet);

  const giantRings = new THREE.Mesh(
    new THREE.RingGeometry(28, 44, 48),
    new THREE.MeshBasicMaterial({
      color: planet.palette.sunColor,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  giantRings.position.copy(giantPlanet.position);
  giantRings.rotation.set(Math.PI * 0.38, 0.25, 0.28);
  skyHorizonGroup.add(giantRings);

  const orbitMoon = new THREE.Mesh(
    new THREE.SphereGeometry(6.5, 18, 16),
    new THREE.MeshStandardMaterial({
      color: planet.palette.groundAccent,
      emissive: planet.palette.skyHorizon,
      emissiveIntensity: 0.35,
      roughness: 0.9,
      fog: false,
    }),
  );
  orbitMoon.position.set(92, 46, -135);
  skyHorizonGroup.add(orbitMoon);

  // Nuvens atmosféricas somente quando há atmosfera suficiente e cloudCoverPct >= 4
  const cloudRingGroup = new THREE.Group();
  if (atmoDensity > 0.05 && cloudCoverPct >= 4) {
    const cloudOpacity = Math.min(0.34, 0.04 + (cloudCoverPct / 100) * 0.24) * Math.min(1, atmoDensity);
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: cloudOpacity,
      depthWrite: false,
    });
    const puffCount = Math.max(6, Math.round(6 + (cloudCoverPct / 100) * 14));
    for (let i = 0; i < puffCount; i++) {
      const ca = (i / puffCount) * Math.PI * 2;
      const dist = 70 + (i % 3) * 28;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(8 + (i % 4) * 3, 10, 8), cloudMat);
      puff.scale.set(2.4, 0.32, 1.5);
      puff.position.set(Math.cos(ca) * dist, 38 + (i % 3) * 5, Math.sin(ca) * dist);
      puff.rotation.y = ca;
      cloudRingGroup.add(puff);
    }
    skyHorizonGroup.add(cloudRingGroup);
  }
  root.add(skyHorizonGroup);

  // Texturas procedurais PBR do solo e formações rochosas estratificadas
  const terrainTex = createBiomeTerrainTextures(
    planet.biome,
    planet.palette.ground,
    planet.palette.groundAccent,
    planet.palette.crystalEmissive,
    planet.seed,
  );
  if (terrainTex) {
    disposableTextures.push(
      terrainTex.map,
      terrainTex.normalMap,
      terrainTex.roughnessMap,
      terrainTex.aoMap,
      terrainTex.bumpMap,
    );
  }

  const rockTex = createRockPbrTextures(
    planet.palette.ground,
    planet.palette.groundAccent,
    planet.seed + 77,
  );
  if (rockTex) {
    disposableTextures.push(rockTex.map, rockTex.normalMap, rockTex.roughnessMap, rockTex.aoMap);
  }

  let waterCausticsTex: THREE.CanvasTexture | null = null;

  if (isArchipelago) {
    waterCausticsTex = createWaterCausticsTexture(planet.palette.water);
    if (waterCausticsTex) disposableTextures.push(waterCausticsTex);

    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshPhysicalMaterial({
        color: planet.palette.water,
        map: waterCausticsTex ?? undefined,
        emissive: 0x063b50,
        emissiveIntensity: 0.42,
        roughness: 0.14,
        metalness: 0.14,
        clearcoat: 0.88,
        clearcoatRoughness: 0.1,
        reflectivity: 0.92,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 0.92,
      }),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -1.1;
    ocean.receiveShadow = true;
    root.add(ocean);

    const baseMat = new THREE.MeshStandardMaterial({
      color: planet.palette.ground,
      map: terrainTex?.map,
      normalMap: terrainTex?.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: terrainTex?.roughnessMap,
      aoMap: terrainTex?.aoMap,
      aoMapIntensity: 0.7,
      roughness: 0.92,
      envMapIntensity: 1.05,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: planet.palette.groundAccent,
      map: terrainTex?.map,
      normalMap: terrainTex?.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: terrainTex?.roughnessMap,
      aoMap: terrainTex?.aoMap,
      aoMapIntensity: 0.65,
      roughness: 0.9,
      envMapIntensity: 1.05,
    });
    const baseGeo = ensureUv2(new THREE.SphereGeometry(1, 28, 16));
    const topGeo = ensureUv2(new THREE.CircleGeometry(1, 36));
    for (const isl of archipelagoIslands) {
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.scale.set(isl.rx, 2.7, isl.rz);
      base.position.set(isl.x, -2.7, isl.z);
      base.receiveShadow = true;
      root.add(base);

      const top = new THREE.Mesh(topGeo, topMat);
      top.scale.set(isl.rx * 0.96, isl.rz * 0.96, 1);
      top.rotation.x = -Math.PI / 2;
      top.position.set(isl.x, 0.015, isl.z);
      top.receiveShadow = true;
      root.add(top);

      colliders.addCylinder({
        id: `island-${isl.id}`,
        tag: 'island',
        x: isl.x,
        z: isl.z,
        radius: Math.min(isl.rx, isl.rz) * 0.93,
        minY: -3,
        maxY: 0.02,
        walkableTop: true,
      });
    }

    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0x8b9e9b,
      normalMap: rockTex?.normalMap,
      roughnessMap: rockTex?.roughnessMap,
      roughness: 0.76,
      metalness: 0.14,
    });
    const bridgeLinks = [
      [{ x: -34, z: 0 }, { x: -49, z: -18 }],
      [{ x: 35, z: 3 }, { x: 52, z: -15 }],
      [{ x: 2, z: 48 }, { x: 4, z: 70 }],
      [{ x: -8, z: -15 }, { x: -10, z: -61 }],
    ];
    bridgeLinks.forEach(([a, b], bIdx) => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const rotY = Math.atan2(dx, dz);
      const cx = (a.x + b.x) / 2;
      const cz = (a.z + b.z) / 2;
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.65, len), bridgeMat);
      bridge.position.set(cx, -0.05, cz);
      bridge.rotation.y = rotY;
      bridge.castShadow = true;
      bridge.receiveShadow = true;
      root.add(bridge);

      colliders.addBox({
        id: `bridge-${bIdx}`,
        tag: 'bridge',
        x: cx,
        z: cz,
        halfW: 2.75,
        halfD: len / 2 + 1.2,
        minY: -0.6,
        maxY: 0.28,
        rotationY: rotY,
        walkableTop: true,
      });
    });
  } else if (isGasGiant) {
    const cloudMatGiant = new THREE.MeshStandardMaterial({
      color: planet.palette.ground,
      emissive: planet.palette.groundAccent,
      emissiveIntensity: 0.28,
      roughness: 0.9,
    });
    const cloudFloor = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), cloudMatGiant);
    cloudFloor.rotation.x = -Math.PI / 2;
    cloudFloor.position.y = -4.5;
    root.add(cloudFloor);

    const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(52, 0.8, 52), deckMat);
    deck.position.set(0, -0.4, 0);
    deck.receiveShadow = true;
    root.add(deck);
    colliders.addBox({
      id: 'aerostat-deck',
      tag: 'platform',
      x: 0,
      z: 0,
      halfW: 26,
      halfD: 26,
      minY: -1,
      maxY: 0,
      walkableTop: true,
    });
  } else {
    const isWetSurface = planet.weather === 'rain' || planet.weather === 'acid_rain' || planet.weather === 'acid_warning';
    const isIcySurface = iceCoveragePct >= 45 || planet.weather === 'snow' || planet.weather === 'freezing';
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: terrainTex?.map,
      normalMap: terrainTex?.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: terrainTex?.roughnessMap,
      aoMap: terrainTex?.aoMap,
      aoMapIntensity: 0.72,
      roughness: isWetSurface ? 0.34 : isIcySurface ? 0.42 : 0.9,
      metalness: isWetSurface ? 0.14 : 0.08,
      envMapIntensity: isWetSurface ? 1.55 : isIcySurface ? 1.3 : 1.05,
    });
    chunkGrid = new ChunkGridManager({
      worldHalfExtent: isMetropolis ? 108 : undefined,
      chunkSize: 36,
      material: groundMat,
      heightAt,
      streaming: !isMetropolis,
      loadRadiusMeters: 136,
      unloadRadiusMeters: 180,
      maxRebuildsPerFrame: 2,
      maxCacheEntries: 96,
    });
    chunkGrid.update(planet.spawn.x, planet.spawn.z, true);
    root.add(chunkGrid.group);

    if (hasProceduralOcean) {
      waterCausticsTex = createWaterCausticsTexture(planet.palette.water);
      if (waterCausticsTex) disposableTextures.push(waterCausticsTex);
      proceduralOceanMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(360, 360),
        new THREE.MeshPhysicalMaterial({
          color: planet.palette.water,
          map: waterCausticsTex ?? undefined,
          emissive: 0x063b50,
          emissiveIntensity: 0.35,
          roughness: 0.16,
          metalness: 0.12,
          clearcoat: 0.85,
          transparent: true,
          opacity: 0.88,
        }),
      );
      proceduralOceanMesh.rotation.x = -Math.PI / 2;
      proceduralOceanMesh.position.set(planet.spawn.x, -1.1, planet.spawn.z);
      proceduralOceanMesh.receiveShadow = true;
      root.add(proceduralOceanMesh);
    }

    if (isMetropolis) {
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
      const road1 = new THREE.Mesh(new THREE.PlaneGeometry(11, 200), roadMat);
      road1.rotation.x = -Math.PI / 2;
      road1.position.y = 0.02;
      road1.receiveShadow = true;
      root.add(road1);
      const road2 = new THREE.Mesh(new THREE.PlaneGeometry(200, 11), roadMat);
      road2.rotation.x = -Math.PI / 2;
      road2.position.y = 0.025;
      road2.receiveShadow = true;
      root.add(road2);

      const bldgMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.25 });
      const winMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
      });
      const bSpecs = [
        { x: -24, z: -26, w: 10, h: 16, d: 10 },
        { x: 26, z: -28, w: 12, h: 22, d: 10 },
        { x: -28, z: 24, w: 11, h: 14, d: 12 },
        { x: 28, z: 28, w: 14, h: 20, d: 12 },
        { x: -46, z: -12, w: 9, h: 18, d: 14 },
        { x: 46, z: 12, w: 10, h: 25, d: 11 },
      ];
      bSpecs.forEach((b, bIdx) => {
        const bGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bldgMat);
        body.position.y = b.h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        bGroup.add(body);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.15, 0.4, b.d + 0.15), winMat);
        strip.position.y = b.h - 1.2;
        bGroup.add(strip);
        bGroup.position.set(b.x, 0, b.z);
        root.add(bGroup);

        colliders.addBox({
          id: `building-${bIdx}`,
          tag: 'building',
          x: b.x,
          z: b.z,
          halfW: b.w / 2,
          halfD: b.d / 2,
          minY: 0,
          maxY: b.h,
          walkableTop: true,
        });
      });
    }
  }

  // Nave de Tomas pousada na superfície (sem chunkKey -> colisor fixo permanente)
  const shipRig = new SpaceshipRig(1);
  const shipY = heightAt(planet.shipLandingPad.x, planet.shipLandingPad.z);
  shipRig.root.position.set(planet.shipLandingPad.x, shipY, planet.shipLandingPad.z);
  shipRig.root.rotation.y = 0.4;
  shipRig.setLandingGearVisible(true);
  shipRig.root.userData.isSpaceship = true;
  root.add(shipRig.root);
  scannableMeshes.push(shipRig.root);

  colliders.addCylinder({
    id: 'spaceship-hull',
    tag: 'ship',
    x: planet.shipLandingPad.x,
    z: planet.shipLandingPad.z,
    radius: 2.35,
    minY: shipY + 0.45,
    maxY: shipY + 3.2,
  });

  const padMesh = createApprovedModuleMesh('module_landing_pad');
  padMesh.position.set(planet.shipLandingPad.x, shipY - 0.05, planet.shipLandingPad.z);
  root.add(padMesh);
  colliders.addCylinder({
    id: 'landing-pad-deck',
    tag: 'platform',
    x: planet.shipLandingPad.x,
    z: planet.shipLandingPad.z,
    radius: 4.1,
    minY: shipY - 0.6,
    maxY: shipY + 0.12,
    walkableTop: true,
  });

  // Portal de Glifos Estelar
  const portalGroup = createApprovedModuleMesh('module_portal_gate');
  const pY = heightAt(planet.portalPosition.x, planet.portalPosition.z);
  portalGroup.position.set(planet.portalPosition.x, pY, planet.portalPosition.z);
  portalGroup.rotation.y = 0.45;
  const pCos = Math.cos(0.45);
  const pSin = Math.sin(0.45);
  for (const side of [-1, 1]) {
    colliders.addCylinder({
      id: `portal-pillar-${side > 0 ? 'r' : 'l'}`,
      tag: 'portal',
      x: planet.portalPosition.x + side * 2.1 * pCos,
      z: planet.portalPosition.z - side * 2.1 * pSin,
      radius: 0.68,
      minY: pY - 0.2,
      maxY: pY + 5.2,
    });
  }
  portalGroup.userData.isPortalGate = true;
  portalGroup.userData.scannable = {
    scanned: false,
    discovery: {
      id: `${planet.id}:landmark:portal`,
      worldId: planet.id,
      worldName: planet.name,
      compactCode: planet.compactCode,
      kind: 'landmark',
      name: `Portal Estelar de ${planet.name}`,
      scientificName: `Monólito Glifo [${planet.glyphAddress}]`,
      notes: 'Portal antigo sintonizado à rede de 16 glifos do setor estelar.',
      discoveredBy: 'Tomas',
      visibility: 'private',
      rewardCredits: 450,
      rewardResource: 'chromatic',
      rewardAmount: 15,
    },
  } satisfies ScannableTargetData;
  root.add(portalGroup);
  scannableMeshes.push(portalGroup);
  animatedNodes.push(portalGroup);

  // Pool compartilhado de materiais & geometrias para streaming de chunks sem alocação/descarte repetido
  const sharedRes: SharedPropResources = {
    geometries: new Set(),
    materials: new Set(),
    trunkMat: new THREE.MeshStandardMaterial({
      color: 0x3b4454,
      roughness: 0.84,
      metalness: 0.1,
      envMapIntensity: 0.9,
    }),
    crownMat: new THREE.MeshStandardMaterial({
      color: planet.palette.floraPrimary,
      emissive: planet.palette.crystalEmissive,
      emissiveIntensity: 0.36,
      roughness: 0.44,
      metalness: 0.06,
      envMapIntensity: 1.15,
    }),
    podMat: new THREE.MeshStandardMaterial({
      color: planet.palette.crystalEmissive,
      emissive: planet.palette.crystalEmissive,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.15,
    }),
    rockMat: new THREE.MeshStandardMaterial({
      color: rockTex ? 0xffffff : planet.palette.groundAccent,
      map: rockTex?.map,
      normalMap: rockTex?.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: rockTex?.roughnessMap,
      aoMap: rockTex?.aoMap,
      aoMapIntensity: 0.78,
      roughness: iceCoveragePct >= 50 ? 0.42 : 0.9,
      metalness: 0.12,
      envMapIntensity: 1.0,
    }),
    veinMat: new THREE.MeshPhysicalMaterial({
      color: planet.palette.crystalEmissive,
      emissive: planet.palette.crystalEmissive,
      emissiveIntensity: 1.25,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
    ruinMat: new THREE.MeshStandardMaterial({
      color: 0x64748b,
      normalMap: rockTex?.normalMap,
      roughnessMap: rockTex?.roughnessMap,
      roughness: 0.88,
      metalness: 0.22,
    }),
    unitCylGeo: ensureUv2(new THREE.CylinderGeometry(0.6, 1, 1, 8)),
    unitConeGeo: ensureUv2(new THREE.ConeGeometry(1, 1, 8)),
    unitSphereGeo: ensureUv2(new THREE.SphereGeometry(1, 10, 8)),
    unitDodecaGeo: ensureUv2(new THREE.DodecahedronGeometry(1, 1)),
    unitDodecaLowGeo: ensureUv2(new THREE.DodecahedronGeometry(1, 0)),
    unitOctaGeo: ensureUv2(new THREE.OctahedronGeometry(1, 0)),
    unitBoxGeo: ensureUv2(new THREE.BoxGeometry(1, 1, 1)),
  };
  sharedRes.materials.add(sharedRes.trunkMat);
  sharedRes.materials.add(sharedRes.crownMat);
  sharedRes.materials.add(sharedRes.podMat);
  sharedRes.materials.add(sharedRes.rockMat);
  sharedRes.materials.add(sharedRes.veinMat);
  sharedRes.materials.add(sharedRes.ruinMat);
  sharedRes.geometries.add(sharedRes.unitCylGeo);
  sharedRes.geometries.add(sharedRes.unitConeGeo);
  sharedRes.geometries.add(sharedRes.unitSphereGeo);
  sharedRes.geometries.add(sharedRes.unitDodecaGeo);
  sharedRes.geometries.add(sharedRes.unitDodecaLowGeo);
  sharedRes.geometries.add(sharedRes.unitOctaGeo);
  sharedRes.geometries.add(sharedRes.unitBoxGeo);

  // Streaming determinístico por chunk (flora, minerais, rochas geológicas, ruínas justificadas)
  const foliageDensity = cngProfile?.foliageDensity ?? 1;
  const allowSurfaceFlora =
    !isGasGiant &&
    (planet.biosphere
      ? planet.biosphere.lifeExists &&
        planet.biosphere.species.some(
          (s) => s.kind === 'planta' || s.kind === 'arvore' || s.kind === 'fungo',
        )
      : true);
  const allowAncientRuins = Boolean(planet.civilizationProfile?.facilities.includes('ruinas-antigas'));
  const streamedObjectsGroup = new THREE.Group();
  streamedObjectsGroup.name = `streamed-objects:${planet.id}`;
  root.add(streamedObjectsGroup);

  const isInSafeZone = (x: number, z: number): boolean => {
    if (Math.hypot(x - planet.shipLandingPad.x, z - planet.shipLandingPad.z) < 9.5) return true;
    if (Math.hypot(x - planet.portalPosition.x, z - planet.portalPosition.z) < 7.5) return true;
    if (Math.hypot(x - planet.spawn.x, z - planet.spawn.z) < 6.5) return true;
    if (isMetropolis && (Math.abs(x) < 10 || Math.abs(z) < 10)) return true;
    return false;
  };

  chunkStreamer = new ChunkContentStreamer<ChunkPropPayload>({
    chunkSize: 36,
    loadRadiusChunks: isArchipelago || isMetropolis ? 2 : 3,
    unloadRadiusChunks: isArchipelago || isMetropolis ? 3 : 4,
    colliders,
  });

  const handleLoadChunk = (ctx: Parameters<Parameters<ChunkContentStreamer<ChunkPropPayload>['update']>[2]['onLoadChunk']>[0]): ChunkPropPayload => {
    const chunkGroup = new THREE.Group();
    chunkGroup.name = `chunk:${ctx.chunkKey}`;
    const scannables: THREE.Object3D[] = [];
    const minables: THREE.Object3D[] = [];
    const sways: THREE.Object3D[] = [];

    if (!isGasGiant) {
      const margin = 1.6;
      const span = chunkStreamer!.chunkSize - margin * 2;

      // 1. Flora (estritamente bloqueada em mundos estéreis)
      const floraPerChunk = allowSurfaceFlora
        ? Math.max(2, Math.round((3 + (planet.biosphere?.biodiversityIndex ?? 0.55) * 4) * foliageDensity))
        : 0;
      for (let slot = 0; slot < floraPerChunk; slot++) {
        const slotRng = createChunkRng(planet.seed, ctx.cx, ctx.cz, slot + 100);
        const x = ctx.minX + margin + slotRng() * span;
        const z = ctx.minZ + margin + slotRng() * span;
        if (isInSafeZone(x, z)) continue;
        const fy = heightAt(x, z);
        if (isArchipelago && fy < -0.5) continue;
        if (waterLevelY !== null && fy < waterLevelY + 0.15) continue;

        const objectId = makeChunkObjectId(planet.id, ctx.cx, ctx.cz, 'flora', slot);
        if (!ctx.tryClaimObject(objectId, x, z)) continue;

        const floraBuilt = buildPooledFlora(slotRng, sharedRes);
        const flora = floraBuilt.group;
        flora.position.set(x, fy, z);
        flora.userData.colliderId = objectId;
        const fName = `${FLORA_PREFIXES[(planet.seed + slot + Math.abs(ctx.cx)) % FLORA_PREFIXES.length]} ${FLORA_SUFFIXES[(slot * 3 + Math.abs(ctx.cz)) % FLORA_SUFFIXES.length]}`;
        flora.userData.scannable = {
          scanned: false,
          discovery: {
            id: `${objectId}:scan`,
            worldId: planet.id,
            worldName: planet.name,
            compactCode: planet.compactCode,
            kind: 'flora',
            name: fName,
            scientificName: `${fName.toLowerCase()} · var. ${planet.biome.slice(0, 4)}`,
            notes: `Espécime botânico adaptado a ${planet.temperatureC}°C com reserva de ${planet.resources.secondary}.`,
            discoveredBy: 'Tomas',
            visibility: 'private',
            rewardCredits: 180,
            rewardResource: 'carbon',
            rewardAmount: 12,
          },
        } satisfies ScannableTargetData;
        flora.userData.minable = {
          resourceId: planet.resources.secondary,
          amount: 14,
          hp: 2,
          maxHp: 2,
        } satisfies MinableTargetData;

        chunkGroup.add(flora);
        scannables.push(flora);
        minables.push(flora);
        sways.push(flora);
        scannableMeshes.push(flora);
        minableMeshes.push(flora);
        swayNodes.push(flora);

        colliders.addCylinder({
          id: objectId,
          tag: 'flora',
          layer: 'vegetation',
          chunkKey: ctx.chunkKey,
          x,
          z,
          radius: floraBuilt.trunkRadius,
          minY: fy - 0.5,
          maxY: fy + floraBuilt.totalHeight,
        });
      }

      // 2. Depósitos Minerais determinísticos no chunk
      const mineralPerChunk = isMetropolis ? 1 : Math.max(2, Math.round(3 * Math.max(0.65, foliageDensity)));
      for (let slot = 0; slot < mineralPerChunk; slot++) {
        const slotRng = createChunkRng(planet.seed, ctx.cx, ctx.cz, slot + 300);
        const x = ctx.minX + margin + slotRng() * span;
        const z = ctx.minZ + margin + slotRng() * span;
        if (isInSafeZone(x, z)) continue;
        const my = heightAt(x, z);
        if (isArchipelago && my < -0.5) continue;
        if (waterLevelY !== null && my < waterLevelY + 0.05) continue;

        const objectId = makeChunkObjectId(planet.id, ctx.cx, ctx.cz, 'mineral', slot);
        if (!ctx.tryClaimObject(objectId, x, z)) continue;

        const mineralBuilt = buildPooledMineral(slotRng, sharedRes);
        const mineral = mineralBuilt.group;
        mineral.position.set(x, my, z);
        mineral.userData.colliderId = objectId;
        const mName = `${MINERAL_PREFIXES[(planet.seed + slot + Math.abs(ctx.cz)) % MINERAL_PREFIXES.length]}${MINERAL_SUFFIXES[(slot + 2) % MINERAL_SUFFIXES.length]}`;
        const resId: ResourceId = (slot + ctx.cx + ctx.cz) % 3 === 0 ? planet.resources.exotic : planet.resources.primary;
        mineral.userData.scannable = {
          scanned: false,
          discovery: {
            id: `${objectId}:scan`,
            worldId: planet.id,
            worldName: planet.name,
            compactCode: planet.compactCode,
            kind: 'mineral',
            name: mName,
            scientificName: `Silicato de ${resId.toUpperCase()}`,
            notes: `Afloramento mineral com pureza elevada de ${resId}.`,
            discoveredBy: 'Tomas',
            visibility: 'private',
            rewardCredits: 210,
            rewardResource: resId,
            rewardAmount: 16,
          },
        } satisfies ScannableTargetData;
        mineral.userData.minable = {
          resourceId: resId,
          amount: 18,
          hp: 3,
          maxHp: 3,
        } satisfies MinableTargetData;

        chunkGroup.add(mineral);
        scannables.push(mineral);
        minables.push(mineral);
        scannableMeshes.push(mineral);
        minableMeshes.push(mineral);

        colliders.addCylinder({
          id: objectId,
          tag: 'mineral',
          layer: 'solidObject',
          chunkKey: ctx.chunkKey,
          x,
          z,
          radius: mineralBuilt.boundRadius,
          minY: my - 0.5,
          maxY: my + mineralBuilt.totalHeight,
        });
      }

      // 3. Afloramentos rochosos / formações geológicas ricas (também presentes em mundos estéreis)
      const rockPerChunk = isArchipelago ? 1 : isMetropolis ? 1 : 3;
      for (let slot = 0; slot < rockPerChunk; slot++) {
        const slotRng = createChunkRng(planet.seed, ctx.cx, ctx.cz, slot + 600);
        const x = ctx.minX + margin + slotRng() * span;
        const z = ctx.minZ + margin + slotRng() * span;
        if (isInSafeZone(x, z)) continue;
        if (isMetropolis && (Math.abs(x) < 15 || Math.abs(z) < 15)) continue;
        const ry = heightAt(x, z);
        if (isArchipelago && ry < -0.5) continue;
        if (waterLevelY !== null && ry < waterLevelY + 0.1) continue;

        const objectId = makeChunkObjectId(planet.id, ctx.cx, ctx.cz, 'rock', slot);
        if (!ctx.tryClaimObject(objectId, x, z)) continue;

        const rockBuilt = buildPooledRockOutcrop(slotRng, sharedRes);
        const outcrop = rockBuilt.group;
        outcrop.position.set(x, ry - 0.15, z);
        chunkGroup.add(outcrop);

        colliders.addCylinder({
          id: objectId,
          tag: 'rock',
          layer: 'solidObject',
          chunkKey: ctx.chunkKey,
          x,
          z,
          radius: rockBuilt.boundRadius,
          minY: ry - 0.5,
          maxY: ry + rockBuilt.totalHeight,
        });
      }

      // 4. Ruínas antigas abandonadas (somente quando justificadas no civilizationProfile, nunca casas aleatórias)
      if (allowAncientRuins && !isMetropolis) {
        const ruinRng = createChunkRng(planet.seed, ctx.cx, ctx.cz, 901);
        if (ruinRng() > 0.84) {
          const x = ctx.minX + margin + ruinRng() * span;
          const z = ctx.minZ + margin + ruinRng() * span;
          if (!isInSafeZone(x, z) && Math.hypot(x, z) > 22) {
            const ry = heightAt(x, z);
            if (!(waterLevelY !== null && ry < waterLevelY + 0.2)) {
              const objectId = makeChunkObjectId(planet.id, ctx.cx, ctx.cz, 'ruin', 0);
              if (ctx.tryClaimObject(objectId, x, z)) {
                const ruinBuilt = buildPooledAncientRuin(ruinRng, sharedRes);
                ruinBuilt.group.position.set(x, ry, z);
                ruinBuilt.group.userData.scannable = {
                  scanned: false,
                  discovery: {
                    id: `${objectId}:scan`,
                    worldId: planet.id,
                    worldName: planet.name,
                    compactCode: planet.compactCode,
                    kind: 'landmark',
                    name: 'Monólito Arqueológico Antigo',
                    scientificName: 'Vestígio Lítico Pré-Cowila',
                    notes: 'Estrutura abandonada sem população ativa.',
                    discoveredBy: 'Tomas',
                    visibility: 'private',
                    rewardCredits: 320,
                    rewardResource: 'chromatic',
                    rewardAmount: 10,
                  },
                } satisfies ScannableTargetData;
                chunkGroup.add(ruinBuilt.group);
                scannables.push(ruinBuilt.group);
                scannableMeshes.push(ruinBuilt.group);
                colliders.addCylinder({
                  id: objectId,
                  tag: 'ruin',
                  layer: 'solidObject',
                  chunkKey: ctx.chunkKey,
                  x,
                  z,
                  radius: ruinBuilt.boundRadius,
                  minY: ry - 0.4,
                  maxY: ry + ruinBuilt.totalHeight,
                });
              }
            }
          }
        }
      }
    }

    streamedObjectsGroup.add(chunkGroup);
    return { group: chunkGroup, scannables, minables, sways };
  };

  const handleUnloadChunk = (record: { payload: ChunkPropPayload }) => {
    streamedObjectsGroup.remove(record.payload.group);
    removeObjectsFromArray(scannableMeshes, record.payload.scannables);
    removeObjectsFromArray(minableMeshes, record.payload.minables);
    removeObjectsFromArray(swayNodes, record.payload.sways);
  };

  const updateChunks = (playerX: number, playerZ: number, force = false) => {
    chunkGrid?.update(playerX, playerZ, force);
    if (proceduralOceanMesh) {
      const snappedX = Math.round(playerX / 36) * 36;
      const snappedZ = Math.round(playerZ / 36) * 36;
      proceduralOceanMesh.position.x = snappedX;
      proceduralOceanMesh.position.z = snappedZ;
    }
    chunkStreamer?.update(
      playerX,
      playerZ,
      {
        onLoadChunk: handleLoadChunk,
        onUnloadChunk: handleUnloadChunk,
      },
      { force, maxLoadsPerUpdate: force ? undefined : 2 },
    );
    colliders.updateChunkColliders(playerX, playerZ);
  };

  // Carga inicial completa em torno do spawn
  updateChunks(planet.spawn.x, planet.spawn.z, true);

  // Feixes volumétricos atmosféricos apenas quando há atmosfera significativa (nunca no vácuo!)
  if (atmoDensity > 0.08) {
    const sunShaftGroup = new THREE.Group();
    const shaftMat = new THREE.MeshBasicMaterial({
      color: planet.palette.sunColor,
      transparent: true,
      opacity: Math.min(0.08, 0.055 * atmoDensity),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const sunDir = new THREE.Vector3(0.45, 0.36, -0.82).normalize();
    const shaftQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir);
    for (let i = 0; i < 4; i++) {
      const shaft = new THREE.Mesh(new THREE.ConeGeometry(8.5 + i * 2.2, 58, 16, 1, true), shaftMat);
      shaft.position.set(-18 + i * 16, 22, -24 + (i % 2) * 14);
      shaft.quaternion.copy(shaftQuat);
      sunShaftGroup.add(shaft);
    }
    root.add(sunShaftGroup);
  }

  // Fauna Procedural Articulada coerente com a biosfera
  const biomeFormUnlock = unlockFormForBiome(planet);
  const allowBiologicalFauna =
    !isGasGiant &&
    (planet.biosphere
      ? planet.biosphere.lifeExists &&
        planet.biosphere.species.some((s) => s.kind === 'terrestre' || s.kind === 'voador' || s.kind === 'aquatico')
      : true);
  const creatureCount = allowBiologicalFauna
    ? planet.sentinelActivity === 'Agressivo'
      ? 6
      : 5
    : planet.sentinelActivity !== 'Passivo' && !isGasGiant
      ? 1
      : 0;

  for (let i = 0; i < creatureCount; i++) {
    const isNativeCatSpecimen = planet.id === 'planet-001' && i === 0;
    const isSentinel =
      !isNativeCatSpecimen &&
      (!allowBiologicalFauna || (i === creatureCount - 1 && planet.sentinelActivity !== 'Passivo'));
    const ox = isNativeCatSpecimen ? 3.2 : (rng() - 0.5) * 34;
    const oz = isNativeCatSpecimen ? 7.2 : (rng() - 0.5) * 34;
    const builtCreature = buildCompositeCreature(
      rng,
      isSentinel,
      planet.palette.crystalEmissive,
      isNativeCatSpecimen,
    );
    const group = builtCreature.group;
    group.position.set(ox, heightAt(ox, oz), oz);

    const cName = isNativeCatSpecimen
      ? 'Felis Vagabundus (Organismo Nativo 001)'
      : isSentinel
        ? `Sentinela ${planet.name.split(' ')[0]}`
        : `${FAUNA_PREFIXES[(planet.seed + i) % FAUNA_PREFIXES.length]} ${FAUNA_SUFFIXES[i % FAUNA_SUFFIXES.length]}`;

    const formUnlock = !isSentinel && (i === 0 || isNativeCatSpecimen) ? biomeFormUnlock : undefined;

    group.userData.isFirstNativeOrganism = isNativeCatSpecimen;
    group.userData.scannable = {
      scanned: false,
      discovery: {
        id: `${planet.id}:fauna:${i}`,
        worldId: planet.id,
        worldName: planet.name,
        compactCode: planet.compactCode,
        kind: 'fauna',
        name: cName,
        scientificName: isSentinel
          ? 'Autômato de Patrulha Aerospacial'
          : isNativeCatSpecimen
            ? 'Felis vagabundus · Espécie Pioneira'
            : `Fauna Endêmica · Classe ${i + 1}`,
        notes: isNativeCatSpecimen
          ? 'Primeiro organismo nativo mapeado na superfície: sincroniza o Exo-Modo Ágil no traje do explorador humano.'
          : isSentinel
            ? `Unidade de vigilância (${planet.sentinelActivity}) monitorando extrações.`
            : 'Criatura adaptada ao bioma local; mapeável pelo Visor da Cowila.',
        discoveredBy: 'Explorador',
        visibility: 'private',
        unlocksFormId: formUnlock,
        rewardCredits: isNativeCatSpecimen ? 500 : isSentinel ? 340 : 280,
        rewardResource: isSentinel ? 'chromatic' : 'oxygen',
        rewardAmount: 14,
      },
    } satisfies ScannableTargetData;

    const creatureId = `creature-${i}`;
    root.add(group);
    scannableMeshes.push(group);
    animatedNodes.push(group);
    if (!isSentinel) {
      const cy = heightAt(ox, oz);
      colliders.addCylinder({
        id: creatureId,
        tag: 'creature',
        layer: 'creature',
        x: ox,
        z: oz,
        radius: 0.45,
        minY: cy - 0.2,
        maxY: cy + 1.15,
      });
    }
    creatures.push({
      id: creatureId,
      group,
      originX: ox,
      originZ: oz,
      radius: isNativeCatSpecimen ? 2.6 : 4.5 + rng() * 5.5,
      speed: isNativeCatSpecimen ? 0.55 : isSentinel ? 0.65 : 0.45 + rng() * 0.3,
      phase: rng() * Math.PI * 2,
      isSentinel,
      legs: builtCreature.legs,
      head: builtCreature.head,
      wings: builtCreature.wings,
      scanCone: builtCreature.scanCone,
    });
  }

  // Partículas ambientais apenas quando há vida biológica ou vulcanismo ativo
  let bioMotes: THREE.Points | null = null;
  const allowBioMotes =
    (planet.biosphere ? planet.biosphere.lifeExists : true) ||
    (planet.geology?.volcanismIndex ?? 0) >= 0.65;
  if (allowBioMotes) {
    const bioCount = 90;
    const bioPos = new Float32Array(bioCount * 3);
    for (let i = 0; i < bioCount; i++) {
      bioPos[i * 3] = (rng() - 0.5) * 55;
      bioPos[i * 3 + 1] = rng() * 11;
      bioPos[i * 3 + 2] = (rng() - 0.5) * 55;
    }
    const bioGeo = new THREE.BufferGeometry();
    bioGeo.setAttribute('position', new THREE.BufferAttribute(bioPos, 3));
    bioMotes = new THREE.Points(
      bioGeo,
      new THREE.PointsMaterial({
        color: planet.palette.crystalEmissive,
        size: 0.19,
        transparent: true,
        opacity: 0.78,
      }),
    );
    root.add(bioMotes);
  }

  // Partículas climáticas escaladas por pressão atmosférica, vento e gravidade
  let hazardParticles: THREE.Points | null = null;
  if (pressureBar >= 0.02 && planet.weather !== 'clear') {
    const count = cngProfile?.atmosphericEffects === 'reduced' ? 110 : 200;
    const pPos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pPos[i * 3] = (rng() - 0.5) * 70;
      pPos[i * 3 + 1] = rng() * 24;
      pPos[i * 3 + 2] = (rng() - 0.5) * 70;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pColor =
      planet.weather === 'acid_rain' || planet.weather === 'acid_warning'
        ? 0xa3e635
        : planet.weather === 'snow' || planet.weather === 'freezing'
          ? 0xf8fafc
          : 0x93c5fd;
    hazardParticles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: pColor, size: 0.22, transparent: true, opacity: 0.65 }),
    );
    root.add(hazardParticles);
  }

  // Micro-detalhes instanciados (InstancedMesh): tufos de vegetação ou fragmentos minerais sem sobrecarga de draw calls
  let microDetailMesh: THREE.InstancedMesh | null = null;
  const instancedMult = cngProfile?.instancedFoliageMultiplier ?? 1;
  if (!isGasGiant && instancedMult > 0) {
    const instanceCount = Math.max(40, Math.round((allowSurfaceFlora ? 240 : 120) * instancedMult));
    const detailGeo = allowSurfaceFlora
      ? new THREE.ConeGeometry(0.11, 0.34, 5)
      : new THREE.DodecahedronGeometry(0.11, 0);
    detailGeo.translate(0, 0.14, 0);
    const detailMat = new THREE.MeshStandardMaterial({
      color: allowSurfaceFlora ? planet.palette.floraPrimary : planet.palette.groundAccent,
      roughness: allowSurfaceFlora ? 0.68 : 0.88,
      metalness: allowSurfaceFlora ? 0.04 : 0.16,
    });
    microDetailMesh = new THREE.InstancedMesh(detailGeo, detailMat, instanceCount);
    microDetailMesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < instanceCount * 2 && placed < instanceCount; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 4.5 + rng() * 58;
      const ix = planet.spawn.x + Math.cos(ang) * rad;
      const iz = planet.spawn.z + Math.sin(ang) * rad;
      const iy = heightAt(ix, iz);
      if (waterLevelY !== null && iy < waterLevelY + 0.08) continue;
      dummy.position.set(ix, iy, iz);
      dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
      const s = 0.65 + rng() * 0.95;
      dummy.scale.set(s, s * (allowSurfaceFlora ? 1.2 : 0.75), s);
      dummy.updateMatrix();
      microDetailMesh.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    microDetailMesh.count = placed;
    microDetailMesh.instanceMatrix.needsUpdate = true;
    root.add(microDetailMesh);
  }

  const placementsGroup = new THREE.Group();
  placementsGroup.name = `placements:${planet.id}`;
  root.add(placementsGroup);

  const renderedPlacementKeys = new Set<string>();

  const syncPlacements = (placements: readonly ReadyConstructionPlacement[]) => {
    for (const p of placements) {
      if (p.worldId !== planet.id) continue;
      const key = `${p.projectId}:${p.placementIndex}`;
      if (renderedPlacementKeys.has(key)) continue;
      renderedPlacementKeys.add(key);

      const py = heightAt(p.x, p.z);
      const mesh = createApprovedModuleMesh(p.assetId);
      mesh.position.set(p.x, py, p.z);
      mesh.rotation.y = p.rotationY;
      placementsGroup.add(mesh);
      animatedNodes.push(mesh);

      const spec = getModuleColliderSpecs(p.assetId);
      const modId = `module-${key}`;
      if (spec.shape === 'cylinder') {
        colliders.addCylinder({
          id: modId,
          tag: spec.layer === 'terrain' ? 'platform' : 'module',
          layer: spec.layer,
          x: p.x,
          z: p.z,
          radius: spec.radius ?? 1.5,
          minY: py + spec.minYOffset,
          maxY: py + spec.maxYOffset,
          walkableTop: spec.walkableTop,
        });
      } else {
        colliders.addBox({
          id: modId,
          tag: spec.layer === 'terrain' ? 'platform' : 'module',
          layer: spec.layer,
          x: p.x,
          z: p.z,
          halfW: spec.halfW ?? 1.4,
          halfD: spec.halfD ?? 1.2,
          minY: py + spec.minYOffset,
          maxY: py + spec.maxYOffset,
          rotationY: p.rotationY,
          walkableTop: spec.walkableTop,
        });
      }
    }
  };

  return {
    root,
    placementsGroup,
    shipRig,
    scannableMeshes,
    minableMeshes,
    portalTriggerMesh: portalGroup,
    creatures,
    hazardParticles,
    microDetailMesh,
    colliders,
    waterLevelY,
    worldBounds,
    loadedChunkCount: () => chunkStreamer?.getLoadedChunkKeys().length ?? 0,
    markObjectDepleted: (objectId: string) => {
      chunkStreamer?.markDepleted(objectId);
    },
    updateChunks,
    heightAt,
    syncPlacements,
    update(dt: number, elapsed: number, opts?: PlanetSceneUpdateOptions) {
      shipRig.setThrusters(false, 0, elapsed);

      const skyMat = skyDome.material as THREE.ShaderMaterial;
      if (skyMat.uniforms?.uTime) {
        skyMat.uniforms.uTime.value = elapsed;
      }

      // Ciclo dinâmico dia / entardecer / noite planetária conectado ao sol e atmosfera
      if (opts?.dayNightEnabled) {
        const orbitAngle = elapsed * 0.045 + 0.65;
        const sunElev = Math.sin(orbitAngle);
        const sunX = Math.cos(orbitAngle) * 48;
        const sunY = Math.max(-12, sunElev * 46);
        const sunZ = Math.sin(orbitAngle * 0.5) * 28;
        _sunPosScratch.set(sunX, sunY, sunZ).normalize();

        if (skyMat.uniforms?.uSunDir) {
          (skyMat.uniforms.uSunDir.value as THREE.Vector3).copy(_sunPosScratch);
        }

        const daylight = THREE.MathUtils.clamp((sunElev + 0.18) / 0.85, 0.08, 1.0);
        const twilight = THREE.MathUtils.clamp(1 - Math.abs(sunElev) * 3.2, 0, 1);

        _baseSunColor.setHex(planet.palette.sunColor).lerp(_goldenSunColor, twilight * 0.72);
        if (opts.sunLight) {
          opts.sunLight.position.set(sunX, Math.max(4, sunY), sunZ);
          opts.sunLight.intensity = 0.28 + daylight * 2.15;
          opts.sunLight.color.copy(_baseSunColor);
        }
        if (opts.hemiLight) {
          opts.hemiLight.intensity = 0.25 + daylight * 0.78;
        }
        if (opts.rimLight) {
          opts.rimLight.intensity = 0.5 + (1 - daylight) * 0.9 + twilight * 0.45;
        }

        _dayHorizonColor.setHex(planet.palette.skyHorizon).lerp(_nightHorizonColor, 1 - daylight);
        if (skyMat.uniforms?.uHorizonColor) {
          (skyMat.uniforms.uHorizonColor.value as THREE.Color).copy(_dayHorizonColor);
        }
        if (opts.scene && opts.scene.background instanceof THREE.Color) {
          opts.scene.background.copy(_dayHorizonColor);
        }
        if (opts.fog) {
          opts.fog.color.copy(_dayHorizonColor);
        }
      }

      if (cloudRingGroup.children.length > 0) {
        cloudRingGroup.rotation.y = elapsed * (0.008 + (windSpeedKmh / 100) * 0.012);
      }
      giantPlanet.rotation.y = elapsed * 0.025;
      orbitMoon.rotation.y = elapsed * 0.05;

      if (waterCausticsTex) {
        waterCausticsTex.offset.x = (elapsed * 0.018) % 1;
        waterCausticsTex.offset.y = (elapsed * 0.012) % 1;
      }

      for (const c of creatures) {
        c.phase += dt * c.speed;
        const nx = c.originX + Math.cos(c.phase) * c.radius;
        const nz = c.originZ + Math.sin(c.phase) * c.radius;
        const dx = -Math.sin(c.phase);
        const dz = Math.cos(c.phase);
        const groundY = heightAt(nx, nz);
        c.group.position.set(nx, groundY + (c.isSentinel ? Math.sin(elapsed * 3.2) * 0.22 : 0), nz);
        c.group.rotation.y = Math.atan2(dx, dz);
        if (!c.isSentinel) {
          colliders.updateColliderTransform(c.id, {
            x: nx,
            z: nz,
            minY: groundY - 0.2,
            maxY: groundY + 1.15,
          });
        }

        if (c.isSentinel && c.wings) {
          c.wings[0].rotation.z = 0.25 + Math.sin(elapsed * 5.2 + c.phase) * 0.16;
          c.wings[1].rotation.z = -0.25 - Math.sin(elapsed * 5.2 + c.phase) * 0.16;
          if (c.scanCone) {
            c.scanCone.rotation.z = Math.sin(elapsed * 2.8) * 0.25;
          }
        } else {
          const gait = elapsed * (5.8 + c.speed * 4) + c.phase * 3;
          const swing = Math.sin(gait) * 0.42;
          if (c.legs.length >= 4) {
            c.legs[0].rotation.x = swing;
            c.legs[3].rotation.x = swing;
            c.legs[1].rotation.x = -swing;
            c.legs[2].rotation.x = -swing;
          }
          if (c.head) {
            c.head.position.y = 0.76 + Math.abs(Math.sin(gait)) * 0.04;
            c.head.rotation.y = Math.sin(elapsed * 1.9 + c.phase) * 0.18;
          }
        }
      }

      for (const flora of swayNodes) {
        flora.traverse((child) => {
          const ph = child.userData.swayPhase as number | undefined;
          if (ph !== undefined) {
            const windAmp = atmoDensity > 0.02 ? 0.03 + Math.min(0.06, windSpeedKmh / 1200) : 0.008;
            child.rotation.z = Math.sin(elapsed * 1.35 + ph) * windAmp;
            child.rotation.x = Math.cos(elapsed * 1.1 + ph) * (windAmp * 0.78);
          }
        });
      }

      for (const node of animatedNodes) {
        node.traverse((child) => {
          if (child.userData.spinPulse) {
            child.rotation.y = elapsed * 1.1;
            child.rotation.z = elapsed * 0.7;
          }
          if (child.userData.spinZ) {
            child.rotation.z = elapsed * 0.9;
          }
          if (child.userData.spinVortex) {
            child.rotation.z = -elapsed * 1.45;
            const s = 0.96 + Math.sin(elapsed * 3.8) * 0.04;
            child.scale.set(s, s, 1);
          }
          if (child.userData.pulseBeacon) {
            child.scale.setScalar(0.9 + Math.sin(elapsed * 4.5) * 0.18);
          }
        });
      }

      if (bioMotes) {
        const bioAttr = bioMotes.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < bioAttr.count; i++) {
          let y = bioAttr.getY(i) + dt * (0.85 + (i % 3) * 0.35);
          if (y > 11.5) y = 0.3;
          bioAttr.setY(i, y);
        }
        bioAttr.needsUpdate = true;
      }

      if (hazardParticles) {
        const pos = hazardParticles.geometry.attributes.position as THREE.BufferAttribute;
        const gScale = Math.sqrt(Math.max(0.2, planet.gravityG ?? 1.0));
        const fallSpeed = (planet.weather === 'snow' ? 3.5 : 14) * gScale;
        const windDrift = (windSpeedKmh / 36) * dt;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - fallSpeed * dt;
          let x = pos.getX(i) + windDrift;
          if (y < 0) y = 24;
          if (x > 35) x = -35;
          pos.setY(i, y);
          pos.setX(i, x);
        }
        pos.needsUpdate = true;
      }
    },
    dispose() {
      chunkStreamer?.dispose(handleUnloadChunk);
      chunkGrid?.dispose();
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      const disposedTexs = new Set<THREE.Texture>(disposableTextures);

      for (const tex of disposedTexs) tex.dispose();
      for (const geo of sharedRes.geometries) {
        disposedGeos.add(geo);
        geo.dispose();
      }
      for (const mat of sharedRes.materials) {
        disposedMats.add(mat);
        mat.dispose();
      }

      root.traverse((obj) => {
        const renderable = obj as THREE.Mesh | THREE.Points | THREE.Line;
        if (renderable.geometry && !disposedGeos.has(renderable.geometry)) {
          disposedGeos.add(renderable.geometry);
          renderable.geometry.dispose();
        }
        const rawMats = (renderable as THREE.Mesh).material;
        if (!rawMats) return;
        const mats = Array.isArray(rawMats) ? rawMats : [rawMats];
        for (const m of mats) {
          if (disposedMats.has(m)) continue;
          disposedMats.add(m);
          const std = m as THREE.MeshStandardMaterial;
          if (std.map && !disposedTexs.has(std.map)) {
            disposedTexs.add(std.map);
            std.map.dispose();
          }
          if (std.normalMap && !disposedTexs.has(std.normalMap)) {
            disposedTexs.add(std.normalMap);
            std.normalMap.dispose();
          }
          if (std.roughnessMap && !disposedTexs.has(std.roughnessMap)) {
            disposedTexs.add(std.roughnessMap);
            std.roughnessMap.dispose();
          }
          if (std.aoMap && !disposedTexs.has(std.aoMap)) {
            disposedTexs.add(std.aoMap);
            std.aoMap.dispose();
          }
          if (std.bumpMap && !disposedTexs.has(std.bumpMap)) {
            disposedTexs.add(std.bumpMap);
            std.bumpMap.dispose();
          }
          std.dispose();
        }
      });
    },
  };
}
