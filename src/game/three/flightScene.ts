import * as THREE from 'three';
import type { PlanetDefinition, StarSystemDefinition } from '../expansion/contracts';
import {
  buildPhysicsEnvironmentFromSystem,
  createSpacecraftSimulationState,
  stepSpacecraftPhysics,
  syncSimWithSpacecraftMeta,
  type PropulsionMode,
  type SolidObstacleBody,
  type SpacecraftSimulationState,
} from '../space/spacecraftPhysics';
import { createInitialSpacecraftState, type SpacecraftState } from '../space/spacecraftSystem';
import {
  createAccretionDiskTexture,
  createNebulaCloudTexture,
  createPlanetOrbTexture,
  createStarGlowTexture,
} from './proceduralTextures';
import { SpaceshipRig } from './spaceshipRig';

export interface FlightSceneHandle {
  root: THREE.Group;
  ship: SpaceshipRig;
  planetTargets: THREE.Object3D[];
  update: (
    dt: number,
    elapsed: number,
    controlsState: {
      forward: number;
      yawInput: number;
      vertical: number;
      boost: boolean;
      brake?: boolean;
    },
  ) => {
    nearestPlanet: PlanetDefinition | null;
    nearestDist: number;
    speed: number;
    sim: SpacecraftSimulationState;
  };
  resetShipNearPlanet: (planetId: string) => void;
  syncSpacecraft: (spacecraft: SpacecraftState) => void;
  setPropulsionMode: (mode: PropulsionMode) => void;
  getSimulationState: () => SpacecraftSimulationState;
  dispose: () => void;
}

const _tmpVec = new THREE.Vector3();

/**
 * Cena 3D de Voo Espacial Orbital dentro de um Sistema Estelar com simulação física completa:
 * gravidade multi-corpo (estrela, planetas, luas), inércia newtoniana, termodinâmica estelar,
 * reentrada atmosférica, clima espacial/planetário, colisões contínuas com asteroides/estação/outras naves/detritos.
 */
export function buildSpaceFlightScene(
  system: StarSystemDefinition,
  initialSpacecraft: SpacecraftState = createInitialSpacecraftState(),
): FlightSceneHandle {
  const root = new THREE.Group();
  root.name = `flight:${system.id}`;
  const planetTargets: THREE.Object3D[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const starGlowTex = createStarGlowTexture();
  if (starGlowTex) disposableTextures.push(starGlowTex);

  const nebulaTexA = createNebulaCloudTexture(0x8b5cf6);
  const nebulaTexB = createNebulaCloudTexture(0x06b6d4);
  if (nebulaTexA) disposableTextures.push(nebulaTexA);
  if (nebulaTexB) disposableTextures.push(nebulaTexB);

  const accretionTex = createAccretionDiskTexture();
  if (accretionTex) disposableTextures.push(accretionTex);

  // Campo estelar espacial multi-colorido
  const starCount = 1400;
  const sPos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const cTmp = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const r = 120 + (i % 45) * 2.8;
    const th = i * 2.39996;
    const ph = Math.acos(1 - 2 * ((i + 0.5) / starCount));
    sPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    sPos[i * 3 + 1] = r * Math.cos(ph);
    sPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    cTmp.setHex(i % 6 === 0 ? 0x93c5fd : i % 5 === 0 ? 0xfde047 : 0xf8fafc);
    sCol[i * 3] = cTmp.r;
    sCol[i * 3 + 1] = cTmp.g;
    sCol[i * 3 + 2] = cTmp.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  root.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 0.75,
        map: starGlowTex ?? undefined,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );

  // Nebulosas no fundo do espaço orbital
  if (nebulaTexA && nebulaTexB) {
    const nebSpots = [
      { x: -90, y: 24, z: -115, tex: nebulaTexA, s: 75 },
      { x: 95, y: -18, z: -110, tex: nebulaTexB, s: 82 },
      { x: 10, y: 42, z: 125, tex: nebulaTexA, s: 68 },
    ];
    for (const n of nebSpots) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: n.tex,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sp.position.set(n.x, n.y, n.z);
      sp.scale.set(n.s, n.s * 0.72, 1);
      root.add(sp);
    }
  }

  // Buraco Negro distante visível no horizonte espacial
  const distantBh = new THREE.Group();
  distantBh.position.set(-68, 22, -88);
  distantBh.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000 }),
    ),
  );
  const bhDisk = new THREE.Mesh(
    new THREE.RingGeometry(3.6, 11.5, 48),
    new THREE.MeshBasicMaterial({
      map: accretionTex ?? undefined,
      color: 0xfdba74,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  bhDisk.rotation.x = Math.PI * 0.36;
  distantBh.add(bhDisk);
  root.add(distantBh);

  // Constelação & Cometa
  const constellationPts = [
    new THREE.Vector3(72, 34, -95),
    new THREE.Vector3(84, 42, -88),
    new THREE.Vector3(96, 36, -92),
    new THREE.Vector3(92, 24, -104),
    new THREE.Vector3(78, 26, -102),
    new THREE.Vector3(72, 34, -95),
  ];
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(constellationPts),
      new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.45 }),
    ),
  );

  const cometGroup = new THREE.Group();
  cometGroup.add(
    new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 12), new THREE.MeshBasicMaterial({ color: 0xe0f2fe })),
  );
  const cometTail = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 10.5, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  cometTail.position.set(5.2, 0.8, 0);
  cometTail.rotation.z = -Math.PI * 0.45;
  cometGroup.add(cometTail);
  cometGroup.position.set(-48, 12, 46);
  root.add(cometGroup);

  // Estrela Central + Coroa
  root.add(
    new THREE.Mesh(new THREE.SphereGeometry(6.2, 24, 24), new THREE.MeshBasicMaterial({ color: system.starColor })),
  );
  let starCorona: THREE.Sprite | null = null;
  if (starGlowTex) {
    starCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starGlowTex,
        color: system.starColor,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    starCorona.scale.set(24, 24, 1);
    root.add(starCorona);
  }

  // Ambiente físico base do sistema estelar
  const physEnv = buildPhysicsEnvironmentFromSystem(system, 0);

  // Planetas e Luas orbitando no espaço navegável
  const planetNodes: Array<{
    mesh: THREE.Mesh;
    moonPivot?: THREE.Group;
    moonMesh?: THREE.Mesh;
    planet: PlanetDefinition;
    moonObstacle?: SolidObstacleBody;
  }> = [];

  system.planets.forEach((p, idx) => {
    const dist = 24 + idx * 20;
    const angle = (p.seed % 628) / 100;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;

    const orbitRing = new THREE.Mesh(
      new THREE.RingGeometry(dist - 0.1, dist + 0.1, 72),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      }),
    );
    orbitRing.rotation.x = -Math.PI / 2;
    root.add(orbitRing);

    const orbTex = createPlanetOrbTexture(p.palette.groundAccent, p.palette.crystalEmissive, p.seed);
    if (orbTex) disposableTextures.push(orbTex);

    const radius = p.isMoon ? 2.6 : 4.2 + (p.seed % 3) * 0.7;
    const incY = Math.sin(THREE.MathUtils.degToRad(p.orbitalInclinationDeg ?? 0) * 2.2) * dist * 0.25;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 28, 22),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: orbTex ?? undefined,
        emissive: p.palette.crystalEmissive,
        emissiveIntensity: 0.24,
        roughness: 0.56,
        metalness: 0.15,
      }),
    );
    mesh.position.set(px, (p.isMoon ? 3.5 : 0) + incY, pz);
    mesh.userData.planetDef = p;
    root.add(mesh);
    planetTargets.push(mesh);

    let moonPivot: THREE.Group | undefined;
    let moonMesh: THREE.Mesh | undefined;
    let moonObstacle: SolidObstacleBody | undefined;
    if (!p.isMoon) {
      moonPivot = new THREE.Group();
      mesh.add(moonPivot);
      const moonRadius = radius * 0.24;
      moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(moonRadius, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 }),
      );
      moonMesh.position.set(radius * 1.85, 0.8, 0);
      moonPivot.add(moonMesh);

      moonObstacle = {
        id: `obs-moon:${p.id}`,
        name: `Lua de ${p.name}`,
        kind: 'moon',
        x: px + radius * 1.85,
        y: mesh.position.y + 0.8,
        z: pz,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: moonRadius,
        massKg: 7.34e22,
        materialHardness: 1.5,
      };
      physEnv.obstacles.push(moonObstacle);
      physEnv.gravBodies.push({
        id: `grav-moon:${p.id}`,
        name: `Lua de ${p.name}`,
        kind: 'moon',
        x: moonObstacle.x,
        y: moonObstacle.y,
        z: moonObstacle.z,
        radius: moonRadius,
        massKg: 7.34e22,
        muScene: 24,
        gravityG: 0.17,
      });
    }

    planetNodes.push({ mesh, moonPivot, moonMesh, planet: p, moonObstacle });

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 1.28, radius * 1.75, 42),
      new THREE.MeshBasicMaterial({
        color: p.palette.crystalEmissive,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.set(Math.PI * 0.44, 0.2, 0);
    mesh.add(ring);
  });

  // Cinturão de Asteroides Espaciais com colisores sólidos
  const asteroidGeo = new THREE.DodecahedronGeometry(0.85, 0);
  const asteroidMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.9,
    metalness: 0.18,
  });
  const asteroids: Array<{ mesh: THREE.Mesh; obstacle: SolidObstacleBody; orbitR: number; baseA: number; speedA: number }> = [];
  for (let i = 0; i < 48; i++) {
    const ast = new THREE.Mesh(asteroidGeo, asteroidMat);
    const r = 16 + (i % 15) * 4.5;
    const a = i * 0.85;
    const sc = 0.6 + (i % 5) * 0.35;
    const py = ((i % 7) - 3) * 2.4;
    ast.position.set(Math.cos(a) * r, py, Math.sin(a) * r);
    ast.scale.setScalar(sc);
    root.add(ast);

    const obs: SolidObstacleBody = {
      id: `obs-ast:${i}`,
      name: `Asteroide Cinturão #${i + 1}`,
      kind: i % 8 === 0 ? 'meteorite' : 'asteroid',
      x: ast.position.x,
      y: py,
      z: ast.position.z,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.85 * sc,
      massKg: Math.round(12_000 * Math.pow(sc, 3)),
      materialHardness: 1.35,
    };
    physEnv.obstacles.push(obs);
    asteroids.push({ mesh: ast, obstacle: obs, orbitR: r, baseA: a, speedA: 0.028 / Math.sqrt(r * 0.1) });
  }

  // Campo de Destroços Espaciais (colisores pequenos)
  const debrisGeo = new THREE.BoxGeometry(0.42, 0.24, 0.65);
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.4 });
  for (let i = 0; i < 12; i++) {
    const deb = new THREE.Mesh(debrisGeo, debrisMat);
    const a = i * 0.52 + 0.3;
    const r = 29 + (i % 4) * 5;
    deb.position.set(Math.cos(a) * r, ((i % 3) - 1) * 1.6, Math.sin(a) * r);
    deb.rotation.set(i, i * 0.7, 0);
    root.add(deb);
    physEnv.obstacles.push({
      id: `obs-debris:${i}`,
      name: `Detrito Orbital #${i + 1}`,
      kind: 'debris',
      x: deb.position.x,
      y: deb.position.y,
      z: deb.position.z,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 0.65,
      massKg: 950,
      materialHardness: 0.75,
    });
  }

  // Estação Orbital Estilo NASA ISS / Lunar Gateway (colisor sólido)
  const gatewayGroup = new THREE.Group();
  const anchorNode = planetNodes[0];
  if (anchorNode) {
    gatewayGroup.position.set(
      anchorNode.mesh.position.x + 8.5,
      anchorNode.mesh.position.y + 4.2,
      anchorNode.mesh.position.z - 5.5,
    );
  } else {
    gatewayGroup.position.set(14, 5, 14);
  }
  const trussMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.28 });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.18,
    metalness: 0.65,
    roughness: 0.22,
  });
  gatewayGroup.add(new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 0.35), trussMat));
  const habModule = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.8, 14), trussMat);
  habModule.rotation.x = Math.PI / 2;
  gatewayGroup.add(habModule);
  const dockingNode = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), trussMat);
  dockingNode.position.set(0, 0, 1.5);
  gatewayGroup.add(dockingNode);
  for (const sx of [-2.6, -1.6, 1.6, 2.6]) {
    for (const sz of [-1.8, 1.8]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.04, 2.8), solarMat);
      wing.position.set(sx, 0, sz);
      gatewayGroup.add(wing);
    }
  }
  root.add(gatewayGroup);

  physEnv.obstacles.push({
    id: 'obs-station:gateway',
    name: 'Estação Orbital Gateway-ISS',
    kind: 'station',
    x: gatewayGroup.position.x,
    y: gatewayGroup.position.y,
    z: gatewayGroup.position.z,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 3.4,
    massKg: 420_000,
    materialHardness: 1.75,
  });

  // Nave Aliada/Patrulha Cowila em órbita (outra nave com colisor sólido móvel)
  const patrolRig = new SpaceshipRig(2, 'heavy');
  patrolRig.setLandingGearVisible(false);
  patrolRig.root.scale.setScalar(0.9);
  root.add(patrolRig.root);
  const patrolObstacle: SolidObstacleBody = {
    id: 'obs-ship:cowila-patrol',
    name: 'Cargueiro Cowila Delta-V',
    kind: 'ship',
    x: 34,
    y: 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 2.1,
    massKg: 82_000,
    materialHardness: 1.45,
  };
  physEnv.obstacles.push(patrolObstacle);

  // Nave Pilotável do Jogador
  let activeSpacecraftMeta = initialSpacecraft;
  const ship = new SpaceshipRig(
    initialSpacecraft.tierLevel,
    initialSpacecraft.shipClass ?? 'explorer',
  );
  ship.setLandingGearVisible(false);
  root.add(ship.root);

  const sim = createSpacecraftSimulationState(initialSpacecraft, {
    x: 0,
    y: 2,
    z: 35,
    yaw: Math.PI,
  });

  const resetShipNearPlanet = (planetId: string) => {
    const found = planetNodes.find((n) => n.planet.id === planetId) ?? planetNodes[0];
    if (found) {
      const r = found.planet.isMoon ? 2.6 : 4.2 + (found.planet.seed % 3) * 0.7;
      sim.x = found.mesh.position.x;
      sim.y = found.mesh.position.y + 1.4;
      sim.z = found.mesh.position.z + r + 8.5;
      sim.yaw = Math.PI;
      // Velocidade orbital tangencial inicial suave para entrar em órbita natural ao decolar
      sim.vx = 2.6;
      sim.vy = 0;
      sim.vz = -4.2;
    } else {
      sim.x = 0;
      sim.y = 2;
      sim.z = 32;
      sim.yaw = Math.PI;
      sim.vx = 0;
      sim.vy = 0;
      sim.vz = -6;
    }
    ship.root.position.set(sim.x, sim.y, sim.z);
    ship.root.rotation.y = sim.yaw;
  };

  resetShipNearPlanet(system.planets[0]?.id ?? '');

  return {
    root,
    ship,
    planetTargets,
    resetShipNearPlanet,
    syncSpacecraft(nextMeta) {
      activeSpacecraftMeta = nextMeta;
      const cls = nextMeta.shipClass ?? 'explorer';
      if (ship.getShipClass() !== cls) {
        ship.setShipClass(cls);
      }
      syncSimWithSpacecraftMeta(sim, nextMeta);
    },
    setPropulsionMode(mode) {
      sim.propulsionMode = mode;
    },
    getSimulationState() {
      return sim;
    },
    update(dt, elapsed, controlsState) {
      physEnv.elapsedSec = elapsed;

      // Atualiza rotação planetária & posição real das luas
      for (const node of planetNodes) {
        node.mesh.rotation.y += 0.14 * dt;
        if (node.moonPivot && node.moonMesh && node.moonObstacle) {
          node.moonPivot.rotation.y += 0.55 * dt;
          node.moonMesh.getWorldPosition(_tmpVec);
          node.moonObstacle.x = _tmpVec.x;
          node.moonObstacle.y = _tmpVec.y;
          node.moonObstacle.z = _tmpVec.z;
          const gravMoon = physEnv.gravBodies.find((g) => g.id === `grav-moon:${node.planet.id}`);
          if (gravMoon) {
            gravMoon.x = _tmpVec.x;
            gravMoon.y = _tmpVec.y;
            gravMoon.z = _tmpVec.z;
          }
        }
      }

      // Atualiza asteroides em órbita lenta
      for (let i = 0; i < asteroids.length; i++) {
        const item = asteroids[i];
        item.mesh.rotation.x += 0.25 * dt;
        item.mesh.rotation.y += 0.35 * dt;
        const angle = item.baseA + elapsed * item.speedA;
        const nx = Math.cos(angle) * item.orbitR;
        const nz = Math.sin(angle) * item.orbitR;
        item.obstacle.vx = (nx - item.mesh.position.x) / Math.max(0.001, dt);
        item.obstacle.vz = (nz - item.mesh.position.z) / Math.max(0.001, dt);
        item.mesh.position.x = nx;
        item.mesh.position.z = nz;
        item.obstacle.x = nx;
        item.obstacle.z = nz;
      }

      // Atualiza nave de patrulha Cowila
      const pAngle = elapsed * 0.11;
      const px = Math.cos(pAngle) * 34;
      const pz = Math.sin(pAngle) * 34;
      patrolObstacle.vx = -Math.sin(pAngle) * 34 * 0.11;
      patrolObstacle.vz = Math.cos(pAngle) * 34 * 0.11;
      patrolObstacle.x = px;
      patrolObstacle.y = 2.5 + Math.sin(elapsed * 0.4) * 1.2;
      patrolObstacle.z = pz;
      patrolRig.root.position.set(patrolObstacle.x, patrolObstacle.y, patrolObstacle.z);
      patrolRig.root.rotation.y = -pAngle;
      patrolRig.setThrusters(true, 0.55, elapsed);

      // Passo de Física Completa da Nave
      stepSpacecraftPhysics(
        sim,
        physEnv,
        controlsState,
        dt,
        activeSpacecraftMeta.unlockedTechIds,
      );

      // Limite macio de fronteira do sistema (rebate suavemente para não perder a câmera no infinito)
      if (Math.hypot(sim.x, sim.z) > 125) {
        const scale = 125 / Math.hypot(sim.x, sim.z);
        sim.x *= scale;
        sim.z *= scale;
        sim.vx *= -0.5;
        sim.vz *= -0.5;
      }
      sim.y = THREE.MathUtils.clamp(sim.y, -28, 34);

      ship.root.position.set(sim.x, sim.y, sim.z);
      ship.root.rotation.y = sim.yaw;
      ship.root.rotation.z = sim.rollBank;
      ship.root.rotation.x = sim.pitchBank;

      const thrustersFiring = !sim.destroyed && !sim.isDriftingNoFuel && sim.throttle > 0.05;
      ship.setThrusters(thrustersFiring, sim.throttle, elapsed);

      const thermalGlow =
        sim.hullTempK > 450 ? THREE.MathUtils.clamp((sim.hullTempK - 450) / 1100, 0, 1) : 0;
      ship.setPhysicalEffects({
        thermalGlow,
        reentryIntensity: sim.reentryIntensity,
        frostIntensity: sim.frostIntensity,
        fireIntensity: sim.fireIntensity,
        shieldImpactFlash: sim.shieldImpactFlash,
        explosionFlash: sim.explosionFlash,
        destroyed: sim.destroyed,
        elapsed,
      });

      gatewayGroup.rotation.y = elapsed * 0.12;
      bhDisk.rotation.z = -elapsed * 1.1;
      if (starCorona) {
        const s = 24 + Math.sin(elapsed * 2.1) * 1.4;
        starCorona.scale.set(s, s, 1);
      }

      const cometAngle = elapsed * 0.16;
      cometGroup.position.set(
        Math.cos(cometAngle) * 56,
        10 + Math.sin(cometAngle * 2) * 3.5,
        Math.sin(cometAngle) * 56,
      );
      cometGroup.rotation.y = -cometAngle;

      return {
        nearestPlanet: sim.nearestPlanet,
        nearestDist: sim.nearestBodyDistUnits,
        speed: sim.speedUnitsS,
        sim,
      };
    },
    dispose() {
      disposableTextures.forEach((t) => t.dispose());
      root.traverse((obj) => {
        const m = obj as THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite;
        if ('geometry' in m && m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}
