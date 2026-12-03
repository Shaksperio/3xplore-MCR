import * as THREE from 'three';
import type {
  DiscoveryEntry,
  PlanetDefinition,
  ReadyConstructionPlacement,
  ResourceId,
} from '../expansion/contracts';
import { createSeededRng } from '../expansion/proceduralUniverse';
import type { OrganicFormId } from '../opening/openingFlow';
import { sampleLocalTerrainHeight } from '../planets/planetTerrain';
import type { GraphicsProfile } from '../rendering/cng';
import { createApprovedModuleMesh } from './moduleMeshes';
import {
  createBiomeTerrainTextures,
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

export interface BuiltPlanetScene {
  root: THREE.Group;
  placementsGroup: THREE.Group;
  shipRig: SpaceshipRig;
  scannableMeshes: THREE.Object3D[];
  minableMeshes: THREE.Object3D[];
  portalTriggerMesh: THREE.Object3D;
  creatures: RoamingCreature[];
  hazardParticles: THREE.Points | null;
  heightAt: (x: number, z: number) => number;
  syncPlacements: (placements: readonly ReadyConstructionPlacement[]) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const FLORA_PREFIXES = ['Lumen', 'Sylva', 'Myco', 'Cryo', 'Xeno', 'Aether'];
const FLORA_SUFFIXES = ['folia', 'dendron', 'spore', 'bloom', 'lichen', 'frond'];
const MINERAL_PREFIXES = ['Ferro', 'Silica', 'Krysta', 'Basalt', 'Pyro', 'Chroma'];
const MINERAL_SUFFIXES = ['lith', 'ite', 'quartz', 'ore', 'shard', 'node'];
const FAUNA_PREFIXES = ['Felis', 'Velo', 'Strider', 'Nautilus', 'Sentinela', 'Prowler'];
const FAUNA_SUFFIXES = ['minor', 'alpha', 'orbis', 'terra', 'umbra', 'vox'];

function buildShaderSkyDome(planet: PlanetDefinition): THREE.Mesh {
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
        float horizonGlow = pow(1.0 - h, 2.4);
        vec3 col = mix(uTopColor, uHorizonColor, horizonGlow);

        // Banda auroral sutil
        float aurora = sin(dir.x * 6.0 + uTime * 0.25) * cos(dir.z * 5.0 - uTime * 0.18);
        col += uCrystalColor * smoothstep(0.25, 0.7, h) * max(0.0, aurora) * 0.12;

        // Disco solar e halo atmosférico
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.42;
        col += mix(uSunColor, vec3(1.0), 0.5) * smoothstep(0.994, 0.9985, sunDot) * 1.4;

        // Estrelas sutis na cúpula superior
        if (h > 0.18) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 95.0);
          float s = hash21(starUv);
          if (s > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + s * 60.0);
            col += vec3(0.9, 0.95, 1.0) * smoothstep(0.18, 0.55, h) * twinkle * 0.85;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  return new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), skyMat);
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

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.032, 8, 24),
      crestMat,
    );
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

function buildCompositeFlora(rng: () => number, floraColor: number, crystalColor: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f4756, roughness: 0.88, metalness: 0.08 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: floraColor,
    emissive: crystalColor,
    emissiveIntensity: 0.34,
    roughness: 0.52,
  });
  const podMat = new THREE.MeshStandardMaterial({
    color: crystalColor,
    emissive: crystalColor,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });

  const height = 1.9 + rng() * 2.4;

  // Base com raízes para não parecer cilindro colado
  const rootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 0.45, 7), trunkMat);
  rootBase.position.y = 0.22;
  rootBase.castShadow = true;
  rootBase.receiveShadow = true;
  g.add(rootBase);

  const swayPivot = new THREE.Group();
  swayPivot.position.y = 0.3;
  swayPivot.userData.swayPhase = rng() * Math.PI * 2;
  g.add(swayPivot);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, height, 8), trunkMat);
  trunk.position.y = height / 2;
  trunk.castShadow = true;
  swayPivot.add(trunk);

  // Copa em 2 níveis estilizados (No Man's Sky)
  const capRadius = 0.95 + rng() * 0.55;
  const lowerCap = new THREE.Mesh(new THREE.DodecahedronGeometry(capRadius, 1), crownMat);
  lowerCap.scale.set(1.1, 0.52, 1.1);
  lowerCap.position.y = height + 0.1;
  lowerCap.castShadow = true;
  swayPivot.add(lowerCap);

  const upperCap = new THREE.Mesh(new THREE.ConeGeometry(capRadius * 0.72, 1.05, 7), crownMat);
  upperCap.position.y = height + 0.65;
  upperCap.castShadow = true;
  swayPivot.add(upperCap);

  // Frutos/esporos bioluminescentes laterais
  for (let p = 0; p < 2; p++) {
    const a = p * Math.PI + rng();
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), podMat);
    pod.position.set(Math.cos(a) * 0.52, height * 0.75, Math.sin(a) * 0.52);
    swayPivot.add(pod);
  }

  return g;
}

function buildCompositeMineral(rng: () => number, crystalColor: number): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x3f4754, roughness: 0.9, metalness: 0.16 });
  const veinMat = new THREE.MeshStandardMaterial({
    color: crystalColor,
    emissive: crystalColor,
    emissiveIntensity: 1.25,
    roughness: 0.18,
    metalness: 0.42,
  });
  const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 + rng() * 0.35, 0), rockMat);
  base.scale.set(1.2, 0.75, 1.15);
  base.position.y = 0.42;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  for (let i = 0; i < 4; i++) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), veinMat);
    shard.scale.set(0.65, 2.3 + rng() * 1.1, 0.65);
    shard.position.set((rng() - 0.5) * 0.65, 0.98, (rng() - 0.5) * 0.65);
    shard.rotation.set((rng() - 0.5) * 0.55, rng() * Math.PI, (rng() - 0.5) * 0.55);
    shard.castShadow = true;
    g.add(shard);
  }
  return g;
}

function unlockFormForBiome(planet: PlanetDefinition): OrganicFormId | undefined {
  if (planet.id === 'planet-001') return 'feline';
  if (planet.biome === 'crystal-archipelago') return 'aquatic';
  if (planet.biome === 'bioluminescent-canopy') return 'glider';
  if (planet.biome === 'obsidian-forge' || planet.biome === 'toxic-mire') return 'armored';
  return undefined;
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

  const isArchipelago = planet.biome === 'crystal-archipelago';
  const isMetropolis = planet.biome === 'quarantine-metropolis';
  const reliefAmp = planet.id === 'planet-001' ? 2.4 : 1.75;

  const heightAt = (x: number, z: number): number => {
    if (isArchipelago || isMetropolis) return 0;
    return sampleLocalTerrainHeight(planet.seed, x, z, reliefAmp, 15);
  };

  // SkyDome com gradiente shader, sol e estrelas
  const skyDome = buildShaderSkyDome(planet);
  root.add(skyDome);

  // Planeta gigante anelado e lua visíveis no horizonte do céu (estilo No Man's Sky)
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

  // Anel de nuvens atmosféricas em movimento lento
  const cloudRingGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  for (let i = 0; i < 14; i++) {
    const ca = (i / 14) * Math.PI * 2;
    const dist = 70 + (i % 3) * 28;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(8 + (i % 4) * 3, 10, 8), cloudMat);
    puff.scale.set(2.4, 0.32, 1.5);
    puff.position.set(Math.cos(ca) * dist, 38 + (i % 3) * 5, Math.sin(ca) * dist);
    puff.rotation.y = ca;
    cloudRingGroup.add(puff);
  }
  skyHorizonGroup.add(cloudRingGroup);
  root.add(skyHorizonGroup);

  // Textura procedural do solo
  const terrainTex = createBiomeTerrainTextures(
    planet.biome,
    planet.palette.ground,
    planet.palette.groundAccent,
    planet.palette.crystalEmissive,
    planet.seed,
  );
  if (terrainTex) {
    disposableTextures.push(terrainTex.map, terrainTex.bumpMap);
  }

  let waterCausticsTex: THREE.CanvasTexture | null = null;

  if (isArchipelago) {
    waterCausticsTex = createWaterCausticsTexture(planet.palette.water);
    if (waterCausticsTex) disposableTextures.push(waterCausticsTex);

    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshStandardMaterial({
        color: planet.palette.water,
        map: waterCausticsTex ?? undefined,
        emissive: 0x063b50,
        emissiveIntensity: 0.48,
        roughness: 0.2,
        metalness: 0.32,
        transparent: true,
        opacity: 0.92,
      }),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -1.1;
    ocean.receiveShadow = true;
    root.add(ocean);

    const islands = [
      { id: 'sanctuary', x: 0, z: 18, rx: 38, rz: 34 },
      { id: 'west', x: -66, z: -28, rx: 22, rz: 20 },
      { id: 'east', x: 68, z: -22, rx: 24, rz: 21 },
      { id: 'north', x: 4, z: 88, rx: 21, rz: 18 },
      { id: 'south', x: -12, z: -78, rx: 19, rz: 18 },
    ];
    const baseMat = new THREE.MeshStandardMaterial({
      color: planet.palette.ground,
      map: terrainTex?.map,
      bumpMap: terrainTex?.bumpMap,
      bumpScale: 0.35,
      roughness: 0.92,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: planet.palette.groundAccent,
      map: terrainTex?.map,
      bumpMap: terrainTex?.bumpMap,
      bumpScale: 0.25,
      roughness: 0.94,
    });
    for (const isl of islands) {
      const base = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), baseMat);
      base.scale.set(isl.rx, 2.7, isl.rz);
      base.position.set(isl.x, -2.7, isl.z);
      base.receiveShadow = true;
      root.add(base);

      const top = new THREE.Mesh(new THREE.CircleGeometry(1, 36), topMat);
      top.scale.set(isl.rx * 0.96, isl.rz * 0.96, 1);
      top.rotation.x = -Math.PI / 2;
      top.position.set(isl.x, 0.015, isl.z);
      top.receiveShadow = true;
      root.add(top);
    }

    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x8b9e9b, roughness: 0.78, metalness: 0.12 });
    const bridgeLinks = [
      [{ x: -34, z: 0 }, { x: -49, z: -18 }],
      [{ x: 35, z: 3 }, { x: 52, z: -15 }],
      [{ x: 2, z: 48 }, { x: 4, z: 70 }],
      [{ x: -8, z: -15 }, { x: -10, z: -61 }],
    ];
    for (const [a, b] of bridgeLinks) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.65, len), bridgeMat);
      bridge.position.set((a.x + b.x) / 2, -0.05, (a.z + b.z) / 2);
      bridge.rotation.y = Math.atan2(dx, dz);
      bridge.castShadow = true;
      bridge.receiveShadow = true;
      root.add(bridge);
    }
  } else {
    const planeGeo = new THREE.PlaneGeometry(240, 240, 56, 56);
    planeGeo.rotateX(-Math.PI / 2);
    const pos = planeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      pos.setY(i, heightAt(vx, vz));
    }
    planeGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      planeGeo,
      new THREE.MeshStandardMaterial({
        color: planet.palette.ground,
        map: terrainTex?.map,
        bumpMap: terrainTex?.bumpMap,
        bumpScale: 0.42,
        roughness: 0.9,
        metalness: 0.08,
      }),
    );
    ground.receiveShadow = true;
    root.add(ground);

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
      for (const b of bSpecs) {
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
      }
    }
  }

  // Nave de Tomas pousada na superfície (Abrigo Inicial + Ponto de Decolagem)
  const shipRig = new SpaceshipRig(1);
  const shipY = heightAt(planet.shipLandingPad.x, planet.shipLandingPad.z);
  shipRig.root.position.set(planet.shipLandingPad.x, shipY, planet.shipLandingPad.z);
  shipRig.root.rotation.y = 0.4;
  shipRig.setLandingGearVisible(true);
  shipRig.root.userData.isSpaceship = true;
  root.add(shipRig.root);
  scannableMeshes.push(shipRig.root);

  // Plataforma física sob a nave
  const padMesh = createApprovedModuleMesh('module_landing_pad');
  padMesh.position.set(planet.shipLandingPad.x, shipY - 0.05, planet.shipLandingPad.z);
  root.add(padMesh);

  // Portal de Glifos Estelar
  const portalGroup = createApprovedModuleMesh('module_portal_gate');
  const pY = heightAt(planet.portalPosition.x, planet.portalPosition.z);
  portalGroup.position.set(planet.portalPosition.x, pY, planet.portalPosition.z);
  portalGroup.rotation.y = 0.45;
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

  // Flora Procedural com movimento ao vento
  const foliageDensity = cngProfile?.foliageDensity ?? 1;
  const floraCount = Math.max(10, Math.round(18 * foliageDensity));
  for (let i = 0; i < floraCount; i++) {
    const angle = (i / floraCount) * Math.PI * 2 + rng() * 0.4;
    const dist = 13 + rng() * 44;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (isMetropolis && (Math.abs(x) < 9 || Math.abs(z) < 9)) continue;

    const flora = buildCompositeFlora(rng, planet.palette.floraPrimary, planet.palette.crystalEmissive);
    flora.position.set(x, heightAt(x, z), z);
    const fName = `${FLORA_PREFIXES[(planet.seed + i) % FLORA_PREFIXES.length]} ${FLORA_SUFFIXES[(i * 3) % FLORA_SUFFIXES.length]}`;
    flora.userData.scannable = {
      scanned: false,
      discovery: {
        id: `${planet.id}:flora:${i}`,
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
    root.add(flora);
    scannableMeshes.push(flora);
    minableMeshes.push(flora);
    swayNodes.push(flora);
  }

  // Depósitos Minerais
  const mineralCount = Math.max(9, Math.round(14 * foliageDensity));
  for (let i = 0; i < mineralCount; i++) {
    const angle = (i / mineralCount) * Math.PI * 2 + 0.25 + rng() * 0.35;
    const dist = 11 + rng() * 42;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (isMetropolis && (Math.abs(x) < 8 || Math.abs(z) < 8)) continue;

    const mineral = buildCompositeMineral(rng, planet.palette.crystalEmissive);
    mineral.position.set(x, heightAt(x, z), z);
    const mName = `${MINERAL_PREFIXES[(planet.seed + i) % MINERAL_PREFIXES.length]}${MINERAL_SUFFIXES[(i + 2) % MINERAL_SUFFIXES.length]}`;
    const resId: ResourceId = i % 3 === 0 ? planet.resources.exotic : planet.resources.primary;
    mineral.userData.scannable = {
      scanned: false,
      discovery: {
        id: `${planet.id}:mineral:${i}`,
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
    root.add(mineral);
    scannableMeshes.push(mineral);
    minableMeshes.push(mineral);
  }

  // Fauna Procedural Articulada + 1º Organismo Nativo do Planeta 001
  const biomeFormUnlock = unlockFormForBiome(planet);
  const creatureCount = planet.sentinelActivity === 'Agressivo' ? 6 : 5;
  for (let i = 0; i < creatureCount; i++) {
    const isNativeCatSpecimen = planet.id === 'planet-001' && i === 0;
    const isSentinel = !isNativeCatSpecimen && i === creatureCount - 1 && planet.sentinelActivity !== 'Passivo';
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
          ? 'Primeiro organismo mapeado por Tomas: libera Forma Felina preservando integralmente a consciência do nativo.'
          : isSentinel
            ? `Unidade de vigilância (${planet.sentinelActivity}) monitorando extrações.`
            : 'Criatura adaptada ao bioma local; mapeável pelo Visor da Cowila.',
        discoveredBy: 'Tomas',
        visibility: 'private',
        unlocksFormId: formUnlock,
        rewardCredits: isNativeCatSpecimen ? 500 : isSentinel ? 340 : 280,
        rewardResource: isSentinel ? 'chromatic' : 'oxygen',
        rewardAmount: 14,
      },
    } satisfies ScannableTargetData;

    root.add(group);
    scannableMeshes.push(group);
    animatedNodes.push(group);
    creatures.push({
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

  // Partículas ambientais vivas (brasas/esporos flutuantes em todos os mundos + clima)
  const bioCount = 90;
  const bioPos = new Float32Array(bioCount * 3);
  for (let i = 0; i < bioCount; i++) {
    bioPos[i * 3] = (rng() - 0.5) * 55;
    bioPos[i * 3 + 1] = rng() * 11;
    bioPos[i * 3 + 2] = (rng() - 0.5) * 55;
  }
  const bioGeo = new THREE.BufferGeometry();
  bioGeo.setAttribute('position', new THREE.BufferAttribute(bioPos, 3));
  const bioMotes = new THREE.Points(
    bioGeo,
    new THREE.PointsMaterial({
      color: planet.palette.crystalEmissive,
      size: 0.19,
      transparent: true,
      opacity: 0.78,
    }),
  );
  root.add(bioMotes);

  // Partículas climáticas escaladas pelo CNG
  let hazardParticles: THREE.Points | null = null;
  if (planet.weather !== 'clear') {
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

      const mesh = createApprovedModuleMesh(p.assetId);
      mesh.position.set(p.x, heightAt(p.x, p.z), p.z);
      mesh.rotation.y = p.rotationY;
      placementsGroup.add(mesh);
      animatedNodes.push(mesh);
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
    heightAt,
    syncPlacements,
    update(dt: number, elapsed: number) {
      shipRig.setThrusters(false, 0, elapsed);

      // Céu shader + nuvens + planeta gigante
      const skyMat = skyDome.material as THREE.ShaderMaterial;
      if (skyMat.uniforms?.uTime) {
        skyMat.uniforms.uTime.value = elapsed;
      }
      cloudRingGroup.rotation.y = elapsed * 0.014;
      giantPlanet.rotation.y = elapsed * 0.025;
      orbitMoon.rotation.y = elapsed * 0.05;

      // Cáustica viva do oceano
      if (waterCausticsTex) {
        waterCausticsTex.offset.x = (elapsed * 0.018) % 1;
        waterCausticsTex.offset.y = (elapsed * 0.012) % 1;
      }

      // Movimento articulado de fauna e sentinelas
      for (const c of creatures) {
        c.phase += dt * c.speed;
        const nx = c.originX + Math.cos(c.phase) * c.radius;
        const nz = c.originZ + Math.sin(c.phase) * c.radius;
        const dx = -Math.sin(c.phase);
        const dz = Math.cos(c.phase);
        const groundY = heightAt(nx, nz);
        c.group.position.set(nx, groundY + (c.isSentinel ? Math.sin(elapsed * 3.2) * 0.22 : 0), nz);
        c.group.rotation.y = Math.atan2(dx, dz);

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

      // Balanço suave da flora alienígena ao vento
      for (const flora of swayNodes) {
        flora.traverse((child) => {
          const ph = child.userData.swayPhase as number | undefined;
          if (ph !== undefined) {
            child.rotation.z = Math.sin(elapsed * 1.35 + ph) * 0.045;
            child.rotation.x = Math.cos(elapsed * 1.1 + ph) * 0.035;
          }
        });
      }

      // Animações de portais, sentinelas, beacons e holo-anéis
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

      // Esporos / brasas subindo suavemente
      const bioAttr = bioMotes.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < bioAttr.count; i++) {
        let y = bioAttr.getY(i) + dt * (0.85 + (i % 3) * 0.35);
        if (y > 11.5) y = 0.3;
        bioAttr.setY(i, y);
      }
      bioAttr.needsUpdate = true;

      if (hazardParticles) {
        const pos = hazardParticles.geometry.attributes.position as THREE.BufferAttribute;
        const fallSpeed = planet.weather === 'snow' ? 3.5 : 14;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - fallSpeed * dt;
          if (y < 0) y = 24;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    },
    dispose() {
      disposableTextures.forEach((tex) => tex.dispose());
      root.traverse((obj) => {
        const renderable = obj as THREE.Mesh | THREE.Points | THREE.Line;
        if (!renderable.geometry) return;
        renderable.geometry.dispose();
        const mats = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.bumpMap?.dispose();
          std.dispose();
        });
      });
    },
  };
}
