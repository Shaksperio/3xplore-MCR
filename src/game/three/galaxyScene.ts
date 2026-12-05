import * as THREE from 'three';
import type {
  AutonomousAstroRecord,
  DeepSpaceCatalogObject,
  NasaSpacecraftProbe,
  PlanetDefinition,
  SpaceTrackableTarget,
  StarSystemDefinition,
} from '../expansion/contracts';
import {
  buildDeepSpaceCatalog,
  findClosestSpatialCandidateAlongRay,
  type SpatialSeekCandidate,
} from '../space/deepSpaceCatalog';
import {
  daysSinceJ2000,
  evaluateKeplerianState,
  sampleKeplerianOrbitCurve,
} from '../space/keplerianPhysics';
import { NASA_EYES_SPACECRAFT_PROBES } from '../space/nasaAstrophysics';
import {
  createAccretionDiskTexture,
  createNebulaCloudTexture,
  createPlanetOrbTexture,
  createStarGlowTexture,
} from './proceduralTextures';

function auToVisualRadius(au: number | undefined, fallbackIdx: number): number {
  if (au === undefined || au <= 0) {
    return 3.2 + fallbackIdx * 2.15;
  }
  return 2.6 + Math.pow(Math.max(0.015, au), 0.34) * 3.1 + fallbackIdx * 0.28;
}

function buildProbeMesh(probe: NasaSpacecraftProbe): THREE.Group {
  const g = new THREE.Group();
  const foilMat = new THREE.MeshStandardMaterial({
    color: probe.colorHex,
    emissive: probe.colorHex,
    emissiveIntensity: 0.55,
    metalness: 0.78,
    roughness: 0.28,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: 0x1e40af,
    emissiveIntensity: 0.35,
    metalness: 0.65,
    roughness: 0.32,
  });
  const bus = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), foilMat);
  g.add(bus);

  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.18, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.85, roughness: 0.22, side: THREE.DoubleSide }),
  );
  dish.position.y = 0.22;
  dish.rotation.x = Math.PI;
  g.add(dish);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.04, 0.28), panelMat);
  g.add(wing);
  return g;
}

export interface GalaxySceneHandle {
  root: THREE.Group;
  clickTargets: THREE.Object3D[];
  getDeepObjects: () => readonly DeepSpaceCatalogObject[];
  getSystemFocusPosition: (systemId: string, out: THREE.Vector3) => boolean;
  getTrackableWorldPosition: (target: SpaceTrackableTarget, out: THREE.Vector3) => boolean;
  findNearestObjectAlongRay: (
    ray: THREE.Ray,
    maxAngularRad?: number,
  ) => { target: SpaceTrackableTarget; worldPos: THREE.Vector3; radius: number } | null;
  setTrackedTarget: (target: SpaceTrackableTarget | null) => void;
  update: (elapsed: number, activeWorldId: string, simDaysJ2000?: number) => void;
  dispose: () => void;
}

function createSpaceLabelSprite(
  title: string,
  subtitle: string,
  accentColor: string,
  disposableTextures: THREE.Texture[],
  scaleWidth = 7.4,
): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Fundo escuro translúcido com borda nítida
  const pad = 10;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  const r = 18;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(pad + w - r, pad);
  ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
  ctx.lineTo(pad + w, pad + h - r);
  ctx.quadraticCurveTo(pad + w, pad + h, pad + w - r, pad + h);
  ctx.lineTo(pad + r, pad + h);
  ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();
  ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  // Ponto luminoso indicador
  ctx.beginPath();
  ctx.arc(36, 46, 9, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  // Título (Nome da estrela / planeta / astro)
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 28px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.slice(0, 30), 58, 46);

  // Subtítulo (Coordenadas + glifo / classe)
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 21px monospace';
  ctx.fillText(subtitle.slice(0, 38), 58, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposableTextures.push(tex);

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  sprite.scale.set(scaleWidth, scaleWidth * 0.25, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export function buildGalaxyMapScene(
  systems: readonly StarSystemDefinition[],
  activeWorldId: string,
  autonomousAstros: readonly AutonomousAstroRecord[] = [],
  activeSystemId?: string,
  galaxyIndex = 0,
): GalaxySceneHandle {
  const root = new THREE.Group();
  root.name = 'GalacticMapRoot';
  const clickTargets: THREE.Object3D[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const starGlowTex = createStarGlowTexture();
  if (starGlowTex) disposableTextures.push(starGlowTex);

  const accretionTex = createAccretionDiskTexture();
  if (accretionTex) disposableTextures.push(accretionTex);

  const nebulaColors = [0xa855f7, 0x06b6d4, 0xf43f5e, 0x10b981, 0x3b82f6];
  const nebulaTextures = nebulaColors
    .map((c) => createNebulaCloudTexture(c))
    .filter((t): t is THREE.CanvasTexture => Boolean(t));
  disposableTextures.push(...nebulaTextures);

  // 1. Via Láctea Espiral (4.400 estrelas coloridas em 4 braços espirais + bojo central)
  const spiralGroup = new THREE.Group();
  const starCount = 4400;
  const starPos = new Float32Array(starCount * 3);
  const starCols = new Float32Array(starCount * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < starCount; i++) {
    const arm = i % 4;
    const armFrac = i / starCount;
    const isCore = i < 700;
    const radius = isCore
      ? Math.pow((i / 700), 0.7) * 14
      : 6 + Math.pow(armFrac, 0.85) * 68;
    const spinAngle = radius * 0.14;
    const branchAngle = (arm / 4) * Math.PI * 2;
    const scatter = ((Math.sin(i * 12.9898) * 43758.5453) % 1);
    const scatter2 = ((Math.cos(i * 78.233) * 19341.123) % 1);
    const randAngle = scatter * (isCore ? Math.PI * 2 : 0.65);
    const angle = branchAngle + spinAngle + randAngle;

    starPos[i * 3] = Math.cos(angle) * radius + scatter2 * 2.5;
    starPos[i * 3 + 1] = ((scatter2 - 0.5) * (isCore ? 7.5 : 5.5)) - 3;
    starPos[i * 3 + 2] = Math.sin(angle) * radius + scatter * 2.5;

    if (isCore) {
      tmpColor.setHex(i % 2 === 0 ? 0xfef08a : 0xfdba74);
    } else if (i % 7 === 0) {
      tmpColor.setHex(0xf472b6);
    } else if (i % 5 === 0) {
      tmpColor.setHex(0x60a5fa);
    } else if (i % 3 === 0) {
      tmpColor.setHex(0xa5f3fc);
    } else {
      tmpColor.setHex(0xf8fafc);
    }
    starCols[i * 3] = tmpColor.r;
    starCols[i * 3 + 1] = tmpColor.g;
    starCols[i * 3 + 2] = tmpColor.b;
  }

  const spiralGeo = new THREE.BufferGeometry();
  spiralGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  spiralGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
  const spiralMat = new THREE.PointsMaterial({
    size: 0.75,
    map: starGlowTex ?? undefined,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  spiralGroup.add(new THREE.Points(spiralGeo, spiralMat));
  root.add(spiralGroup);

  // Estrelas distantes de fundo em 360° (escala cosmológica profunda)
  const bgCount = 1600;
  const bgPos = new Float32Array(bgCount * 3);
  for (let i = 0; i < bgCount; i++) {
    const r = 135 + (i % 85) * 4.4;
    const th = i * 2.39996;
    const ph = Math.acos(1 - 2 * ((i + 0.5) / bgCount));
    bgPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    bgPos[i * 3 + 1] = r * Math.cos(ph);
    bgPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
  root.add(
    new THREE.Points(
      bgGeo,
      new THREE.PointsMaterial({
        color: 0xe2e8f0,
        size: 0.9,
        map: starGlowTex ?? undefined,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );

  // 1b. Catálogo Profundo Navegável (Estrelas Distantes, Supergigantes, Nebulosas, Aglomerados e Galáxias Satélites)
  const deepObjects = buildDeepSpaceCatalog(
    systems[0]?.planets[0]?.universeId ?? 'universe-alfa',
    galaxyIndex,
    156,
  );
  const deepObjectMap = new Map<string, DeepSpaceCatalogObject>();
  const deepPointStars = deepObjects.filter((d) => d.category === 'Estrela Distante' || d.category === 'Supergigante');
  const deepLandmarks = deepObjects.filter((d) => d.category !== 'Estrela Distante' && d.category !== 'Supergigante');

  if (deepPointStars.length > 0) {
    const dsPos = new Float32Array(deepPointStars.length * 3);
    const dsCol = new Float32Array(deepPointStars.length * 3);
    const starInstGeo = new THREE.SphereGeometry(0.42, 10, 8);
    const starInstMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starInstMesh = new THREE.InstancedMesh(starInstGeo, starInstMat, deepPointStars.length);
    const dummyMatrix = new THREE.Matrix4();
    const dummyQuat = new THREE.Quaternion();
    const dummyScale = new THREE.Vector3();
    const dummyPos = new THREE.Vector3();

    deepPointStars.forEach((obj, idx) => {
      deepObjectMap.set(obj.id, obj);
      dsPos[idx * 3] = obj.coordinates.x;
      dsPos[idx * 3 + 1] = obj.coordinates.y;
      dsPos[idx * 3 + 2] = obj.coordinates.z;

      tmpColor.setHex(obj.colorHex);
      dsCol[idx * 3] = tmpColor.r;
      dsCol[idx * 3 + 1] = tmpColor.g;
      dsCol[idx * 3 + 2] = tmpColor.b;

      dummyPos.set(obj.coordinates.x, obj.coordinates.y, obj.coordinates.z);
      const s = obj.category === 'Supergigante' ? 1.85 : 1.05;
      dummyScale.setScalar(s);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      starInstMesh.setMatrixAt(idx, dummyMatrix);
      starInstMesh.setColorAt(idx, tmpColor);
    });
    starInstMesh.instanceMatrix.needsUpdate = true;
    if (starInstMesh.instanceColor) starInstMesh.instanceColor.needsUpdate = true;
    starInstMesh.computeBoundingSphere();
    root.add(starInstMesh);

    const dsGlowGeo = new THREE.BufferGeometry();
    dsGlowGeo.setAttribute('position', new THREE.BufferAttribute(dsPos, 3));
    dsGlowGeo.setAttribute('color', new THREE.BufferAttribute(dsCol, 3));
    root.add(
      new THREE.Points(
        dsGlowGeo,
        new THREE.PointsMaterial({
          size: 2.8,
          map: starGlowTex ?? undefined,
          vertexColors: true,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          sizeAttenuation: true,
        }),
      ),
    );
  }

  const extraSpinningGroups: THREE.Group[] = [];
  for (let idx = 0; idx < deepLandmarks.length; idx++) {
    const landmark = deepLandmarks[idx];
    deepObjectMap.set(landmark.id, landmark);

    const lmGroup = new THREE.Group();
    lmGroup.position.set(landmark.coordinates.x, landmark.coordinates.y, landmark.coordinates.z);
    root.add(lmGroup);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(2.6, landmark.visualRadius * 0.45), 14, 12),
      new THREE.MeshBasicMaterial({
        color: landmark.colorHex,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
      }),
    );
    hitSphere.userData.deepSpaceObject = landmark;
    lmGroup.add(hitSphere);
    clickTargets.push(hitSphere);

    if (landmark.category === 'Galáxia Satélite') {
      // Mini galáxia espiral navegável ao dar zoom para fora ou para o espaço profundo
      const miniCount = 520;
      const miniPos = new Float32Array(miniCount * 3);
      const miniCol = new Float32Array(miniCount * 3);
      for (let i = 0; i < miniCount; i++) {
        const r = Math.pow(i / miniCount, 0.72) * landmark.visualRadius * 1.65;
        const arm = (i % 2) * Math.PI;
        const ang = arm + r * 0.34 + (Math.sin(i * 19.3) * 0.45);
        miniPos[i * 3] = Math.cos(ang) * r;
        miniPos[i * 3 + 1] = ((Math.cos(i * 7.1) - 0.5) * 2.4) * (1 - r / (landmark.visualRadius * 2.2));
        miniPos[i * 3 + 2] = Math.sin(ang) * r;
        tmpColor.setHex(i < 90 ? 0xfef08a : landmark.colorHex);
        miniCol[i * 3] = tmpColor.r;
        miniCol[i * 3 + 1] = tmpColor.g;
        miniCol[i * 3 + 2] = tmpColor.b;
      }
      const miniGeo = new THREE.BufferGeometry();
      miniGeo.setAttribute('position', new THREE.BufferAttribute(miniPos, 3));
      miniGeo.setAttribute('color', new THREE.BufferAttribute(miniCol, 3));
      lmGroup.add(
        new THREE.Points(
          miniGeo,
          new THREE.PointsMaterial({
            size: 1.4,
            map: starGlowTex ?? undefined,
            vertexColors: true,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      lmGroup.rotation.set(0.32 + idx * 0.25, 0, -0.25 + idx * 0.2);
      extraSpinningGroups.push(lmGroup);
    } else if (landmark.category === 'Aglomerado Estelar') {
      const cCount = 160;
      const cPos = new Float32Array(cCount * 3);
      for (let i = 0; i < cCount; i++) {
        const rr = Math.pow((i % 37) / 37, 0.6) * landmark.visualRadius * 0.95;
        const th = i * 2.39996;
        const ph = Math.acos(1 - 2 * ((i + 0.5) / cCount));
        cPos[i * 3] = rr * Math.sin(ph) * Math.cos(th);
        cPos[i * 3 + 1] = rr * Math.cos(ph);
        cPos[i * 3 + 2] = rr * Math.sin(ph) * Math.sin(th);
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      lmGroup.add(
        new THREE.Points(
          cGeo,
          new THREE.PointsMaterial({
            color: landmark.colorHex,
            size: 1.2,
            map: starGlowTex ?? undefined,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
    } else if (nebulaTextures.length > 0) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: nebulaTextures[idx % nebulaTextures.length],
          color: landmark.colorHex,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sp.scale.set(landmark.visualRadius * 2.6, landmark.visualRadius * 1.8, 1);
      lmGroup.add(sp);
    }

    const lmLabel = createSpaceLabelSprite(
      landmark.name,
      `${landmark.category} · ${landmark.distanceLy.toLocaleString('pt-BR')} al`,
      `#${landmark.colorHex.toString(16).padStart(6, '0')}`,
      disposableTextures,
      landmark.category === 'Galáxia Satélite' ? 12.5 : 7.0,
    );
    if (lmLabel) {
      lmLabel.position.set(0, landmark.visualRadius * 0.68 + 2.4, 0);
      lmGroup.add(lmLabel);
    }
  }

  // 2. Nebulosas Coloridas ao longo dos braços da galáxia
  const nebulaSprites: THREE.Sprite[] = [];
  if (nebulaTextures.length > 0) {
    for (let i = 0; i < 20; i++) {
      const tex = nebulaTextures[i % nebulaTextures.length];
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const ang = (i / 20) * Math.PI * 2 + 0.35;
      const dist = 12 + (i % 5) * 11;
      sp.position.set(Math.cos(ang) * dist, ((i % 4) - 1.5) * 4.5, Math.sin(ang) * dist);
      const scale = 18 + (i % 3) * 8;
      sp.scale.set(scale, scale * 0.72, 1);
      root.add(sp);
      nebulaSprites.push(sp);
    }
  }

  // 3. Buraco Negro Supermassivo (Sagitário-Alfa) com Disco de Acreção e Jatos
  const blackHoleGroup = new THREE.Group();
  blackHoleGroup.position.set(-4, 2, -20);
  root.add(blackHoleGroup);

  const bhHorizonHit = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000 }),
  );
  const bhAstroRecord: AutonomousAstroRecord = {
    id: 'astro-sagittarius-alfa',
    name: 'Buraco Negro Sagitário-Alfa',
    kind: 'black-hole',
    universeId: systems[0]?.planets[0]?.universeId ?? 'universe-alfa',
    galaxyIndex: 0,
    seed64: '0000FFF40002FFE8',
    coordinates: { x: -4, y: 2, z: -20 },
    colorHex: 0xfdba74,
    luminositySolar: 4.5,
    discoveredAt: 1,
  };
  bhHorizonHit.userData.astroRecord = bhAstroRecord;
  blackHoleGroup.add(bhHorizonHit);
  clickTargets.push(bhHorizonHit);

  const bhLabel = createSpaceLabelSprite(
    'Buraco Negro Sagitário-Alfa',
    '(-4, 2, -20) · Núcleo Galáctico',
    '#fdba74',
    disposableTextures,
    7.8,
  );
  if (bhLabel) {
    bhLabel.position.set(0, 4.4, 0);
    blackHoleGroup.add(bhLabel);
  }

  const photonRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.14, 12, 48),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  photonRing.rotation.x = Math.PI * 0.42;
  blackHoleGroup.add(photonRing);

  const accretionDisk = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 8.6, 64),
    new THREE.MeshBasicMaterial({
      map: accretionTex ?? undefined,
      color: 0xfdba74,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  accretionDisk.rotation.x = Math.PI * 0.42;
  blackHoleGroup.add(accretionDisk);

  const bhJetMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const jetTop = new THREE.Mesh(new THREE.ConeGeometry(1.1, 14, 18, 1, true), bhJetMat);
  jetTop.position.y = 7.2;
  jetTop.rotation.x = Math.PI;
  blackHoleGroup.add(jetTop);

  const jetBot = new THREE.Mesh(new THREE.ConeGeometry(1.1, 14, 18, 1, true), bhJetMat);
  jetBot.position.y = -7.2;
  blackHoleGroup.add(jetBot);

  // 4. Quasares / Pulsares ativos em pontos estratégicos da galáxia
  const quasars: THREE.Group[] = [];
  const quasarPositions = [
    { id: 'quasar-lyra', name: 'Quasar Lyra-X9', x: 28, y: 7, z: -22, color: 0xc084fc, hexStr: '#c084fc' },
    { id: 'quasar-cygnus', name: 'Pulsar Cygnus-V2', x: -30, y: -5, z: 12, color: 0x22d3ee, hexStr: '#22d3ee' },
    { id: 'quasar-carina', name: 'Quasar Carina-Prime', x: 14, y: 11, z: 34, color: 0xf472b6, hexStr: '#f472b6' },
  ];
  for (let qIdx = 0; qIdx < quasarPositions.length; qIdx++) {
    const qSpec = quasarPositions[qIdx];
    const qGroup = new THREE.Group();
    qGroup.position.set(qSpec.x, qSpec.y, qSpec.z);

    const qCore = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    qCore.userData.astroRecord = {
      id: qSpec.id,
      name: qSpec.name,
      kind: qIdx === 1 ? 'pulsar' : 'quasar',
      universeId: systems[0]?.planets[0]?.universeId ?? 'universe-alfa',
      galaxyIndex: 0,
      seed64: `000000${(qIdx + 1).toString(16)}0009ABCD`,
      coordinates: { x: qSpec.x, y: qSpec.y, z: qSpec.z },
      colorHex: qSpec.color,
      luminositySolar: 42000,
      discoveredAt: 1,
    } satisfies AutonomousAstroRecord;
    qGroup.add(qCore);
    clickTargets.push(qCore);

    const qLabel = createSpaceLabelSprite(
      qSpec.name,
      `(${qSpec.x}, ${qSpec.y}, ${qSpec.z}) · Astro Relativístico`,
      qSpec.hexStr,
      disposableTextures,
      6.8,
    );
    if (qLabel) {
      qLabel.position.set(0, 3.2, 0);
      qGroup.add(qLabel);
    }

    if (starGlowTex) {
      const qGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: starGlowTex,
          color: qSpec.color,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      qGlow.scale.set(9, 9, 1);
      qGroup.add(qGlow);
    }

    const qBeamMat = new THREE.MeshBasicMaterial({
      color: qSpec.color,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamA = new THREE.Mesh(new THREE.ConeGeometry(0.55, 11, 14, 1, true), qBeamMat);
    beamA.position.y = 5.5;
    beamA.rotation.x = Math.PI;
    qGroup.add(beamA);

    const beamB = new THREE.Mesh(new THREE.ConeGeometry(0.55, 11, 14, 1, true), qBeamMat);
    beamB.position.y = -5.5;
    qGroup.add(beamB);

    qGroup.rotation.z = 0.45;
    root.add(qGroup);
    quasars.push(qGroup);
  }

  // 4b. Astros Profundos gerados automaticamente pelo motor 2^64 (Quasares, Buracos Negros/Brancos, Constelações, Cometas, Meteoros, Nebulosas, Pulsares)
  for (let i = 0; i < Math.min(20, autonomousAstros.length); i++) {
    const astro = autonomousAstros[i];
    const aGroup = new THREE.Group();
    aGroup.position.set(astro.coordinates.x, astro.coordinates.y, astro.coordinates.z);
    root.add(aGroup);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 12, 10),
      new THREE.MeshBasicMaterial({
        color: astro.colorHex,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
    );
    hitSphere.userData.astroRecord = astro;
    aGroup.add(hitSphere);
    clickTargets.push(hitSphere);

    const astroLabel = createSpaceLabelSprite(
      astro.name,
      `G${astro.galaxyIndex + 1} · (${astro.coordinates.x}, ${astro.coordinates.y}, ${astro.coordinates.z})`,
      `#${astro.colorHex.toString(16).padStart(6, '0')}`,
      disposableTextures,
      6.0,
    );
    if (astroLabel) {
      astroLabel.position.set(0, 2.5, 0);
      aGroup.add(astroLabel);
    }

    if (astro.kind === 'black-hole') {
      aGroup.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.9, 16, 12),
          new THREE.MeshBasicMaterial({ color: 0x000000 }),
        ),
      );
      const disk = new THREE.Mesh(
        new THREE.RingGeometry(1.05, 2.8, 32),
        new THREE.MeshBasicMaterial({
          color: astro.colorHex,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      disk.rotation.x = Math.PI * 0.4;
      aGroup.add(disk);
      quasars.push(aGroup);
    } else if (astro.kind === 'white-hole') {
      aGroup.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 16, 12),
          new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
        ),
      );
      const outRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 2.9, 32),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      outRing.rotation.x = Math.PI * 0.38;
      aGroup.add(outRing);
      const jetMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const jetUp = new THREE.Mesh(new THREE.ConeGeometry(0.45, 5.2, 12, 1, true), jetMat);
      jetUp.position.y = 2.8;
      aGroup.add(jetUp);
      const jetDown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 5.2, 12, 1, true), jetMat);
      jetDown.position.y = -2.8;
      jetDown.rotation.x = Math.PI;
      aGroup.add(jetDown);
      if (starGlowTex) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: starGlowTex,
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        sp.scale.set(6.5, 6.5, 1);
        aGroup.add(sp);
      }
      quasars.push(aGroup);
    } else if (astro.kind === 'constellation') {
      const nodes =
        astro.constellationStars && astro.constellationStars.length >= 3
          ? astro.constellationStars
          : [
              { x: -1.8, y: 0.5, z: -0.6 },
              { x: -0.4, y: 1.4, z: 0.7 },
              { x: 1.2, y: 0.8, z: 1.1 },
              { x: 1.9, y: -0.6, z: -0.5 },
              { x: 0.1, y: -1.3, z: -1.2 },
            ];
      const linePts = nodes.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
      linePts.push(linePts[0].clone());
      const cLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(linePts),
        new THREE.LineBasicMaterial({
          color: astro.colorHex,
          transparent: true,
          opacity: 0.82,
        }),
      );
      aGroup.add(cLine);
      for (const pt of nodes) {
        const nodeStar = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xfef08a }),
        );
        nodeStar.position.set(pt.x, pt.y, pt.z);
        aGroup.add(nodeStar);
      }
      extraSpinningGroups.push(aGroup);
    } else if (astro.kind === 'comet') {
      aGroup.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0xecfeff }),
        ),
      );
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.65, 5.6, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: astro.colorHex,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      tail.position.set(2.4, 0.9, 0);
      tail.rotation.z = -Math.PI * 0.42;
      aGroup.add(tail);
      if (starGlowTex) {
        const coma = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: starGlowTex,
            color: astro.colorHex,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        coma.scale.set(4.2, 4.2, 1);
        aGroup.add(coma);
      }
      quasars.push(aGroup);
    } else if (astro.kind === 'meteor') {
      const meteorMat = new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xea580c,
        emissiveIntensity: 0.45,
        roughness: 0.85,
      });
      const streakPts: THREE.Vector3[] = [];
      for (let m = 0; m < 5; m++) {
        const ox = (m - 2) * 0.72;
        const oy = ((m % 3) - 1) * 0.55;
        const oz = ((m % 2) - 0.5) * 0.9;
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24 + (m % 2) * 0.08, 0), meteorMat);
        rock.position.set(ox, oy, oz);
        aGroup.add(rock);
        streakPts.push(
          new THREE.Vector3(ox, oy, oz),
          new THREE.Vector3(ox + 1.8, oy + 0.65, oz - 0.5),
        );
      }
      aGroup.add(
        new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(streakPts),
          new THREE.LineBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.72 }),
        ),
      );
      quasars.push(aGroup);
    } else if (astro.kind === 'nebula' && nebulaTextures.length > 0) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: nebulaTextures[i % nebulaTextures.length],
          color: astro.colorHex,
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sp.scale.set(14, 10, 1);
      aGroup.add(sp);
      nebulaSprites.push(sp);
    } else if (astro.kind === 'asteroid-belt') {
      const belt = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.12, 8, 28),
        new THREE.MeshBasicMaterial({
          color: astro.colorHex,
          transparent: true,
          opacity: 0.55,
        }),
      );
      belt.rotation.x = Math.PI * 0.45;
      aGroup.add(belt);
      quasars.push(aGroup);
    } else {
      const pCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      aGroup.add(pCore);
      if (starGlowTex) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: starGlowTex,
            color: astro.colorHex,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        sp.scale.set(5.4, 5.4, 1);
        aGroup.add(sp);
      }
      quasars.push(aGroup);
    }
  }

  // 5. Rotas de dobra espacial (Warp Lanes) entre sistemas vizinhos
  const lanePoints: THREE.Vector3[] = [];
  for (let i = 0; i < systems.length; i++) {
    const a = systems[i].coordinates;
    const b = systems[(i + 1) % systems.length].coordinates;
    lanePoints.push(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z));
    if (i > 0) {
      lanePoints.push(
        new THREE.Vector3(systems[0].coordinates.x, systems[0].coordinates.y, systems[0].coordinates.z),
        new THREE.Vector3(a.x, a.y, a.z),
      );
    }
  }
  const laneGeo = new THREE.BufferGeometry().setFromPoints(lanePoints);
  const laneMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.36 });
  root.add(new THREE.LineSegments(laneGeo, laneMat));

  // 6. Sistemas Estelares com Estrela, Nomes + Coordenadas, Órbitas Keplerianas 3D e Planetas
  const planetOrbiters: Array<{
    pivot?: THREE.Group;
    speed: number;
    visualA: number;
    stellarMassSolar: number;
    mesh: THREE.Mesh;
    moonPivot?: THREE.Group;
    planet: PlanetDefinition;
  }> = [];
  const probeOrbiters: Array<{
    group: THREE.Group;
    visualA: number;
    probe: NasaSpacecraftProbe;
    sys: StarSystemDefinition;
  }> = [];
  const starHalos: THREE.Sprite[] = [];
  const systemPositionMap = new Map<string, THREE.Vector3>();
  let currentSystemBeacon: THREE.Mesh | null = null;
  const initialDaysJ2000 = daysSinceJ2000(Date.now());

  for (const sys of systems) {
    const isCurrentSystem =
      sys.id === activeSystemId || sys.planets.some((p) => p.id === activeWorldId);
    const sysGroup = new THREE.Group();
    sysGroup.position.set(sys.coordinates.x, sys.coordinates.y, sys.coordinates.z);
    systemPositionMap.set(sys.id, sysGroup.position.clone());
    root.add(sysGroup);

    const stellarMassSolar = sys.stellarLuminosityLsun
      ? Math.max(0.08, Math.pow(sys.stellarLuminosityLsun, 0.28))
      : 1.0;

    const starMesh = new THREE.Mesh(
      new THREE.SphereGeometry(isCurrentSystem ? 1.7 : 1.45, 24, 20),
      new THREE.MeshBasicMaterial({ color: sys.starColor }),
    );
    starMesh.userData.starSystem = sys;
    sysGroup.add(starMesh);
    clickTargets.push(starMesh);

    const starLabel = createSpaceLabelSprite(
      isCurrentSystem ? `★ ${sys.name} (EM ÓRBITA)` : `★ ${sys.name}`,
      `(${sys.coordinates.x}, ${sys.coordinates.y}, ${sys.coordinates.z}) · ${sys.spectralClass}`,
      isCurrentSystem ? '#38bdf8' : sys.universeLayer === 'nasa-real' ? '#34d399' : '#fbbf24',
      disposableTextures,
      isCurrentSystem ? 8.2 : 6.6,
    );
    if (starLabel) {
      starLabel.position.set(0, isCurrentSystem ? 3.8 : 2.9, 0);
      sysGroup.add(starLabel);
    }

    if (isCurrentSystem) {
      currentSystemBeacon = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.08, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      currentSystemBeacon.rotation.x = Math.PI / 2;
      sysGroup.add(currentSystemBeacon);
    }

    if (starGlowTex) {
      const corona = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: starGlowTex,
          color: sys.starColor,
          transparent: true,
          opacity: isCurrentSystem ? 0.98 : 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      corona.scale.set(isCurrentSystem ? 8.4 : 6.8, isCurrentSystem ? 8.4 : 6.8, 1);
      sysGroup.add(corona);
      starHalos.push(corona);
    }

    if (sys.universeLayer === 'nasa-real') {
      const nasaMarker = new THREE.Mesh(
        new THREE.RingGeometry(2.15, 2.38, 36),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        }),
      );
      nasaMarker.rotation.x = -Math.PI / 2;
      sysGroup.add(nasaMarker);
    }

    sys.planets.forEach((planet, pIdx) => {
      const visualA = auToVisualRadius(planet.keplerian?.semiMajorAxisAu ?? planet.distanceAu, pIdx);
      const orbTex = createPlanetOrbTexture(
        planet.palette.groundAccent,
        planet.palette.crystalEmissive,
        planet.seed,
      );
      if (orbTex) disposableTextures.push(orbTex);

      const pRadius = planet.isMoon ? 0.42 : 0.76 + (pIdx % 2) * 0.2;
      const pMesh = new THREE.Mesh(
        new THREE.SphereGeometry(pRadius, 24, 18),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: orbTex ?? undefined,
          emissive: planet.palette.crystalEmissive,
          emissiveIntensity: planet.id === activeWorldId ? 0.45 : 0.18,
          roughness: 0.52,
          metalness: 0.16,
        }),
      );
      pMesh.userData.planetDef = planet;
      pMesh.userData.starSystem = sys;
      clickTargets.push(pMesh);

      let pivot: THREE.Group | undefined;
      if (planet.keplerian) {
        const pts = sampleKeplerianOrbitCurve(planet.keplerian, visualA, 72).map(
          (v) => new THREE.Vector3(v.x, v.y, v.z),
        );
        const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const orbitLine = new THREE.LineLoop(
          orbitGeo,
          new THREE.LineBasicMaterial({
            color:
              planet.id === activeWorldId
                ? 0x38bdf8
                : sys.universeLayer === 'nasa-real'
                  ? 0x34d399
                  : 0x64748b,
            transparent: true,
            opacity: planet.id === activeWorldId ? 0.88 : 0.46,
          }),
        );
        sysGroup.add(orbitLine);

        const initPos = evaluateKeplerianState(planet.keplerian, initialDaysJ2000, stellarMassSolar, visualA);
        pMesh.position.set(initPos.x, initPos.y, initPos.z);
        sysGroup.add(pMesh);
      } else {
        const orbitPlane = new THREE.Group();
        const incRad = THREE.MathUtils.degToRad((planet.orbitalInclinationDeg ?? 0) * 1.8);
        orbitPlane.rotation.set(incRad, 0, incRad * 0.45);
        sysGroup.add(orbitPlane);

        const orbitGeo = new THREE.RingGeometry(visualA - 0.045, visualA + 0.045, 64);
        orbitGeo.rotateX(-Math.PI / 2);
        orbitPlane.add(
          new THREE.Mesh(
            orbitGeo,
            new THREE.MeshBasicMaterial({
              color: planet.id === activeWorldId ? 0x38bdf8 : sys.universeLayer === 'nasa-real' ? 0x34d399 : 0x64748b,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: planet.id === activeWorldId ? 0.85 : 0.45,
            }),
          ),
        );

        pivot = new THREE.Group();
        pivot.rotation.y = (planet.seed % 628) / 100;
        orbitPlane.add(pivot);
        pMesh.position.set(visualA, 0, 0);
        pivot.add(pMesh);
      }

      if (isCurrentSystem || sys.universeLayer === 'nasa-real' || planet.id === activeWorldId) {
        const pLabel = createSpaceLabelSprite(
          planet.id === activeWorldId ? `${planet.name} ★ NAVE` : planet.name,
          `${planet.naifId ?? planet.glyphAddress} · ${(planet.distanceAu ?? 1).toFixed(2)} UA`,
          planet.id === activeWorldId ? '#38bdf8' : '#a5f3fc',
          disposableTextures,
          4.8,
        );
        if (pLabel) {
          pLabel.position.set(0, pRadius + 1.15, 0);
          pMesh.add(pLabel);
        }
      }

      // Anéis planetários em mundos selecionados ou Saturno/Urano
      if (
        !planet.isMoon &&
        (planet.id === 'nasa-saturn' || planet.id === 'nasa-uranus' || planet.seed % 3 === 0 || planet.biome === 'crystal-archipelago')
      ) {
        const pRing = new THREE.Mesh(
          new THREE.RingGeometry(pRadius * 1.35, pRadius * 2.05, 36),
          new THREE.MeshBasicMaterial({
            color: planet.palette.sunColor,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
          }),
        );
        pRing.rotation.set(Math.PI * 0.42, 0.2, 0.15);
        pMesh.add(pRing);
      }

      // Lua orbitando ao redor de planetas principais
      let moonPivot: THREE.Group | undefined;
      if (!planet.isMoon) {
        moonPivot = new THREE.Group();
        pMesh.add(moonPivot);
        const moonMesh = new THREE.Mesh(
          new THREE.SphereGeometry(pRadius * 0.28, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 }),
        );
        moonMesh.position.set(pRadius * 1.9, 0.15, 0);
        moonPivot.add(moonMesh);
      }

      planetOrbiters.push({
        pivot,
        speed: planet.orbitSpeed * 1.35,
        visualA,
        stellarMassSolar,
        mesh: pMesh,
        moonPivot,
        planet,
      });
    });

    // Sondas espaciais ativas da NASA (Eyes on the Solar System)
    if (sys.id === 'sys-nasa-solar') {
      NASA_EYES_SPACECRAFT_PROBES.forEach((probe, prIdx) => {
        const visualA = auToVisualRadius(probe.keplerian.semiMajorAxisAu, prIdx * 0.35);
        const pts = sampleKeplerianOrbitCurve(probe.keplerian, visualA, 56).map(
          (v) => new THREE.Vector3(v.x, v.y, v.z),
        );
        const pOrbitLine = new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: probe.colorHex,
            transparent: true,
            opacity: 0.34,
          }),
        );
        sysGroup.add(pOrbitLine);

        const probeGroup = buildProbeMesh(probe);
        const initSt = evaluateKeplerianState(probe.keplerian, initialDaysJ2000, 1.0, visualA);
        probeGroup.position.set(initSt.x, initSt.y, initSt.z);
        sysGroup.add(probeGroup);

        const hitSphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 10, 8),
          new THREE.MeshBasicMaterial({ color: probe.colorHex, transparent: true, opacity: 0.08, depthWrite: false }),
        );
        hitSphere.userData.nasaProbe = probe;
        hitSphere.userData.starSystem = sys;
        probeGroup.add(hitSphere);
        clickTargets.push(hitSphere);

        const prLabel = createSpaceLabelSprite(
          probe.name,
          `NAIF ${probe.naifId} · ${probe.dsnStation}`,
          `#${probe.colorHex.toString(16).padStart(6, '0')}`,
          disposableTextures,
          4.4,
        );
        if (prLabel) {
          prLabel.position.set(0, 1.15, 0);
          probeGroup.add(prLabel);
        }

        probeOrbiters.push({ group: probeGroup, visualA, probe, sys });
      });
    }
  }

  // Marcador giratório da Nave Alfa em órbita do planeta atual
  const activeRing = new THREE.Group();
  const activeRingMesh = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.06, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  activeRingMesh.rotation.x = Math.PI / 2;
  activeRing.add(activeRingMesh);
  const shipMarkerCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.65, 6),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  shipMarkerCone.position.set(1.45, 0.2, 0);
  shipMarkerCone.rotation.x = Math.PI / 2;
  activeRing.add(shipMarkerCone);
  root.add(activeRing);

  // Retícula 3D de Rastreamento Espacial (travada sobre qualquer estrela, planeta, astro ou nave rastreada)
  const trackingBracket = new THREE.Group();
  trackingBracket.visible = false;
  const bracketOuterMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.92,
  });
  const bracketOuter = new THREE.Mesh(
    new THREE.TorusGeometry(1.85, 0.045, 8, 40),
    bracketOuterMat,
  );
  bracketOuter.rotation.x = Math.PI / 2;
  trackingBracket.add(bracketOuter);

  const bracketInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.82,
  });
  const bracketInner = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.035, 8, 28, Math.PI * 1.4),
    bracketInnerMat,
  );
  trackingBracket.add(bracketInner);
  root.add(trackingBracket);

  const astroRecordsForTracking = new Map<string, AutonomousAstroRecord>();
  astroRecordsForTracking.set(bhAstroRecord.id, bhAstroRecord);
  for (const qObj of clickTargets) {
    const aRec = qObj.userData.astroRecord as AutonomousAstroRecord | undefined;
    if (aRec) astroRecordsForTracking.set(aRec.id, aRec);
  }

  let currentTrackedTarget: SpaceTrackableTarget | null = null;
  const tempVec = new THREE.Vector3();
  const planetOrbiterMap = new Map<string, (typeof planetOrbiters)[number]>();
  for (const orb of planetOrbiters) {
    planetOrbiterMap.set(orb.planet.id, orb);
  }
  const probeOrbiterMap = new Map<string, (typeof probeOrbiters)[number]>();
  for (const pr of probeOrbiters) {
    probeOrbiterMap.set(pr.probe.id, pr);
  }
  const systemById = new Map<string, StarSystemDefinition>();
  for (const s of systems) {
    systemById.set(s.id, s);
  }

  const resolveTrackablePosition = (target: SpaceTrackableTarget, out: THREE.Vector3): boolean => {
    if (target.kind === 'planet') {
      const orb = planetOrbiterMap.get(target.id) ?? planetOrbiterMap.get(target.planet.id);
      if (orb) {
        orb.mesh.getWorldPosition(out);
        return true;
      }
      const sysPos = systemPositionMap.get(target.system.id);
      if (sysPos) {
        out.copy(sysPos);
        return true;
      }
      return false;
    }
    if (target.kind === 'probe') {
      const pr = probeOrbiterMap.get(target.id) ?? probeOrbiterMap.get(target.probe.id);
      if (pr) {
        pr.group.getWorldPosition(out);
        return true;
      }
      const sysPos = systemPositionMap.get(target.probe.targetSystemId);
      if (sysPos) {
        out.copy(sysPos);
        return true;
      }
      return false;
    }
    if (target.kind === 'star-system') {
      const sysPos = systemPositionMap.get(target.id) ?? systemPositionMap.get(target.system.id);
      if (!sysPos) return false;
      out.copy(sysPos);
      return true;
    }
    if (target.kind === 'astro') {
      const rec = astroRecordsForTracking.get(target.id) ?? target.astro;
      out.set(rec.coordinates.x, rec.coordinates.y, rec.coordinates.z);
      return true;
    }
    if (target.kind === 'deep-star') {
      const obj = deepObjectMap.get(target.id) ?? target.deepObject;
      out.set(obj.coordinates.x, obj.coordinates.y, obj.coordinates.z);
      return true;
    }
    if (target.kind === 'ship') {
      out.copy(activeRing.position);
      return true;
    }
    return false;
  };

  return {
    root,
    clickTargets,
    getDeepObjects: () => deepObjects,
    getSystemFocusPosition(systemId: string, out: THREE.Vector3): boolean {
      const pos = systemPositionMap.get(systemId);
      if (!pos) return false;
      out.copy(pos);
      return true;
    },
    getTrackableWorldPosition: resolveTrackablePosition,
    setTrackedTarget(target: SpaceTrackableTarget | null) {
      currentTrackedTarget = target;
      if (!target) {
        trackingBracket.visible = false;
      }
    },
    findNearestObjectAlongRay(
      ray: THREE.Ray,
      maxAngularRad = 0.095,
    ): { target: SpaceTrackableTarget; worldPos: THREE.Vector3; radius: number } | null {
      const candidates: Array<
        SpatialSeekCandidate<{ target: SpaceTrackableTarget; worldPos: THREE.Vector3; radius: number }>
      > = [];

      // 1. Planetas e Luas em órbita (posições Keplerianas dinâmicas)
      for (const orb of planetOrbiters) {
        const sys = systemById.get(orb.planet.systemId);
        if (!sys) continue;
        orb.mesh.getWorldPosition(tempVec);
        const wPos = tempVec.clone();
        candidates.push({
          x: wPos.x,
          y: wPos.y,
          z: wPos.z,
          radius: orb.planet.isMoon ? 1.1 : 1.5,
          payload: {
            target: { kind: 'planet', id: orb.planet.id, planet: orb.planet, system: sys },
            worldPos: wPos,
            radius: orb.planet.isMoon ? 1.1 : 1.5,
          },
        });
      }

      // 1b. Sondas espaciais ativas da NASA (Eyes on the Solar System)
      for (const pr of probeOrbiters) {
        pr.group.getWorldPosition(tempVec);
        const wPos = tempVec.clone();
        candidates.push({
          x: wPos.x,
          y: wPos.y,
          z: wPos.z,
          radius: 1.15,
          payload: {
            target: { kind: 'probe', id: pr.probe.id, probe: pr.probe, system: pr.sys },
            worldPos: wPos,
            radius: 1.15,
          },
        });
      }

      // 2. Estrelas / Sistemas Estelares
      for (const sys of systems) {
        const pos = systemPositionMap.get(sys.id);
        if (!pos) continue;
        candidates.push({
          x: pos.x,
          y: pos.y,
          z: pos.z,
          radius: 2.2,
          payload: {
            target: { kind: 'star-system', id: sys.id, system: sys },
            worldPos: pos.clone(),
            radius: 2.2,
          },
        });
      }

      // 3. Astros Relativísticos e Fenômenos 2^64 (Buraco Negro, Buraco Branco, Quasar, Constelação, Cometa, Meteoro, Pulsar, Nebulosa)
      for (const astro of astroRecordsForTracking.values()) {
        const pos = new THREE.Vector3(
          astro.coordinates.x,
          astro.coordinates.y,
          astro.coordinates.z,
        );
        const astroRadius =
          astro.kind === 'black-hole'
            ? 3.2
            : astro.kind === 'white-hole'
              ? 2.8
              : astro.kind === 'constellation'
                ? 2.6
                : 2.2;
        candidates.push({
          x: pos.x,
          y: pos.y,
          z: pos.z,
          radius: astroRadius,
          payload: {
            target: { kind: 'astro', id: astro.id, astro },
            worldPos: pos,
            radius: astroRadius,
          },
        });
      }

      // 4. Catálogo Profundo (estrelas distantes, JWST, superaglomerado Laniakea e galáxias satélites)
      for (const deepObj of deepObjects) {
        const pos = new THREE.Vector3(
          deepObj.coordinates.x,
          deepObj.coordinates.y,
          deepObj.coordinates.z,
        );
        candidates.push({
          x: pos.x,
          y: pos.y,
          z: pos.z,
          radius: deepObj.visualRadius,
          payload: {
            target: { kind: 'deep-star', id: deepObj.id, deepObject: deepObj },
            worldPos: pos,
            radius: deepObj.visualRadius,
          },
        });
      }

      const match = findClosestSpatialCandidateAlongRay(
        ray.origin,
        ray.direction,
        candidates,
        maxAngularRad,
      );
      return match ? match.payload : null;
    },
    update(elapsed: number, currentWorldId: string, simDaysJ2000?: number) {
      const days = simDaysJ2000 ?? daysSinceJ2000(Date.now());
      spiralGroup.rotation.y = elapsed * 0.015;
      accretionDisk.rotation.z = -elapsed * 1.25;
      photonRing.rotation.z = elapsed * 0.8;
      if (currentSystemBeacon) {
        currentSystemBeacon.rotation.z = elapsed * 0.9;
      }

      extraSpinningGroups.forEach((g, idx) => {
        g.rotation.y = elapsed * (0.03 + idx * 0.01);
      });

      quasars.forEach((q, idx) => {
        q.rotation.y = elapsed * (1.8 + idx * 0.35);
      });

      nebulaSprites.forEach((sp, idx) => {
        sp.material.rotation = elapsed * 0.04 * (idx % 2 === 0 ? 1 : -1);
      });

      for (const orb of planetOrbiters) {
        if (orb.planet.keplerian) {
          const st = evaluateKeplerianState(
            orb.planet.keplerian,
            days,
            orb.stellarMassSolar,
            orb.visualA,
          );
          orb.mesh.position.set(st.x, st.y, st.z);
        } else if (orb.pivot) {
          orb.pivot.rotation.y = ((orb.planet.seed % 628) / 100) + elapsed * orb.speed;
        }
        orb.mesh.rotation.y = elapsed * 0.55;
        if (orb.moonPivot) {
          orb.moonPivot.rotation.y = elapsed * 1.65;
        }
        if (orb.planet.id === currentWorldId) {
          orb.mesh.getWorldPosition(tempVec);
          activeRing.position.copy(tempVec);
          activeRing.rotation.y = elapsed * 1.6;
        }
      }

      for (const pr of probeOrbiters) {
        const st = evaluateKeplerianState(pr.probe.keplerian, days, 1.0, pr.visualA);
        pr.group.position.set(st.x, st.y, st.z);
        pr.group.rotation.y = elapsed * 0.8;
      }

      starHalos.forEach((h, idx) => {
        const s = 6.8 + Math.sin(elapsed * 2.2 + idx) * 0.55;
        h.scale.set(s, s, 1);
      });

      if (currentTrackedTarget && resolveTrackablePosition(currentTrackedTarget, tempVec)) {
        trackingBracket.visible = true;
        trackingBracket.position.copy(tempVec);
        const s =
          currentTrackedTarget.kind === 'deep-star'
            ? Math.max(1.1, currentTrackedTarget.deepObject.visualRadius * 0.75)
            : currentTrackedTarget.kind === 'planet' || currentTrackedTarget.kind === 'probe'
              ? 0.9
              : 1.4;
        trackingBracket.scale.setScalar(s * (1 + Math.sin(elapsed * 3.4) * 0.06));
        bracketOuter.rotation.z = elapsed * 1.1;
        bracketInner.rotation.y = -elapsed * 1.65;
        bracketInner.rotation.z = elapsed * 0.9;
      } else {
        trackingBracket.visible = false;
      }
    },
    dispose() {
      disposableTextures.forEach((t) => t.dispose());
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh | THREE.Points | THREE.Line | THREE.LineSegments | THREE.LineLoop | THREE.Sprite;
        if ('geometry' in mesh && mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
    },
  };
}
