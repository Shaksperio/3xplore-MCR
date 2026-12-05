import * as THREE from 'three';
import type { SpacecraftClassId } from '../space/spacecraftSystem';
import { createSciFiPanelTexture } from './proceduralTextures';

export interface SpaceshipPhysicalEffects {
  thermalGlow: number; // 0..1
  reentryIntensity: number; // 0..1
  frostIntensity: number; // 0..1
  fireIntensity: number; // 0..1
  shieldImpactFlash: number; // 0..1
  explosionFlash: number; // 0..1
  destroyed: boolean;
  elapsed: number;
}

/**
 * Nave Espacial Composta PBR com 3 arquétipos físicos (Exploração, Pesada, Científica)
 * e efeitos visuais acoplados diretamente à simulação física (reentrada, calor, congelamento,
 * incêndio, impacto em escudos, fragmentação e explosão).
 */
export class SpaceshipRig {
  public readonly root = new THREE.Group();
  private readonly hullGroup = new THREE.Group();
  private readonly strutsGroup = new THREE.Group();
  private readonly heavyKitGroup = new THREE.Group();
  private readonly scientificKitGroup = new THREE.Group();
  private readonly fragmentsGroup = new THREE.Group();
  private readonly fragmentChunks: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3; rot: THREE.Vector3 }> = [];

  private readonly hullMat: THREE.MeshStandardMaterial;
  private readonly wingMat: THREE.MeshStandardMaterial;
  private readonly leftFlame: THREE.Mesh;
  private readonly rightFlame: THREE.Mesh;
  private readonly idleCoreL: THREE.Mesh;
  private readonly idleCoreR: THREE.Mesh;
  private readonly beaconOrb: THREE.Mesh;
  private readonly beaconRing: THREE.Mesh;
  private readonly strobeL: THREE.Mesh;
  private readonly strobeR: THREE.Mesh;

  private readonly reentryCone: THREE.Mesh;
  private readonly reentryMat: THREE.MeshBasicMaterial;
  private readonly shieldBubble: THREE.Mesh;
  private readonly shieldMat: THREE.MeshBasicMaterial;
  private readonly firePlumes: THREE.Mesh[] = [];
  private readonly fireMat: THREE.MeshBasicMaterial;
  private readonly explosionSphere: THREE.Mesh;
  private readonly explosionMat: THREE.MeshBasicMaterial;

  private currentClass: SpacecraftClassId;

  constructor(tierLevel = 1, shipClass: SpacecraftClassId = 'explorer') {
    this.root.name = 'TomasSpaceshipRig';
    this.root.userData.isSpaceship = true;
    this.currentClass = shipClass;

    const panelTex = createSciFiPanelTexture(tierLevel >= 2 ? 0xe2e8f0 : 0xcbd5e1, 0x38bdf8);

    this.hullMat = new THREE.MeshStandardMaterial({
      color: tierLevel >= 2 ? 0xe2e8f0 : 0xcbd5e1,
      map: panelTex ?? undefined,
      roughness: 0.32,
      metalness: 0.74,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    this.wingMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.4,
      metalness: 0.55,
      emissive: 0x000000,
      emissiveIntensity: 0,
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
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 3.6, 14), this.hullMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 1.15;
    body.castShadow = true;
    body.receiveShadow = true;
    this.hullGroup.add(body);

    // Bico aerodinâmico
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.55, 14), this.wingMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.15, 2.55);
    nose.castShadow = true;
    this.hullGroup.add(nose);

    // Cabine
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 14), canopyMat);
    canopy.scale.set(0.9, 0.68, 1.65);
    canopy.position.set(0, 1.68, 0.8);
    this.hullGroup.add(canopy);

    // Asas laterais
    const wingGeo = new THREE.BoxGeometry(2.5, 0.12, 1.45);
    const leftWing = new THREE.Mesh(wingGeo, this.wingMat);
    leftWing.position.set(-1.75, 1.05, -0.35);
    leftWing.rotation.z = -0.14;
    leftWing.rotation.y = -0.22;
    leftWing.castShadow = true;
    this.hullGroup.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, this.wingMat);
    rightWing.position.set(1.75, 1.05, -0.35);
    rightWing.rotation.z = 0.14;
    rightWing.rotation.y = 0.22;
    rightWing.castShadow = true;
    this.hullGroup.add(rightWing);

    // Kit Pesada: Módulos de blindagem lateral e escudos frontais reforçados
    const armorPodGeo = new THREE.BoxGeometry(0.58, 0.72, 2.65);
    const podL = new THREE.Mesh(armorPodGeo, darkMetalMat);
    podL.position.set(-1.25, 1.12, -0.15);
    const podR = new THREE.Mesh(armorPodGeo, darkMetalMat);
    podR.position.set(1.25, 1.12, -0.15);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.55), this.wingMat);
    bumper.position.set(0, 1.05, 2.05);
    this.heavyKitGroup.add(podL, podR, bumper);
    this.hullGroup.add(this.heavyKitGroup);

    // Kit Científica: Radiadores laterais estendidos + Antena parabólica de sensores
    const radPanelGeo = new THREE.BoxGeometry(1.35, 0.05, 1.9);
    const radMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.35,
      metalness: 0.72,
      roughness: 0.24,
    });
    const radL = new THREE.Mesh(radPanelGeo, radMat);
    radL.position.set(-2.35, 1.45, -0.95);
    const radR = new THREE.Mesh(radPanelGeo, radMat);
    radR.position.set(2.35, 1.45, -0.95);
    const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.75, 8), darkMetalMat);
    dishMast.position.set(0, 2.05, -0.25);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.14, 0.22, 16), this.hullMat);
    dish.position.set(0, 2.42, -0.1);
    dish.rotation.x = Math.PI * 0.32;
    this.scientificKitGroup.add(radL, radR, dishMast, dish);
    this.hullGroup.add(this.scientificKitGroup);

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

    // Motores gêmeos traseiros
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

    // Baliza da Cowila + anel giratório
    this.beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), coreMat);
    this.beaconOrb.position.set(0, 2.55, 0.3);
    this.hullGroup.add(this.beaconOrb);

    this.beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.025, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    this.beaconRing.position.set(0, 2.55, 0.3);
    this.hullGroup.add(this.beaconRing);

    // Trem de pouso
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

    // Efeitos Físicos Acoplados à Simulação: Cone de Plasma de Reentrada
    this.reentryMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.reentryCone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 5.2, 18, 1, true), this.reentryMat);
    this.reentryCone.rotation.x = Math.PI / 2;
    this.reentryCone.position.set(0, 1.15, 1.35);
    this.reentryCone.visible = false;
    this.root.add(this.reentryCone);

    // Bolha de impacto nos escudos
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldBubble = new THREE.Mesh(new THREE.IcosahedronGeometry(3.2, 1), this.shieldMat);
    this.shieldBubble.position.set(0, 1.15, 0.2);
    this.shieldBubble.visible = false;
    this.root.add(this.shieldBubble);

    // Chamas de incêndio em componentes danificados
    this.fireMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fireOffsets: Array<[number, number, number]> = [
      [-0.6, 1.5, -1.5],
      [0.6, 1.45, -1.3],
      [0, 1.75, 0.2],
    ];
    for (const [fx, fy, fz] of fireOffsets) {
      const fireMesh = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.1, 8), this.fireMat);
      fireMesh.position.set(fx, fy, fz);
      fireMesh.visible = false;
      this.hullGroup.add(fireMesh);
      this.firePlumes.push(fireMesh);
    }

    // Fragmentos estruturais & bola de explosão (exibidos quando destroyed === true)
    this.explosionMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.explosionSphere = new THREE.Mesh(new THREE.SphereGeometry(2.8, 18, 14), this.explosionMat);
    this.explosionSphere.position.set(0, 1.15, 0);
    this.explosionSphere.visible = false;
    this.root.add(this.explosionSphere);

    this.fragmentsGroup.visible = false;
    this.root.add(this.fragmentsGroup);
    const fragGeo = new THREE.DodecahedronGeometry(0.45, 0);
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(fragGeo, i % 2 === 0 ? darkMetalMat : this.wingMat);
      const angle = (i / 8) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(angle), ((i % 3) - 1) * 0.45, Math.sin(angle)).normalize();
      const rot = new THREE.Vector3(1.2 + i * 0.3, 0.8 + i * 0.4, 1.5);
      this.fragmentsGroup.add(mesh);
      this.fragmentChunks.push({ mesh, dir, rot });
    }

    this.setShipClass(shipClass);
  }

  setShipClass(shipClass: SpacecraftClassId): void {
    this.currentClass = shipClass;
    this.heavyKitGroup.visible = shipClass === 'heavy';
    this.scientificKitGroup.visible = shipClass === 'scientific';

    if (shipClass === 'heavy') {
      this.wingMat.color.setHex(0xd97706);
      this.hullGroup.scale.set(1.18, 1.12, 1.08);
    } else if (shipClass === 'scientific') {
      this.wingMat.color.setHex(0x06b6d4);
      this.hullGroup.scale.set(1.04, 1.0, 1.08);
    } else {
      this.wingMat.color.setHex(0x0284c7);
      this.hullGroup.scale.set(1, 1, 1);
    }
  }

  getShipClass(): SpacecraftClassId {
    return this.currentClass;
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

  setPhysicalEffects(fx: SpaceshipPhysicalEffects): void {
    // Reentrada atmosférica
    if (fx.reentryIntensity > 0.03 && !fx.destroyed) {
      this.reentryCone.visible = true;
      this.reentryMat.opacity = Math.min(0.75, fx.reentryIntensity * 0.78);
      const pulse = 1 + Math.sin(fx.elapsed * 28) * 0.06;
      this.reentryCone.scale.set(pulse, 1, pulse);
    } else {
      this.reentryCone.visible = false;
    }

    // Brilho térmico por calor estelar/reentrada OU cristais de congelamento
    if (fx.thermalGlow > 0.04) {
      this.hullMat.emissive.setHex(fx.thermalGlow > 0.65 ? 0xef4444 : 0xf97316);
      this.hullMat.emissiveIntensity = fx.thermalGlow * 1.45;
      this.wingMat.emissive.setHex(0xea580c);
      this.wingMat.emissiveIntensity = fx.thermalGlow * 1.1;
    } else if (fx.frostIntensity > 0.04) {
      this.hullMat.emissive.setHex(0x7dd3fc);
      this.hullMat.emissiveIntensity = fx.frostIntensity * 0.65;
      this.wingMat.emissive.setHex(0xbae6fd);
      this.wingMat.emissiveIntensity = fx.frostIntensity * 0.55;
    } else {
      this.hullMat.emissiveIntensity = 0;
      this.wingMat.emissiveIntensity = 0;
    }

    // Impacto nos escudos
    if (fx.shieldImpactFlash > 0.02 && !fx.destroyed) {
      this.shieldBubble.visible = true;
      this.shieldMat.opacity = fx.shieldImpactFlash * 0.62;
      this.shieldBubble.rotation.y = fx.elapsed * 3.1;
    } else {
      this.shieldBubble.visible = false;
    }

    // Incêndio em componentes
    for (let i = 0; i < this.firePlumes.length; i++) {
      const p = this.firePlumes[i];
      if (fx.fireIntensity > 0.05 && !fx.destroyed) {
        p.visible = true;
        const flicker = 0.6 + fx.fireIntensity * 0.9 + Math.sin(fx.elapsed * 32 + i * 2.1) * 0.25;
        p.scale.set(0.8 + fx.fireIntensity * 0.5, flicker, 0.8 + fx.fireIntensity * 0.5);
      } else {
        p.visible = false;
      }
    }

    // Destruição, fragmentação e explosão
    if (fx.destroyed) {
      this.hullGroup.visible = false;
      this.fragmentsGroup.visible = true;
      const spread = 2.2 + (1 - fx.explosionFlash) * 4.2;
      for (const chunk of this.fragmentChunks) {
        chunk.mesh.position.copy(chunk.dir).multiplyScalar(spread);
        chunk.mesh.position.y += 1.15;
        chunk.mesh.rotation.set(
          fx.elapsed * chunk.rot.x,
          fx.elapsed * chunk.rot.y,
          fx.elapsed * chunk.rot.z,
        );
      }
      if (fx.explosionFlash > 0.02) {
        this.explosionSphere.visible = true;
        const sc = 0.6 + (1 - fx.explosionFlash) * 2.4;
        this.explosionSphere.scale.setScalar(sc);
        this.explosionMat.opacity = fx.explosionFlash * 0.85;
      } else {
        this.explosionSphere.visible = false;
      }
    } else {
      this.hullGroup.visible = true;
      this.fragmentsGroup.visible = false;
      this.explosionSphere.visible = false;
    }
  }
}
