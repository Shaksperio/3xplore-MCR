import * as THREE from 'three';
import { createSciFiPanelTexture } from './proceduralTextures';

/**
 * Nave Inicial e Exploradora de Tomas Vagabundo ("Vagabundo Alfa-01").
 * Modelo composto PBR usado tanto pousado na superfície do planeta (primeiro abrigo)
 * quanto pilotável em Voo Espacial Orbital pelo sistema estelar.
 */
export class SpaceshipRig {
  public readonly root = new THREE.Group();
  private readonly hullGroup = new THREE.Group();
  private readonly strutsGroup = new THREE.Group();
  private readonly leftFlame: THREE.Mesh;
  private readonly rightFlame: THREE.Mesh;
  private readonly idleCoreL: THREE.Mesh;
  private readonly idleCoreR: THREE.Mesh;
  private readonly beaconOrb: THREE.Mesh;
  private readonly beaconRing: THREE.Mesh;
  private readonly strobeL: THREE.Mesh;
  private readonly strobeR: THREE.Mesh;

  constructor(tierLevel = 1) {
    this.root.name = 'TomasSpaceshipRig';
    this.root.userData.isSpaceship = true;

    const panelTex = createSciFiPanelTexture(tierLevel >= 2 ? 0xe2e8f0 : 0xcbd5e1, 0x38bdf8);

    const hullMat = new THREE.MeshStandardMaterial({
      color: tierLevel >= 2 ? 0xe2e8f0 : 0xcbd5e1,
      map: panelTex ?? undefined,
      roughness: 0.32,
      metalness: 0.74,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.4,
      metalness: 0.55,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.28,
      metalness: 0.86,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.95,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
    });

    this.root.add(this.hullGroup);

    // Fuselagem central
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 3.6, 14), hullMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 1.15;
    body.castShadow = true;
    body.receiveShadow = true;
    this.hullGroup.add(body);

    // Bico aerodinâmico
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.55, 14), wingMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.15, 2.55);
    nose.castShadow = true;
    this.hullGroup.add(nose);

    // Cabine da Cowila & Tomas
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 14), canopyMat);
    canopy.scale.set(0.9, 0.68, 1.65);
    canopy.position.set(0, 1.68, 0.8);
    this.hullGroup.add(canopy);

    // Asas laterais estilizadas (No Man's Sky fighter-explorer)
    const wingGeo = new THREE.BoxGeometry(2.5, 0.12, 1.45);
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-1.75, 1.05, -0.35);
    leftWing.rotation.z = -0.14;
    leftWing.rotation.y = -0.22;
    leftWing.castShadow = true;
    this.hullGroup.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(1.75, 1.05, -0.35);
    rightWing.rotation.z = 0.14;
    rightWing.rotation.y = 0.22;
    rightWing.castShadow = true;
    this.hullGroup.add(rightWing);

    // Luzes de navegação nas pontas das asas
    const strobeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.strobeL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), strobeMat);
    this.strobeL.position.set(-2.95, 0.9, -0.62);
    this.hullGroup.add(this.strobeL);

    this.strobeR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), strobeMat);
    this.strobeR.position.set(2.95, 0.9, -0.62);
    this.hullGroup.add(this.strobeR);

    // Estabilizador dorsal
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 1.1), darkMetalMat);
    fin.position.set(0, 2.05, -1.1);
    fin.rotation.x = -0.28;
    fin.castShadow = true;
    this.hullGroup.add(fin);

    // Motores gêmeos traseiros + núcleos luminosos em espera
    const engineGeo = new THREE.CylinderGeometry(0.32, 0.4, 0.95, 12);
    engineGeo.rotateX(Math.PI / 2);
    const leftEngine = new THREE.Mesh(engineGeo, darkMetalMat);
    leftEngine.position.set(-0.62, 1.08, -1.95);
    this.hullGroup.add(leftEngine);

    const rightEngine = new THREE.Mesh(engineGeo, darkMetalMat);
    rightEngine.position.set(0.62, 1.08, -1.95);
    this.hullGroup.add(rightEngine);

    const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    const coreGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12);
    coreGeo.rotateX(Math.PI / 2);
    this.idleCoreL = new THREE.Mesh(coreGeo, glowMat);
    this.idleCoreL.position.set(-0.62, 1.08, -2.42);
    this.hullGroup.add(this.idleCoreL);

    this.idleCoreR = new THREE.Mesh(coreGeo, glowMat);
    this.idleCoreR.position.set(0.62, 1.08, -2.42);
    this.hullGroup.add(this.idleCoreR);

    // Chamas dos propulsores
    const flameGeo = new THREE.ConeGeometry(0.28, 1.5, 10);
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    });
    this.leftFlame = new THREE.Mesh(flameGeo, flameMat);
    this.leftFlame.position.set(-0.62, 1.08, -3.05);
    this.leftFlame.visible = false;
    this.hullGroup.add(this.leftFlame);

    this.rightFlame = new THREE.Mesh(flameGeo, flameMat);
    this.rightFlame.position.set(0.62, 1.08, -3.05);
    this.rightFlame.visible = false;
    this.hullGroup.add(this.rightFlame);

    // Baliza da Cowila + anel giratório acima da cabine
    this.beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), coreMat);
    this.beaconOrb.position.set(0, 2.55, 0.3);
    this.hullGroup.add(this.beaconOrb);

    this.beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.025, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    this.beaconRing.position.set(0, 2.55, 0.3);
    this.hullGroup.add(this.beaconRing);

    // Trem de pouso (4 sapatas articuladas)
    this.hullGroup.add(this.strutsGroup);
    const strutGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.95, 6);
    const padGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.1, 8);
    for (const [sx, sz] of [
      [-1.1, 1.15],
      [1.1, 1.15],
      [-1.15, -1.2],
      [1.15, -1.2],
    ]) {
      const strut = new THREE.Mesh(strutGeo, darkMetalMat);
      strut.position.set(sx, 0.5, sz);
      this.strutsGroup.add(strut);
      const pad = new THREE.Mesh(padGeo, darkMetalMat);
      pad.position.set(sx, 0.05, sz);
      this.strutsGroup.add(pad);
    }
  }

  setLandingGearVisible(visible: boolean): void {
    this.strutsGroup.visible = visible;
  }

  setThrusters(active: boolean, throttle: number, elapsed: number): void {
    this.leftFlame.visible = active;
    this.rightFlame.visible = active;
    if (active) {
      const len = 0.7 + throttle * 1.15 + Math.sin(elapsed * 38) * 0.18;
      this.leftFlame.scale.set(1, 1, len);
      this.rightFlame.scale.set(1, 1, len);
    }
    const pulse = 0.82 + Math.sin(elapsed * 4.5) * 0.22;
    this.idleCoreL.scale.setScalar(pulse);
    this.idleCoreR.scale.setScalar(pulse);
    this.beaconOrb.rotation.y = elapsed * 2.2;
    this.beaconOrb.position.y = 2.55 + Math.sin(elapsed * 2.6) * 0.06;
    this.beaconRing.rotation.x = elapsed * 1.4;
    this.beaconRing.rotation.y = -elapsed * 1.9;
    const strobeOn = Math.sin(elapsed * 5.5) > 0.2 ? 1.15 : 0.45;
    this.strobeL.scale.setScalar(strobeOn);
    this.strobeR.scale.setScalar(strobeOn);
  }
}
