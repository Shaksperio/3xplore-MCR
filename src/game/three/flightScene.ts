import * as THREE from 'three';
import type { PlanetDefinition, StarSystemDefinition } from '../expansion/contracts';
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
    controlsState: { forward: number; yawInput: number; vertical: number; boost: boolean },
  ) => { nearestPlanet: PlanetDefinition | null; nearestDist: number; speed: number };
  resetShipNearPlanet: (planetId: string) => void;
  dispose: () => void;
}

/**
 * Cena 3D de Voo Espacial Orbital dentro de um Sistema Estelar:
 * inclui estrelas brilhantes, nebulosas, buraco negro distante, planetas texturizados com anéis/luas e cinturão de asteroides.
 */
export function buildSpaceFlightScene(system: StarSystemDefinition): FlightSceneHandle {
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

  // Estrela Central do Sistema + Coroa Brilhante
  const centralStar = new THREE.Mesh(
    new THREE.SphereGeometry(6.2, 24, 24),
    new THREE.MeshBasicMaterial({ color: system.starColor }),
  );
  root.add(centralStar);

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

  // Planetas e Luas orbitando no espaço navegável
  const planetNodes: Array<{ mesh: THREE.Mesh; moonPivot?: THREE.Group; planet: PlanetDefinition }> = [];
  system.planets.forEach((p, idx) => {
    const dist = 24 + idx * 20;
    const angle = (p.seed % 628) / 100;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;

    // Trilha orbital visível ao redor da estrela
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
    if (!p.isMoon) {
      moonPivot = new THREE.Group();
      mesh.add(moonPivot);
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.24, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 }),
      );
      moon.position.set(radius * 1.85, 0.8, 0);
      moonPivot.add(moon);
    }

    planetNodes.push({ mesh, moonPivot, planet: p });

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

  // Cinturão de Asteroides Espaciais
  const asteroidGeo = new THREE.DodecahedronGeometry(0.85, 0);
  const asteroidMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.9,
    metalness: 0.18,
  });
  const asteroids: THREE.Mesh[] = [];
  for (let i = 0; i < 48; i++) {
    const ast = new THREE.Mesh(asteroidGeo, asteroidMat);
    const r = 16 + (i % 15) * 4.5;
    const a = i * 0.85;
    ast.position.set(Math.cos(a) * r, ((i % 7) - 3) * 2.4, Math.sin(a) * r);
    ast.scale.setScalar(0.6 + (i % 5) * 0.35);
    root.add(ast);
    asteroids.push(ast);
  }

  // Estação Orbital Estilo NASA ISS / Lunar Gateway (Hard Sci-Fi)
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
  const truss = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 0.35), trussMat);
  gatewayGroup.add(truss);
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

  // Nave Pilotável
  const ship = new SpaceshipRig(2);
  ship.setLandingGearVisible(false);
  root.add(ship.root);

  let shipYaw = 0;
  let shipSpeed = 12;

  const resetShipNearPlanet = (planetId: string) => {
    const found = planetNodes.find((n) => n.planet.id === planetId) ?? planetNodes[0];
    if (found) {
      ship.root.position.set(found.mesh.position.x, found.mesh.position.y + 1.5, found.mesh.position.z + 11);
      shipYaw = Math.PI;
    } else {
      ship.root.position.set(0, 2, 18);
      shipYaw = Math.PI;
    }
    shipSpeed = 10;
  };

  resetShipNearPlanet(system.planets[0]?.id ?? '');

  return {
    root,
    ship,
    planetTargets,
    resetShipNearPlanet,
    update(dt, elapsed, controlsState) {
      shipYaw -= controlsState.yawInput * 1.9 * dt;
      const targetSpeed = controlsState.boost
        ? 34
        : controlsState.forward > 0
          ? 22
          : controlsState.forward < 0
            ? 4
            : 11;
      shipSpeed = THREE.MathUtils.lerp(shipSpeed, targetSpeed, 1 - Math.exp(-4 * dt));

      let vx = Math.sin(shipYaw) * shipSpeed;
      let vz = Math.cos(shipYaw) * shipSpeed;

      // Atração gravitacional orbital sutil proporcional à gravidade do planeta próximo
      let nearestPlanet: PlanetDefinition | null = null;
      let nearestDist = Infinity;
      for (const node of planetNodes) {
        node.mesh.rotation.y += 0.14 * dt;
        if (node.moonPivot) {
          node.moonPivot.rotation.y += 0.55 * dt;
        }
        const dx = node.mesh.position.x - ship.root.position.x;
        const dy = node.mesh.position.y - ship.root.position.y;
        const dz = node.mesh.position.z - ship.root.position.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > 5.2 && d < 28) {
          const gPull = ((node.planet.gravityG ?? 1.0) * 14) / (d * d);
          vx += (dx / d) * gPull * 4.5;
          vz += (dz / d) * gPull * 4.5;
        }
        if (d < nearestDist) {
          nearestDist = d;
          nearestPlanet = node.planet;
        }
      }

      gatewayGroup.rotation.y = elapsed * 0.12;

      ship.root.position.x = THREE.MathUtils.clamp(ship.root.position.x + vx * dt, -110, 110);
      ship.root.position.z = THREE.MathUtils.clamp(ship.root.position.z + vz * dt, -110, 110);
      ship.root.position.y = THREE.MathUtils.clamp(
        ship.root.position.y + controlsState.vertical * 12 * dt,
        -18,
        24,
      );
      ship.root.rotation.y = shipYaw;
      ship.root.rotation.z = THREE.MathUtils.lerp(
        ship.root.rotation.z,
        -controlsState.yawInput * 0.42,
        1 - Math.exp(-6 * dt),
      );

      ship.setThrusters(shipSpeed > 5, shipSpeed / 34, elapsed);
      bhDisk.rotation.z = -elapsed * 1.1;
      if (starCorona) {
        const s = 24 + Math.sin(elapsed * 2.1) * 1.4;
        starCorona.scale.set(s, s, 1);
      }

      for (let i = 0; i < asteroids.length; i++) {
        asteroids[i].rotation.x += 0.25 * dt;
        asteroids[i].rotation.y += 0.35 * dt;
      }

      return { nearestPlanet, nearestDist, speed: shipSpeed };
    },
    dispose() {
      disposableTextures.forEach((t) => t.dispose());
      root.traverse((obj) => {
        const m = obj as THREE.Mesh | THREE.Points | THREE.Sprite;
        if ('geometry' in m && m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}
