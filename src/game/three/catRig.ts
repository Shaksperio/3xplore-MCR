import * as THREE from 'three';
import type { OrganicFormId } from '../opening/openingFlow';

interface LimbRig {
  hip: THREE.Group;
  paw: THREE.Mesh;
}

const FORM_THEMES: Record<
  OrganicFormId,
  {
    primary: number;
    secondary: number;
    armor: number;
    accent: number;
    eye: number;
    wingVisible: boolean;
    armorVisible: boolean;
    tailScale: number;
  }
> = {
  android: {
    primary: 0x94a3b8,
    secondary: 0xe2e8f0,
    armor: 0x0f172a,
    accent: 0x22d3ee,
    eye: 0x38bdf8,
    wingVisible: false,
    armorVisible: true,
    tailScale: 0.55,
  },
  feline: {
    primary: 0x3b4252,
    secondary: 0xd8dee9,
    armor: 0x1e293b,
    accent: 0x06b6d4,
    eye: 0xf59e0b,
    wingVisible: false,
    armorVisible: false,
    tailScale: 1.0,
  },
  aquatic: {
    primary: 0x0e7490,
    secondary: 0x67e8f9,
    armor: 0x164e63,
    accent: 0x2dd4bf,
    eye: 0xa5f3fc,
    wingVisible: true,
    armorVisible: false,
    tailScale: 1.15,
  },
  glider: {
    primary: 0x4338ca,
    secondary: 0xc4b5fd,
    armor: 0x1e1b4b,
    accent: 0xe879f9,
    eye: 0xf0abfc,
    wingVisible: true,
    armorVisible: false,
    tailScale: 0.95,
  },
  armored: {
    primary: 0x44403c,
    secondary: 0xa8a29e,
    armor: 0x292524,
    accent: 0xf97316,
    eye: 0xfbbf24,
    wingVisible: false,
    armorVisible: true,
    tailScale: 0.8,
  },
};

/**
 * Modelo articulado multiforma de Tomas Vagabundo:
 * Inicia na forma Androide Híbrido (PR #98) e alterna dinamicamente para formas orgânicas
 * (Felina, Aquática, Planadora, Blindada) desbloqueadas pelo Scanner Biológico.
 */
export class TomasCatRig {
  public readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly tailSegments: THREE.Group[] = [];
  private readonly tailRoot: THREE.Group;
  private readonly legs: { fl: LimbRig; fr: LimbRig; bl: LimbRig; br: LimbRig };
  private readonly thrusterLeftFlame: THREE.Mesh;
  private readonly thrusterRightFlame: THREE.Mesh;
  private readonly visorBeamOrigin = new THREE.Object3D();
  private readonly collarTag: THREE.Mesh;
  private readonly gliderWings: THREE.Group;
  private readonly shoulderArmor: THREE.Group;
  private readonly androidVisorStrip: THREE.Mesh;
  private readonly leftEar: THREE.Mesh;
  private readonly rightEar: THREE.Mesh;
  private readonly antennaTip: THREE.Mesh;

  private readonly furMat: THREE.MeshStandardMaterial;
  private readonly furSecondaryMat: THREE.MeshStandardMaterial;
  private readonly metalArmorMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshStandardMaterial;

  private gaitPhase = 0;
  private activeForm: OrganicFormId = 'android';

  constructor(initialForm: OrganicFormId = 'android') {
    this.root.name = 'TomasMorphRig';

    const theme = FORM_THEMES[initialForm];
    this.activeForm = initialForm;

    this.furMat = new THREE.MeshStandardMaterial({
      color: theme.primary,
      roughness: 0.72,
      metalness: 0.18,
    });
    this.furSecondaryMat = new THREE.MeshStandardMaterial({
      color: theme.secondary,
      roughness: 0.74,
      metalness: 0.12,
    });
    this.metalArmorMat = new THREE.MeshStandardMaterial({
      color: theme.armor,
      roughness: 0.28,
      metalness: 0.88,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: theme.accent,
      emissive: theme.accent,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.6,
    });
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: theme.eye,
      emissive: theme.eye,
      emissiveIntensity: 1.8,
      roughness: 0.15,
      metalness: 0.2,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0xec9aa8,
      roughness: 0.45,
    });

    const shadowGeo = new THREE.CircleGeometry(0.45, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.02;
    this.root.add(contactShadow);

    this.bodyPivot.position.set(0, 0.42, 0);
    this.root.add(this.bodyPivot);

    const torsoGeo = new THREE.CapsuleGeometry(0.18, 0.48, 8, 16);
    torsoGeo.rotateX(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, this.furMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyPivot.add(torso);

    const chestGeo = new THREE.SphereGeometry(0.155, 14, 12);
    chestGeo.scale(0.95, 1.05, 1.1);
    const chest = new THREE.Mesh(chestGeo, this.furSecondaryMat);
    chest.position.set(0, -0.02, 0.2);
    chest.castShadow = true;
    this.bodyPivot.add(chest);

    const collarGeo = new THREE.TorusGeometry(0.145, 0.024, 10, 24);
    collarGeo.rotateX(Math.PI * 0.42);
    const collarRing = new THREE.Mesh(collarGeo, this.metalArmorMat);
    collarRing.position.set(0, 0.07, 0.26);
    this.bodyPivot.add(collarRing);

    this.collarTag = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), this.accentMat);
    this.collarTag.position.set(0, -0.04, 0.36);
    this.bodyPivot.add(this.collarTag);

    // Exo-Mochila + Jetpack
    const packGroup = new THREE.Group();
    packGroup.position.set(0, 0.2, -0.04);
    const packCore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.28), this.metalArmorMat);
    packCore.castShadow = true;
    packGroup.add(packCore);

    const packCanister = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.22, 10),
      this.accentMat,
    );
    packCanister.rotation.x = Math.PI / 2;
    packCanister.position.set(0, 0.04, -0.02);
    packGroup.add(packCanister);

    const nozzleGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.12, 10);
    const leftNozzle = new THREE.Mesh(nozzleGeo, this.metalArmorMat);
    leftNozzle.position.set(-0.09, -0.04, -0.14);
    leftNozzle.rotation.x = -0.35;
    packGroup.add(leftNozzle);

    const rightNozzle = new THREE.Mesh(nozzleGeo, this.metalArmorMat);
    rightNozzle.position.set(0.09, -0.04, -0.14);
    rightNozzle.rotation.x = -0.35;
    packGroup.add(rightNozzle);

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    const flameGeo = new THREE.ConeGeometry(0.045, 0.26, 8);
    flameGeo.rotateX(Math.PI);
    this.thrusterLeftFlame = new THREE.Mesh(flameGeo, flameMat);
    this.thrusterLeftFlame.position.set(-0.09, -0.18, -0.18);
    this.thrusterLeftFlame.visible = false;
    packGroup.add(this.thrusterLeftFlame);

    this.thrusterRightFlame = new THREE.Mesh(flameGeo, flameMat);
    this.thrusterRightFlame.position.set(0.09, -0.18, -0.18);
    this.thrusterRightFlame.visible = false;
    packGroup.add(this.thrusterRightFlame);

    const antennaMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.014, 0.24, 6),
      this.metalArmorMat,
    );
    antennaMast.position.set(0.11, 0.14, 0.04);
    packGroup.add(antennaMast);
    this.antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), this.accentMat);
    this.antennaTip.position.set(0.11, 0.27, 0.04);
    packGroup.add(this.antennaTip);

    this.bodyPivot.add(packGroup);

    // Aletas Planadoras / Anfíbias (visíveis nas formas 'glider' e 'aquatic')
    this.gliderWings = new THREE.Group();
    const wingMeshGeo = new THREE.BoxGeometry(0.55, 0.025, 0.34);
    const leftWing = new THREE.Mesh(wingMeshGeo, this.accentMat);
    leftWing.position.set(-0.36, 0.14, -0.02);
    leftWing.rotation.z = 0.15;
    this.gliderWings.add(leftWing);
    const rightWing = new THREE.Mesh(wingMeshGeo, this.accentMat);
    rightWing.position.set(0.36, 0.14, -0.02);
    rightWing.rotation.z = -0.15;
    this.gliderWings.add(rightWing);
    this.bodyPivot.add(this.gliderWings);

    // Placas Blindadas / Sintéticas (visíveis em 'android' e 'armored')
    this.shoulderArmor = new THREE.Group();
    const plateGeo = new THREE.BoxGeometry(0.16, 0.14, 0.24);
    const lPlate = new THREE.Mesh(plateGeo, this.metalArmorMat);
    lPlate.position.set(-0.18, 0.1, 0.12);
    this.shoulderArmor.add(lPlate);
    const rPlate = new THREE.Mesh(plateGeo, this.metalArmorMat);
    rPlate.position.set(0.18, 0.1, 0.12);
    this.shoulderArmor.add(rPlate);
    this.bodyPivot.add(this.shoulderArmor);

    // Cabeça
    this.headGroup.position.set(0, 0.16, 0.35);
    this.bodyPivot.add(this.headGroup);

    const craniumGeo = new THREE.SphereGeometry(0.165, 18, 16);
    craniumGeo.scale(1.04, 0.94, 1.02);
    const cranium = new THREE.Mesh(craniumGeo, this.furMat);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.12), this.furSecondaryMat);
    muzzle.position.set(0, -0.045, 0.13);
    this.headGroup.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), noseMat);
    nose.position.set(0, -0.015, 0.19);
    this.headGroup.add(nose);

    const eyeGeo = new THREE.SphereGeometry(0.028, 10, 10);
    const leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    leftEye.position.set(-0.065, 0.03, 0.14);
    this.headGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    rightEye.position.set(0.065, 0.03, 0.14);
    this.headGroup.add(rightEye);

    // Visor androide híbrido (ocultado na forma felina orgânica)
    this.androidVisorStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.048, 0.06),
      this.accentMat,
    );
    this.androidVisorStrip.position.set(0, 0.035, 0.15);
    this.headGroup.add(this.androidVisorStrip);

    const earGeo = new THREE.ConeGeometry(0.055, 0.14, 4);
    this.leftEar = new THREE.Mesh(earGeo, this.furMat);
    this.leftEar.position.set(-0.09, 0.16, 0.02);
    this.leftEar.rotation.set(0.1, 0.2, 0.28);
    this.headGroup.add(this.leftEar);

    this.rightEar = new THREE.Mesh(earGeo, this.furMat);
    this.rightEar.position.set(0.09, 0.16, 0.02);
    this.rightEar.rotation.set(0.1, -0.2, -0.28);
    this.headGroup.add(this.rightEar);

    this.visorBeamOrigin.position.set(0.09, 0.05, 0.18);
    this.headGroup.add(this.visorBeamOrigin);

    const makeLeg = (x: number, z: number): LimbRig => {
      const hip = new THREE.Group();
      hip.position.set(x, -0.1, z);
      const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.2, 6, 8), this.furMat);
      legMesh.position.y = -0.12;
      legMesh.castShadow = true;
      hip.add(legMesh);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), this.furSecondaryMat);
      paw.scale.set(1, 0.72, 1.25);
      paw.position.set(0, -0.25, 0.02);
      hip.add(paw);
      this.bodyPivot.add(hip);
      return { hip, paw };
    };

    this.legs = {
      fl: makeLeg(-0.11, 0.2),
      fr: makeLeg(0.11, 0.2),
      bl: makeLeg(-0.12, -0.21),
      br: makeLeg(0.12, -0.21),
    };

    this.tailRoot = new THREE.Group();
    this.bodyPivot.add(this.tailRoot);
    let parent: THREE.Object3D = this.tailRoot;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0.06 : 0, i === 0 ? -0.3 : -0.12);
      const mesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.034 - i * 0.004, 0.12, 6, 8),
        i === 3 ? this.furSecondaryMat : this.furMat,
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.position.z = -0.06;
      mesh.castShadow = true;
      seg.add(mesh);
      parent.add(seg);
      this.tailSegments.push(seg);
      parent = seg;
    }

    this.setForm(initialForm);
  }

  setForm(formId: OrganicFormId): void {
    this.activeForm = formId;
    const t = FORM_THEMES[formId];
    this.furMat.color.setHex(t.primary);
    this.furMat.metalness = formId === 'android' ? 0.52 : formId === 'armored' ? 0.35 : 0.06;
    this.furMat.roughness = formId === 'android' ? 0.34 : 0.78;
    this.furSecondaryMat.color.setHex(t.secondary);
    this.metalArmorMat.color.setHex(t.armor);
    this.accentMat.color.setHex(t.accent);
    this.accentMat.emissive.setHex(t.accent);
    this.eyeMat.color.setHex(t.eye);
    this.eyeMat.emissive.setHex(t.eye);
    this.gliderWings.visible = t.wingVisible;
    this.shoulderArmor.visible = t.armorVisible;
    this.androidVisorStrip.visible = formId === 'android';
    this.tailRoot.scale.setScalar(t.tailScale);
  }

  getForm(): OrganicFormId {
    return this.activeForm;
  }

  getBeamWorldOrigin(target: THREE.Vector3): THREE.Vector3 {
    this.visorBeamOrigin.getWorldPosition(target);
    return target;
  }

  update(dt: number, speed: number, isJetpacking: boolean, elapsed: number): void {
    const moving = speed > 0.25;
    if (moving) {
      this.gaitPhase += dt * (6.5 + speed * 0.9);
      const swing = Math.sin(this.gaitPhase) * 0.52;
      this.legs.fl.hip.rotation.x = swing;
      this.legs.br.hip.rotation.x = swing;
      this.legs.fr.hip.rotation.x = -swing;
      this.legs.bl.hip.rotation.x = -swing;
      this.bodyPivot.position.y = 0.42 + Math.abs(Math.sin(this.gaitPhase * 2)) * 0.04;
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, 0, 1 - Math.exp(-8 * dt));
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, 0.08, 1 - Math.exp(-8 * dt));
    } else {
      const idleAlpha = 1 - Math.exp(-10 * dt);
      this.legs.fl.hip.rotation.x = THREE.MathUtils.lerp(this.legs.fl.hip.rotation.x, 0, idleAlpha);
      this.legs.fr.hip.rotation.x = THREE.MathUtils.lerp(this.legs.fr.hip.rotation.x, 0, idleAlpha);
      this.legs.bl.hip.rotation.x = THREE.MathUtils.lerp(this.legs.bl.hip.rotation.x, 0, idleAlpha);
      this.legs.br.hip.rotation.x = THREE.MathUtils.lerp(this.legs.br.hip.rotation.x, 0, idleAlpha);
      this.bodyPivot.position.y = 0.42 + Math.sin(elapsed * 2.6) * 0.018;
      // Escaneamento atento da cabeça quando parado
      this.headGroup.rotation.y = Math.sin(elapsed * 1.15) * 0.28;
      this.headGroup.rotation.x = Math.sin(elapsed * 0.85) * 0.08;
    }

    // Movimento sutil das orelhas e antena Cowila
    this.leftEar.rotation.z = 0.28 + Math.sin(elapsed * 3.1) * 0.07;
    this.rightEar.rotation.z = -0.28 - Math.cos(elapsed * 2.7) * 0.07;
    this.antennaTip.scale.setScalar(0.9 + Math.sin(elapsed * 5.2) * 0.2);

    this.thrusterLeftFlame.visible = isJetpacking;
    this.thrusterRightFlame.visible = isJetpacking;
    if (isJetpacking) {
      const flicker = 0.85 + Math.sin(elapsed * 42) * 0.25;
      this.thrusterLeftFlame.scale.set(1, flicker, 1);
      this.thrusterRightFlame.scale.set(1, flicker, 1);
    }

    if (this.gliderWings.visible) {
      const flap = isJetpacking ? Math.sin(elapsed * 8) * 0.18 : Math.sin(elapsed * 2) * 0.04;
      this.gliderWings.rotation.x = flap;
    }

    this.collarTag.rotation.y = elapsed * 2.1;

    this.tailSegments.forEach((seg, idx) => {
      seg.rotation.y = Math.sin(elapsed * 3.4 - idx * 0.55) * (0.16 + idx * 0.045);
      seg.rotation.x = 0.22 + Math.cos(elapsed * 2.3 - idx * 0.4) * 0.09;
    });
  }
}
