import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type {
  CharacterProfile,
  HairStyleId,
  BeardStyleId,
  HelmetId,
  AccessoryId,
  WeaponToolId,
} from '../characters/core/characterTypes';
import { createDefaultCharacterProfile } from '../characters/creator/characterCreator';
import type { OrganicFormId } from '../opening/openingFlow';
import { createHumanPbrTextures, type HumanPbrTextureSet } from './proceduralTextures';

export type HumanAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'crouch'
  | 'climb'
  | 'swim'
  | 'low_grav_swim'
  | 'combat'
  | 'mine'
  | 'build'
  | 'pilot'
  | 'hit_react'
  | 'die';

export interface HumanMotionInput {
  speed: number;
  verticalVelocity?: number;
  grounded?: boolean;
  isJetpacking?: boolean;
  isCrouching?: boolean;
  isClimbing?: boolean;
  isSwimming?: boolean;
  lowGravity?: boolean;
  forcedAction?: 'combat' | 'mine' | 'build' | 'pilot' | 'hit_react' | 'die' | null;
  windStrength?: number;
  /** Permite forçar um estado específico (ex.: preview 3D ou testes automatizados). */
  overrideState?: HumanAnimState | null;
}

const EXO_FORM_ACCENTS: Record<OrganicFormId, { accent: number; wings: boolean; visorGlow: number }> = {
  android: { accent: 0x38bdf8, wings: false, visorGlow: 1.2 },
  feline: { accent: 0x22d3ee, wings: false, visorGlow: 1.4 },
  aquatic: { accent: 0x2dd4bf, wings: true, visorGlow: 1.6 },
  glider: { accent: 0xc084fc, wings: true, visorGlow: 1.5 },
  armored: { accent: 0xf97316, wings: false, visorGlow: 1.8 },
};

function parseColor(hex: string, fallback = 0x38bdf8): number {
  const clean = hex.trim().replace('#', '');
  const n = Number.parseInt(clean, 16);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export class HumanCharacterRig {
  public readonly root = new THREE.Group();
  public readonly pelvisPivot = new THREE.Group();
  public readonly spineLower = new THREE.Group();
  public readonly chestGroup = new THREE.Group();
  public readonly neckGroup = new THREE.Group();
  public readonly headGroup = new THREE.Group();
  public readonly visorBeamOrigin = new THREE.Object3D();

  // Articulação de braços
  private readonly shoulderL = new THREE.Group();
  private readonly shoulderR = new THREE.Group();
  private readonly forearmL = new THREE.Group();
  private readonly forearmR = new THREE.Group();
  private readonly handL = new THREE.Group();
  private readonly handR = new THREE.Group();

  // Articulação de pernas
  private readonly hipL = new THREE.Group();
  private readonly hipR = new THREE.Group();
  private readonly kneeL = new THREE.Group();
  private readonly kneeR = new THREE.Group();
  private readonly bootL = new THREE.Group();
  private readonly bootR = new THREE.Group();

  // Sub-grupos faciais & cabelo
  private readonly craniumMesh: THREE.Mesh;
  private readonly jawMesh: THREE.Mesh;
  private readonly chinMesh: THREE.Mesh;
  private readonly cheekLMesh: THREE.Mesh;
  private readonly cheekRMesh: THREE.Mesh;
  private readonly noseBridgeMesh: THREE.Mesh;
  private readonly noseTipMesh: THREE.Mesh;
  private readonly mouthMesh: THREE.Mesh;
  private readonly browLMesh: THREE.Mesh;
  private readonly browRMesh: THREE.Mesh;
  private readonly irisLMesh: THREE.Mesh;
  private readonly irisRMesh: THREE.Mesh;
  private readonly eyelidLMesh: THREE.Mesh;
  private readonly eyelidRMesh: THREE.Mesh;
  private readonly facialMarkMesh: THREE.Mesh;
  private readonly hairGroup = new THREE.Group();
  private readonly beardGroup = new THREE.Group();
  private readonly hairTrailingGroup = new THREE.Group();

  // Equipamentos e módulos de corpo
  private readonly chestPlateGroup = new THREE.Group();
  private readonly torsoCoreMesh: THREE.Mesh;
  private readonly pelvisMesh: THREE.Mesh;
  private readonly shoulderPauldronL: THREE.Mesh;
  private readonly shoulderPauldronR: THREE.Mesh;
  private readonly envPackGroup = new THREE.Group();
  private readonly helmetGroup = new THREE.Group();
  private readonly glassVisorMesh: THREE.Mesh;
  private readonly capeSegments: THREE.Group[] = [];
  private readonly capeRoot = new THREE.Group();
  private readonly jetpackGroup = new THREE.Group();
  private readonly thrusterLeftFlame: THREE.Mesh;
  private readonly thrusterRightFlame: THREE.Mesh;
  private readonly wingsGroup = new THREE.Group();
  private readonly scannerRigGroup = new THREE.Group();
  private readonly weaponMount = new THREE.Group();

  // Materiais PBR
  private readonly pbrTextures: HumanPbrTextureSet | null;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly irisMat: THREE.MeshStandardMaterial;
  private readonly scleraMat: THREE.MeshStandardMaterial;
  private readonly pupilMat: THREE.MeshStandardMaterial;
  private readonly lipMat: THREE.MeshStandardMaterial;
  private readonly hairMat: THREE.MeshStandardMaterial;
  private readonly metalArmorMat: THREE.MeshStandardMaterial;
  private readonly leatherMat: THREE.MeshStandardMaterial;
  private readonly clothMat: THREE.MeshStandardMaterial;
  private readonly furTrimMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly visorGlassMat: THREE.MeshPhysicalMaterial;
  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  private profile: CharacterProfile;
  private activeForm: OrganicFormId = 'android';
  private animState: HumanAnimState = 'idle';
  private gaitPhase = 0;
  private landTimer = 0;
  private wasGrounded = true;
  private blinkTimer = 2.4;
  private isBlinking = false;
  private customGltfRoot: THREE.Object3D | null = null;
  private disposed = false;

  constructor(initialProfile?: CharacterProfile) {
    this.root.name = 'HumanCharacterRig';
    this.profile = initialProfile ?? createDefaultCharacterProfile();
    this.pbrTextures = createHumanPbrTextures(8813);

    this.skinMat = new THREE.MeshStandardMaterial({
      color: parseColor(this.profile.appearance.skin.toneHex, 0xd8a382),
      roughness: 0.56,
      metalness: 0.02,
      normalMap: this.pbrTextures?.skinNormalMap ?? null,
      roughnessMap: this.pbrTextures?.skinRoughnessMap ?? null,
      normalScale: new THREE.Vector2(0.32, 0.32),
    });
    this.scleraMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.16,
      metalness: 0.0,
    });
    this.irisMat = new THREE.MeshStandardMaterial({
      color: parseColor(this.profile.appearance.eyes.colorHex, 0x3b82f6),
      emissive: parseColor(this.profile.appearance.eyes.colorHex, 0x3b82f6),
      emissiveIntensity: 0.12,
      roughness: 0.12,
      metalness: 0.05,
    });
    this.pupilMat = new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.1 });
    this.lipMat = new THREE.MeshStandardMaterial({ color: 0xb16f68, roughness: 0.44 });
    this.hairMat = new THREE.MeshStandardMaterial({
      color: parseColor(this.profile.appearance.hair.colorHex, 0x2c2018),
      roughness: 0.72,
      metalness: 0.06,
      normalMap: this.pbrTextures?.clothNormalMap ?? null,
      normalScale: new THREE.Vector2(0.4, 0.4),
    });
    this.metalArmorMat = new THREE.MeshStandardMaterial({
      color: parseColor(this.profile.equipment.armorTintHex, 0x475569),
      roughness: 0.38,
      metalness: 0.86,
      normalMap: this.pbrTextures?.metalNormalMap ?? null,
      roughnessMap: this.pbrTextures?.metalRoughnessMap ?? null,
      normalScale: new THREE.Vector2(0.65, 0.65),
    });
    this.leatherMat = new THREE.MeshStandardMaterial({
      color: 0x452c1e,
      roughness: 0.72,
      metalness: 0.08,
      normalMap: this.pbrTextures?.leatherNormalMap ?? null,
      roughnessMap: this.pbrTextures?.leatherRoughnessMap ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
    });
    this.clothMat = new THREE.MeshStandardMaterial({
      color: parseColor(this.profile.equipment.clothTintHex, 0x1e293b),
      roughness: 0.86,
      metalness: 0.04,
      normalMap: this.pbrTextures?.clothNormalMap ?? null,
      roughnessMap: this.pbrTextures?.clothRoughnessMap ?? null,
      normalScale: new THREE.Vector2(0.5, 0.5),
    });
    this.furTrimMat = new THREE.MeshStandardMaterial({
      color: 0x6b5c4d,
      roughness: 0.94,
      metalness: 0.0,
      normalMap: this.pbrTextures?.clothNormalMap ?? null,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: parseColor(this.profile.equipment.accentHex, 0x38bdf8),
      emissive: parseColor(this.profile.equipment.accentHex, 0x38bdf8),
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.6,
    });
    this.visorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.55,
      transparent: true,
      opacity: 0.42,
      ior: 1.48,
      reflectivity: 0.85,
    });
    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    });

    const shadowGeo = this.trackGeo(new THREE.CircleGeometry(0.42, 24));
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    contactShadow.position.y = 0.015;
    this.root.add(contactShadow);

    this.disposableMaterials.push(
      this.skinMat,
      this.scleraMat,
      this.irisMat,
      this.pupilMat,
      this.lipMat,
      this.hairMat,
      this.metalArmorMat,
      this.leatherMat,
      this.clothMat,
      this.furTrimMat,
      this.accentMat,
      this.visorGlassMat,
      this.flameMat,
      this.contactShadowMat,
    );

    // Pélvis (centro anatômico ~0.94m do solo para humano 1.78m)
    this.pelvisPivot.position.set(0, 0.94, 0);
    this.root.add(this.pelvisPivot);

    this.pelvisMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CapsuleGeometry(0.125, 0.14, 8, 14)),
      this.leatherMat,
    );
    this.pelvisMesh.rotation.z = Math.PI / 2;
    this.pelvisMesh.scale.set(0.85, 1.0, 0.78);
    this.pelvisMesh.castShadow = true;
    this.pelvisPivot.add(this.pelvisMesh);

    const beltMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.31, 0.055, 0.21)),
      this.leatherMat,
    );
    beltMesh.position.y = 0.045;
    beltMesh.castShadow = true;
    this.pelvisPivot.add(beltMesh);

    const buckleMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.065, 0.048, 0.03)),
      this.metalArmorMat,
    );
    buckleMesh.position.set(0, 0.045, 0.105);
    this.pelvisPivot.add(buckleMesh);

    // Coluna inferior e tórax
    this.spineLower.position.set(0, 0.08, 0);
    this.pelvisPivot.add(this.spineLower);

    const abdomen = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.132, 0.118, 0.2, 14)),
      this.clothMat,
    );
    abdomen.position.y = 0.09;
    abdomen.scale.set(1.08, 1, 0.78);
    abdomen.castShadow = true;
    this.spineLower.add(abdomen);

    this.chestGroup.position.set(0, 0.18, 0);
    this.spineLower.add(this.chestGroup);

    this.torsoCoreMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.168, 0.132, 0.28, 16)),
      this.clothMat,
    );
    this.torsoCoreMesh.position.y = 0.14;
    this.torsoCoreMesh.scale.set(1.16, 1.0, 0.76);
    this.torsoCoreMesh.castShadow = true;
    this.torsoCoreMesh.receiveShadow = true;
    this.chestGroup.add(this.torsoCoreMesh);

    // Armadura / Traje peitoral modular
    this.chestGroup.add(this.chestPlateGroup);
    const breastPlate = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.32, 0.24, 0.21)),
      this.metalArmorMat,
    );
    breastPlate.position.set(0, 0.16, 0.01);
    breastPlate.castShadow = true;
    this.chestPlateGroup.add(breastPlate);

    const chestCore = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.036, 0)),
      this.accentMat,
    );
    chestCore.position.set(0, 0.18, 0.125);
    this.chestPlateGroup.add(chestCore);

    const leatherStrapL = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.042, 0.29, 0.225)),
      this.leatherMat,
    );
    leatherStrapL.position.set(-0.09, 0.15, 0);
    leatherStrapL.rotation.z = 0.12;
    this.chestGroup.add(leatherStrapL);

    const leatherStrapR = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.042, 0.29, 0.225)),
      this.leatherMat,
    );
    leatherStrapR.position.set(0.09, 0.15, 0);
    leatherStrapR.rotation.z = -0.12;
    this.chestGroup.add(leatherStrapR);

    // Suporte dorsal ambiental + Jetpack + Manto
    this.envPackGroup.position.set(0, 0.16, -0.145);
    this.chestGroup.add(this.envPackGroup);

    const lifeSupportCore = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.22, 0.24, 0.09)),
      this.metalArmorMat,
    );
    lifeSupportCore.castShadow = true;
    this.envPackGroup.add(lifeSupportCore);

    const canisterL = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 10)),
      this.accentMat,
    );
    canisterL.position.set(-0.068, 0, -0.045);
    this.envPackGroup.add(canisterL);

    const canisterR = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 10)),
      this.accentMat,
    );
    canisterR.position.set(0.068, 0, -0.045);
    this.envPackGroup.add(canisterR);

    // Jetpack
    this.jetpackGroup.position.set(0, 0.02, -0.06);
    this.envPackGroup.add(this.jetpackGroup);
    const nozzleGeo = this.trackGeo(new THREE.CylinderGeometry(0.028, 0.044, 0.11, 10));
    const nozzleL = new THREE.Mesh(nozzleGeo, this.metalArmorMat);
    nozzleL.position.set(-0.085, -0.12, -0.02);
    nozzleL.rotation.x = 0.18;
    this.jetpackGroup.add(nozzleL);

    const nozzleR = new THREE.Mesh(nozzleGeo, this.metalArmorMat);
    nozzleR.position.set(0.085, -0.12, -0.02);
    nozzleR.rotation.x = 0.18;
    this.jetpackGroup.add(nozzleR);

    const flameGeo = this.trackGeo(new THREE.ConeGeometry(0.04, 0.26, 8));
    flameGeo.rotateX(Math.PI);
    this.thrusterLeftFlame = new THREE.Mesh(flameGeo, this.flameMat);
    this.thrusterLeftFlame.position.set(-0.085, -0.27, -0.045);
    this.thrusterLeftFlame.visible = false;
    this.jetpackGroup.add(this.thrusterLeftFlame);

    this.thrusterRightFlame = new THREE.Mesh(flameGeo, this.flameMat);
    this.thrusterRightFlame.position.set(0.085, -0.27, -0.045);
    this.thrusterRightFlame.visible = false;
    this.jetpackGroup.add(this.thrusterRightFlame);

    // Asas táticas dobráveis (para acessório flight-wings ou Exo-Mod planador/aquático)
    this.wingsGroup.position.set(0, 0.2, -0.14);
    this.chestGroup.add(this.wingsGroup);
    const wingGeo = this.trackGeo(new THREE.BoxGeometry(0.56, 0.022, 0.24));
    const wingL = new THREE.Mesh(wingGeo, this.accentMat);
    wingL.position.set(-0.34, 0.04, -0.04);
    wingL.rotation.set(0.18, 0.14, 0.12);
    this.wingsGroup.add(wingL);
    const wingR = new THREE.Mesh(wingGeo, this.accentMat);
    wingR.position.set(0.34, 0.04, -0.04);
    wingR.rotation.set(0.18, -0.14, -0.12);
    this.wingsGroup.add(wingR);

    // Módulo de scanner dorsal
    this.scannerRigGroup.position.set(0.14, 0.34, -0.12);
    this.chestGroup.add(this.scannerRigGroup);
    const antennaMast = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.008, 0.012, 0.22, 8)),
      this.metalArmorMat,
    );
    this.scannerRigGroup.add(antennaMast);
    const antennaBeacon = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.022, 8, 8)),
      this.accentMat,
    );
    antennaBeacon.position.y = 0.12;
    this.scannerRigGroup.add(antennaBeacon);

    // Manto com gola de pele + 4 segmentos articulados com física de vento
    this.capeRoot.position.set(0, 0.28, -0.12);
    this.chestGroup.add(this.capeRoot);
    const furCollar = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.17, 0.048, 8, 18)),
      this.furTrimMat,
    );
    furCollar.rotation.x = Math.PI * 0.48;
    furCollar.position.set(0, 0.02, 0.06);
    this.capeRoot.add(furCollar);

    let capeParent: THREE.Object3D = this.capeRoot;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? -0.02 : -0.22, i === 0 ? -0.03 : 0);
      const width = 0.36 + i * 0.055;
      const clothMesh = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(width, 0.23, 0.018)),
        this.clothMat,
      );
      clothMesh.position.y = -0.11;
      clothMesh.castShadow = true;
      seg.add(clothMesh);
      capeParent.add(seg);
      this.capeSegments.push(seg);
      capeParent = seg;
    }

    // Pescoço e cabeça anatômica realista
    this.neckGroup.position.set(0, 0.3, 0.01);
    this.chestGroup.add(this.neckGroup);

    const neckMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.048, 0.056, 0.11, 12)),
      this.skinMat,
    );
    neckMesh.position.y = 0.045;
    neckMesh.castShadow = true;
    this.neckGroup.add(neckMesh);

    this.headGroup.position.set(0, 0.155, 0.015);
    this.neckGroup.add(this.headGroup);

    // Crânio
    const craniumGeo = this.trackGeo(new THREE.SphereGeometry(0.106, 22, 18));
    craniumGeo.scale(0.88, 1.06, 0.98);
    this.craniumMesh = new THREE.Mesh(craniumGeo, this.skinMat);
    this.craniumMesh.position.y = 0.025;
    this.craniumMesh.castShadow = true;
    this.headGroup.add(this.craniumMesh);

    // Maxilar & Queixo
    this.jawMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.116, 0.072, 0.105)),
      this.skinMat,
    );
    this.jawMesh.position.set(0, -0.044, 0.025);
    this.jawMesh.castShadow = true;
    this.headGroup.add(this.jawMesh);

    this.chinMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.036, 12, 10)),
      this.skinMat,
    );
    this.chinMesh.scale.set(1.15, 0.85, 0.95);
    this.chinMesh.position.set(0, -0.074, 0.068);
    this.headGroup.add(this.chinMesh);

    // Maçãs do rosto
    const cheekGeo = this.trackGeo(new THREE.SphereGeometry(0.032, 10, 10));
    this.cheekLMesh = new THREE.Mesh(cheekGeo, this.skinMat);
    this.cheekLMesh.position.set(-0.052, -0.004, 0.068);
    this.headGroup.add(this.cheekLMesh);

    this.cheekRMesh = new THREE.Mesh(cheekGeo, this.skinMat);
    this.cheekRMesh.position.set(0.052, -0.004, 0.068);
    this.headGroup.add(this.cheekRMesh);

    // Orelhas humanas
    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.024, 10, 8));
    earGeo.scale(0.45, 1.1, 0.72);
    const earL = new THREE.Mesh(earGeo, this.skinMat);
    earL.position.set(-0.094, 0.014, -0.004);
    this.headGroup.add(earL);
    const earR = new THREE.Mesh(earGeo, this.skinMat);
    earR.position.set(0.094, 0.014, -0.004);
    this.headGroup.add(earR);

    // Nariz anatômico (ponte + ponta)
    this.noseBridgeMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.019, 0.044, 0.026)),
      this.skinMat,
    );
    this.noseBridgeMesh.position.set(0, 0.014, 0.098);
    this.noseBridgeMesh.rotation.x = -0.18;
    this.headGroup.add(this.noseBridgeMesh);

    this.noseTipMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.015, 10, 8)),
      this.skinMat,
    );
    this.noseTipMesh.position.set(0, -0.008, 0.11);
    this.headGroup.add(this.noseTipMesh);

    // Boca e lábios
    this.mouthMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.042, 0.011, 0.014)),
      this.lipMat,
    );
    this.mouthMesh.position.set(0, -0.042, 0.092);
    this.headGroup.add(this.mouthMesh);

    // Olhos completos (esclera, íris colorida, pupila, pálpebra)
    const scleraGeo = this.trackGeo(new THREE.SphereGeometry(0.017, 12, 10));
    const irisGeo = this.trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 12));
    irisGeo.rotateX(Math.PI / 2);
    const pupilGeo = this.trackGeo(new THREE.CylinderGeometry(0.0042, 0.0042, 0.006, 10));
    pupilGeo.rotateX(Math.PI / 2);
    const lidGeo = this.trackGeo(new THREE.SphereGeometry(0.0182, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55));

    const eyeLGroup = new THREE.Group();
    eyeLGroup.position.set(-0.034, 0.028, 0.082);
    eyeLGroup.add(new THREE.Mesh(scleraGeo, this.scleraMat));
    this.irisLMesh = new THREE.Mesh(irisGeo, this.irisMat);
    this.irisLMesh.position.z = 0.014;
    eyeLGroup.add(this.irisLMesh);
    const pupilL = new THREE.Mesh(pupilGeo, this.pupilMat);
    pupilL.position.z = 0.015;
    eyeLGroup.add(pupilL);
    this.eyelidLMesh = new THREE.Mesh(lidGeo, this.skinMat);
    this.eyelidLMesh.rotation.x = -0.65;
    eyeLGroup.add(this.eyelidLMesh);
    this.headGroup.add(eyeLGroup);

    const eyeRGroup = new THREE.Group();
    eyeRGroup.position.set(0.034, 0.028, 0.082);
    eyeRGroup.add(new THREE.Mesh(scleraGeo, this.scleraMat));
    this.irisRMesh = new THREE.Mesh(irisGeo, this.irisMat);
    this.irisRMesh.position.z = 0.014;
    eyeRGroup.add(this.irisRMesh);
    const pupilR = new THREE.Mesh(pupilGeo, this.pupilMat);
    pupilR.position.z = 0.015;
    eyeRGroup.add(pupilR);
    this.eyelidRMesh = new THREE.Mesh(lidGeo, this.skinMat);
    this.eyelidRMesh.rotation.x = -0.65;
    eyeRGroup.add(this.eyelidRMesh);
    this.headGroup.add(eyeRGroup);

    // Sobrancelhas
    const browGeo = this.trackGeo(new THREE.BoxGeometry(0.034, 0.008, 0.016));
    this.browLMesh = new THREE.Mesh(browGeo, this.hairMat);
    this.browLMesh.position.set(-0.035, 0.048, 0.094);
    this.headGroup.add(this.browLMesh);

    this.browRMesh = new THREE.Mesh(browGeo, this.hairMat);
    this.browRMesh.position.set(0.035, 0.048, 0.094);
    this.headGroup.add(this.browRMesh);

    // Marca facial / cicatriz / implante neural
    this.facialMarkMesh = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.008, 0.042, 0.014)),
      this.accentMat,
    );
    this.facialMarkMesh.position.set(0.042, 0.025, 0.096);
    this.facialMarkMesh.rotation.z = 0.25;
    this.headGroup.add(this.facialMarkMesh);

    // Grupos dinâmicos de cabelo, barba e capacete
    this.headGroup.add(this.hairGroup);
    this.hairGroup.add(this.hairTrailingGroup);
    this.headGroup.add(this.beardGroup);
    this.headGroup.add(this.helmetGroup);

    this.glassVisorMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.146, 20, 14, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.16, Math.PI * 0.56)),
      this.visorGlassMat,
    );
    this.glassVisorMesh.position.set(0, 0.015, 0.012);
    this.helmetGroup.add(this.glassVisorMesh);

    this.visorBeamOrigin.position.set(0.08, 0.03, 0.14);
    this.headGroup.add(this.visorBeamOrigin);

    // Braços articulados com ombro, antebraço, mão, ombreira e suporte de arma/ferramenta
    const buildArm = (side: -1 | 1) => {
      const shoulder = side === -1 ? this.shoulderL : this.shoulderR;
      const forearm = side === -1 ? this.forearmL : this.forearmR;
      const hand = side === -1 ? this.handL : this.handR;

      shoulder.position.set(side * 0.225, 0.265, 0);
      this.chestGroup.add(shoulder);

      const pauldron = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.068, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        this.metalArmorMat,
      );
      pauldron.position.set(side * 0.014, 0.02, 0);
      pauldron.rotation.z = side * -0.4;
      pauldron.castShadow = true;
      shoulder.add(pauldron);

      const upperArm = new THREE.Mesh(
        this.trackGeo(new THREE.CapsuleGeometry(0.046, 0.2, 6, 10)),
        this.clothMat,
      );
      upperArm.position.y = -0.14;
      upperArm.castShadow = true;
      shoulder.add(upperArm);

      forearm.position.set(0, -0.27, 0);
      shoulder.add(forearm);

      const bracer = new THREE.Mesh(
        this.trackGeo(new THREE.CapsuleGeometry(0.04, 0.18, 6, 10)),
        this.leatherMat,
      );
      bracer.position.y = -0.12;
      bracer.castShadow = true;
      forearm.add(bracer);

      hand.position.set(0, -0.25, 0);
      forearm.add(hand);

      const glovePalm = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.046, 0.072, 0.064)),
        this.leatherMat,
      );
      glovePalm.position.set(0, -0.032, 0.01);
      hand.add(glovePalm);

      const fingers = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.042, 0.045, 0.036)),
        this.leatherMat,
      );
      fingers.position.set(0, -0.075, 0.018);
      hand.add(fingers);

      if (side === 1) {
        this.weaponMount.position.set(0, -0.045, 0.06);
        hand.add(this.weaponMount);
      }
      return pauldron;
    };

    this.shoulderPauldronL = buildArm(-1);
    this.shoulderPauldronR = buildArm(1);

    // Pernas articuladas com coxa, joelho, canela e bota com aderência
    const buildLeg = (side: -1 | 1) => {
      const hip = side === -1 ? this.hipL : this.hipR;
      const knee = side === -1 ? this.kneeL : this.kneeR;
      const boot = side === -1 ? this.bootL : this.bootR;

      hip.position.set(side * 0.105, -0.05, 0);
      this.pelvisPivot.add(hip);

      const thigh = new THREE.Mesh(
        this.trackGeo(new THREE.CapsuleGeometry(0.064, 0.28, 8, 12)),
        this.clothMat,
      );
      thigh.position.y = -0.19;
      thigh.castShadow = true;
      hip.add(thigh);

      const thighGuard = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.11, 0.16, 0.045)),
        this.metalArmorMat,
      );
      thighGuard.position.set(side * 0.02, -0.19, 0.048);
      hip.add(thighGuard);

      knee.position.set(0, -0.4, 0);
      hip.add(knee);

      const kneePad = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.052, 10, 8)),
        this.metalArmorMat,
      );
      kneePad.position.z = 0.032;
      knee.add(kneePad);

      const shin = new THREE.Mesh(
        this.trackGeo(new THREE.CapsuleGeometry(0.05, 0.27, 8, 10)),
        this.leatherMat,
      );
      shin.position.y = -0.19;
      shin.castShadow = true;
      knee.add(shin);

      boot.position.set(0, -0.41, 0);
      knee.add(boot);

      const footMesh = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.098, 0.075, 0.22)),
        this.leatherMat,
      );
      footMesh.position.set(0, -0.038, 0.045);
      footMesh.castShadow = true;
      boot.add(footMesh);

      const bootSole = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.104, 0.024, 0.23)),
        this.metalArmorMat,
      );
      bootSole.position.set(0, -0.072, 0.045);
      boot.add(bootSole);
    };

    buildLeg(-1);
    buildLeg(1);

    this.applyProfile(this.profile);
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposableGeometries.push(geo);
    return geo;
  }

  private clearDynamicGroup(group: THREE.Group, preserveObj?: THREE.Object3D): void {
    const children = [...group.children];
    for (const child of children) {
      if (preserveObj && child === preserveObj) continue;
      group.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && !this.disposableGeometries.includes(mesh.geometry)) {
            mesh.geometry.dispose();
          }
        }
      });
    }
  }

  private rebuildHair(style: HairStyleId, density: number): void {
    this.clearDynamicGroup(this.hairGroup, this.hairTrailingGroup);
    this.clearDynamicGroup(this.hairTrailingGroup);

    const d = clamp(density, 0.6, 1.2);

    if (style === 'raspado-militar') {
      const buzz = new THREE.Mesh(
        new THREE.SphereGeometry(0.109, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        this.hairMat,
      );
      buzz.scale.set(0.89, 1.07, 0.99);
      buzz.position.y = 0.032;
      this.hairGroup.add(buzz);
      return;
    }

    // Calota base do couro cabeludo
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.114 * (0.97 + d * 0.04), 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.hairMat,
    );
    cap.scale.set(0.9, 1.08, 1.0);
    cap.position.set(0, 0.034, -0.005);
    cap.castShadow = true;
    this.hairGroup.add(cap);

    if (style === 'curto-tatico' || style === 'undercut-scifi') {
      const topCrest = new THREE.Mesh(
        new THREE.BoxGeometry(style === 'undercut-scifi' ? 0.085 : 0.13, 0.042, 0.16),
        this.hairMat,
      );
      topCrest.position.set(0, 0.125, 0.02);
      topCrest.rotation.x = -0.15;
      this.hairGroup.add(topCrest);
    } else if (style === 'longo-vento' || style === 'ondulado-medio') {
      const len = style === 'longo-vento' ? 0.24 : 0.15;
      const backHair = new THREE.Mesh(
        new THREE.BoxGeometry(0.18 * d, len, 0.065),
        this.hairMat,
      );
      backHair.position.set(0, -len * 0.45 + 0.04, -0.085);
      backHair.castShadow = true;
      this.hairTrailingGroup.add(backHair);

      const lockL = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, len * 0.6, 5, 8), this.hairMat);
      lockL.position.set(-0.082, -len * 0.28 + 0.03, 0.01);
      this.hairTrailingGroup.add(lockL);

      const lockR = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, len * 0.6, 5, 8), this.hairMat);
      lockR.position.set(0.082, -len * 0.28 + 0.03, 0.01);
      this.hairTrailingGroup.add(lockR);
    } else if (style === 'cacheado-natural') {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.044 * d, 8, 8), this.hairMat);
        puff.position.set(Math.cos(ang) * 0.075, 0.095 + (i % 2) * 0.022, Math.sin(ang) * 0.075 - 0.01);
        this.hairGroup.add(puff);
      }
    } else if (style === 'tranca-guerreira') {
      const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.26, 6, 8), this.hairMat);
      braid.position.set(0, -0.09, -0.105);
      braid.rotation.x = 0.14;
      this.hairTrailingGroup.add(braid);
    } else if (style === 'coque-cientista') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), this.hairMat);
      bun.position.set(0, 0.082, -0.11);
      this.hairGroup.add(bun);
    }
  }

  private rebuildBeard(style: BeardStyleId): void {
    this.clearDynamicGroup(this.beardGroup);
    if (style === 'nenhuma') return;

    if (style === 'bigode-tatico') {
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.018), this.hairMat);
      stache.position.set(0, -0.026, 0.098);
      this.beardGroup.add(stache);
      return;
    }

    if (style === 'cavanhaque') {
      const goatee = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.052, 0.032), this.hairMat);
      goatee.position.set(0, -0.062, 0.086);
      this.beardGroup.add(goatee);
      return;
    }

    const thickness = style === 'barba-completa' ? 1.15 : 0.72;
    const jawBeard = new THREE.Mesh(
      new THREE.BoxGeometry(0.122, 0.068 * thickness, 0.095),
      this.hairMat,
    );
    jawBeard.position.set(0, -0.058, 0.046);
    this.beardGroup.add(jawBeard);
  }

  private rebuildHelmet(helmetId: HelmetId, visorClosed: boolean): void {
    this.clearDynamicGroup(this.helmetGroup, this.glassVisorMesh);
    this.glassVisorMesh.visible = false;
    this.hairGroup.visible = helmetId === 'none' || helmetId === 'open-visor' || helmetId === 'tactical-hood';

    if (helmetId === 'none') return;

    if (helmetId === 'open-visor') {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.118, 0.016, 8, 20),
        this.metalArmorMat,
      );
      rim.rotation.x = Math.PI * 0.42;
      rim.position.set(0, 0.03, 0.01);
      this.helmetGroup.add(rim);
      this.glassVisorMesh.visible = visorClosed;
      return;
    }

    if (helmetId === 'eva-sealed') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 20, 16),
        this.metalArmorMat,
      );
      dome.scale.set(0.95, 1.04, 1.0);
      dome.position.set(0, 0.018, 0.0);
      // Parte traseira/superior opaca, visor frontal transparente
      const rearShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.148, 20, 16, Math.PI * 0.38, Math.PI * 1.24, 0, Math.PI),
        this.metalArmorMat,
      );
      rearShell.position.set(0, 0.018, 0.0);
      this.helmetGroup.add(rearShell);
      const collarSeal = new THREE.Mesh(
        new THREE.TorusGeometry(0.116, 0.022, 8, 22),
        this.accentMat,
      );
      collarSeal.rotation.x = Math.PI / 2;
      collarSeal.position.set(0, -0.095, 0.0);
      this.helmetGroup.add(collarSeal);
      this.glassVisorMesh.visible = visorClosed;
      // Mantém referência de geometria limpa
      dome.geometry.dispose();
      return;
    }

    if (helmetId === 'tactical-hood') {
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.142, 18, 14, Math.PI * 0.3, Math.PI * 1.4, 0, Math.PI * 0.88),
        this.clothMat,
      );
      hood.position.set(0, 0.026, -0.01);
      hood.castShadow = true;
      this.helmetGroup.add(hood);
      return;
    }

    if (helmetId === 'knight-sallet') {
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.142, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.68),
        this.metalArmorMat,
      );
      helm.position.set(0, 0.032, -0.01);
      helm.castShadow = true;
      this.helmetGroup.add(helm);
      const visorSlit = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.016, 0.04),
        this.accentMat,
      );
      visorSlit.position.set(0, 0.028, 0.125);
      this.helmetGroup.add(visorSlit);
    }
  }

  private rebuildWeapon(weaponId: WeaponToolId): void {
    this.clearDynamicGroup(this.weaponMount);

    if (weaponId === 'multi-tool') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, 0.21), this.metalArmorMat);
      body.position.set(0, 0, 0.08);
      this.weaponMount.add(body);
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.07, 10), this.accentMat);
      emitter.rotation.x = Math.PI / 2;
      emitter.position.set(0, 0.008, 0.2);
      this.weaponMount.add(emitter);
      return;
    }

    if (weaponId === 'plasma-carbine') {
      const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.085, 0.48), this.metalArmorMat);
      rifle.position.set(0, 0.01, 0.18);
      this.weaponMount.add(rifle);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.36), this.accentMat);
      rail.position.set(0, 0.055, 0.24);
      this.weaponMount.add(rail);
      return;
    }

    if (weaponId === 'tempered-blade') {
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.16, 8), this.leatherMat);
      hilt.rotation.x = Math.PI / 2;
      this.weaponMount.add(hilt);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.024, 0.022), this.metalArmorMat);
      guard.position.set(0, 0, 0.08);
      this.weaponMount.add(guard);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.044, 0.68), this.metalArmorMat);
      blade.position.set(0, 0, 0.43);
      blade.castShadow = true;
      this.weaponMount.add(blade);
      return;
    }

    // arc-lance
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.92, 8), this.metalArmorMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0, 0.3);
    this.weaponMount.add(shaft);
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.18, 6), this.accentMat);
    spearTip.rotation.x = Math.PI / 2;
    spearTip.position.set(0, 0, 0.82);
    this.weaponMount.add(spearTip);
  }

  private applyAccessoryVisibility(accessory: AccessoryId): void {
    const exoTheme = EXO_FORM_ACCENTS[this.activeForm];
    this.capeRoot.visible = accessory === 'fur-mantle' || this.profile.equipment.outfitId === 'crimson-mantle';
    this.jetpackGroup.visible = accessory === 'exo-jetpack' || accessory === 'none';
    this.wingsGroup.visible = accessory === 'flight-wings' || exoTheme.wings;
    this.scannerRigGroup.visible = accessory === 'scanner-rig' || this.profile.classId === 'scientist' || this.profile.classId === 'planetary-scout';
  }

  public applyProfile(profile: CharacterProfile): void {
    this.profile = profile;
    const { appearance, equipment } = profile;
    const { body, face, skin, eyes, hair, gender } = appearance;

    // Materiais & Cores
    this.skinMat.color.setHex(parseColor(skin.toneHex, 0xd8a382));
    this.skinMat.roughness = clamp(0.5 + skin.weathering * 0.26, 0.42, 0.82);

    this.irisMat.color.setHex(parseColor(eyes.colorHex, 0x3b82f6));
    this.irisMat.emissive.setHex(parseColor(eyes.colorHex, 0x3b82f6));
    this.irisMat.emissiveIntensity = clamp(eyes.irisIntensity * 0.16, 0.04, 0.38);

    this.hairMat.color.setHex(parseColor(hair.colorHex, 0x2c2018));
    this.metalArmorMat.color.setHex(parseColor(equipment.armorTintHex, 0x475569));
    this.clothMat.color.setHex(parseColor(equipment.clothTintHex, 0x1e293b));
    this.accentMat.color.setHex(parseColor(equipment.accentHex, 0x38bdf8));
    this.accentMat.emissive.setHex(parseColor(equipment.accentHex, 0x38bdf8));

    // Proporções corporais & silhueta masculina/feminina realista
    const heightScale = clamp(body.heightMeters / 1.78, 0.88, 1.12);
    this.root.scale.set(heightScale, heightScale, heightScale);

    const genderShoulder = gender === 'feminino' ? 0.91 : 1.04;
    const genderHip = gender === 'feminino' ? 1.07 : 0.96;
    const buildFactor = body.build === 'robusto' ? 1.12 : body.build === 'esguio' ? 0.9 : 1.0;

    this.chestGroup.scale.set(
      clamp(body.shoulderScale * genderShoulder * buildFactor, 0.82, 1.25),
      1,
      clamp(body.torsoScale * buildFactor, 0.82, 1.22),
    );
    this.pelvisMesh.scale.set(0.85 * genderHip * buildFactor, 1, 0.78 * buildFactor);
    this.shoulderL.scale.setScalar(clamp(body.limbScale, 0.86, 1.18));
    this.shoulderR.scale.setScalar(clamp(body.limbScale, 0.86, 1.18));
    this.hipL.scale.setScalar(clamp(body.limbScale * 0.98, 0.86, 1.18));
    this.hipR.scale.setScalar(clamp(body.limbScale * 0.98, 0.86, 1.18));

    // Morfologia facial detalhada
    const shapeJawMult = face.shape === 'quadrado' ? 1.16 : face.shape === 'coracao' ? 0.82 : face.shape === 'angular' ? 0.96 : 1.0;
    this.jawMesh.scale.set(
      clamp((1 + face.jawWidth * 0.24) * shapeJawMult, 0.72, 1.32),
      clamp(1 + face.foreheadHeight * 0.08, 0.86, 1.14),
      1,
    );
    this.chinMesh.position.y = -0.074 - face.chinLength * 0.016;
    const cheekScale = clamp(1 + face.cheekboneProminence * 0.25, 0.74, 1.32);
    this.cheekLMesh.scale.setScalar(cheekScale);
    this.cheekRMesh.scale.setScalar(cheekScale);
    this.noseBridgeMesh.scale.set(
      clamp(1 + face.noseWidth * 0.28, 0.7, 1.35),
      1,
      clamp(1 + face.noseBridge * 0.25, 0.75, 1.3),
    );
    this.noseTipMesh.scale.set(clamp(1 + face.noseWidth * 0.3, 0.72, 1.38), 1, 1);
    this.mouthMesh.scale.set(clamp(1 + face.mouthWidth * 0.25, 0.75, 1.32), 1, 1);

    const eyeScale = clamp(face.eyeSize * eyes.size, 0.82, 1.24);
    this.irisLMesh.scale.setScalar(eyeScale);
    this.irisRMesh.scale.setScalar(eyeScale);
    this.browLMesh.rotation.z = face.browTilt * 0.22;
    this.browRMesh.rotation.z = -face.browTilt * 0.22;

    // Marca facial
    this.facialMarkMesh.visible = skin.facialMark !== 'nenhuma' || skin.scars > 0.35;
    if (skin.facialMark === 'implante-neural') {
      this.facialMarkMesh.material = this.accentMat;
      this.facialMarkMesh.position.set(0.052, 0.025, 0.086);
    } else if (skin.facialMark === 'pintura-tatica') {
      this.facialMarkMesh.material = this.accentMat;
      this.facialMarkMesh.position.set(0, -0.015, 0.095);
    } else {
      this.facialMarkMesh.material = this.lipMat;
      this.facialMarkMesh.position.set(0.042, 0.025, 0.096);
    }

    // Armadura visível segundo traje
    const showHeavyArmor =
      equipment.outfitId === 'weathered-plate' ||
      equipment.outfitId === 'mercenary-exo' ||
      equipment.outfitId === 'crimson-mantle';
    this.chestPlateGroup.visible = showHeavyArmor || equipment.suitEnvId !== 'standard-hybrid';
    this.shoulderPauldronL.visible = showHeavyArmor;
    this.shoulderPauldronR.visible = showHeavyArmor;
    this.envPackGroup.visible = equipment.suitEnvId !== 'standard-hybrid' || equipment.accessoryId === 'exo-jetpack';

    this.rebuildHair(hair.style, hair.density);
    this.rebuildBeard(hair.beardStyle);
    this.rebuildHelmet(equipment.helmetId, equipment.visorClosed);
    this.rebuildWeapon(equipment.weaponToolId);
    this.applyAccessoryVisibility(equipment.accessoryId);

    if (profile.customGltfUrl && !this.customGltfRoot) {
      void this.loadCustomGltf(profile.customGltfUrl);
    }
  }

  /** Carrega opcionalmente um modelo humano externo GLTF/GLB mantendo o esqueleto procedural como fallback seguro. */
  public async loadCustomGltf(url: string): Promise<boolean> {
    if (!url || typeof window === 'undefined') return false;
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      if (this.disposed) return false;
      if (this.customGltfRoot) {
        this.root.remove(this.customGltfRoot);
      }
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.1) {
        const targetHeight = this.profile.appearance.body.heightMeters;
        const scale = targetHeight / size.y;
        model.scale.setScalar(scale);
        model.position.y = -box.min.y * scale;
      }
      model.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      this.pelvisPivot.visible = false;
      this.customGltfRoot = model;
      this.root.add(model);
      return true;
    } catch {
      this.pelvisPivot.visible = true;
      return false;
    }
  }

  public setForm(formId: OrganicFormId): void {
    this.activeForm = formId;
    const t = EXO_FORM_ACCENTS[formId];
    this.accentMat.color.setHex(t.accent);
    this.accentMat.emissive.setHex(t.accent);
    this.accentMat.emissiveIntensity = t.visorGlow;
    this.applyAccessoryVisibility(this.profile.equipment.accessoryId);
  }

  public getForm(): OrganicFormId {
    return this.activeForm;
  }

  public getAnimState(): HumanAnimState {
    return this.animState;
  }

  public getProfile(): CharacterProfile {
    return this.profile;
  }

  public getBeamWorldOrigin(target: THREE.Vector3): THREE.Vector3 {
    this.visorBeamOrigin.getWorldPosition(target);
    return target;
  }

  public resolveAnimState(input: HumanMotionInput, dt: number): HumanAnimState {
    if (input.overrideState) {
      this.animState = input.overrideState;
      return this.animState;
    }
    if (input.forcedAction) {
      this.animState = input.forcedAction;
      return this.animState;
    }

    const grounded = input.grounded ?? true;
    const vy = input.verticalVelocity ?? 0;

    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
    }
    if (!this.wasGrounded && grounded && vy < -2.4) {
      this.landTimer = 0.22;
    }
    this.wasGrounded = grounded;

    if (input.isSwimming) {
      this.animState = input.lowGravity ? 'low_grav_swim' : 'swim';
      return this.animState;
    }
    if (input.isClimbing) {
      this.animState = 'climb';
      return this.animState;
    }
    if (!grounded) {
      this.animState = vy > 1.2 || input.isJetpacking ? 'jump' : 'fall';
      return this.animState;
    }
    if (this.landTimer > 0 && input.speed < 2.2) {
      this.animState = 'land';
      return this.animState;
    }
    if (input.isCrouching) {
      this.animState = 'crouch';
      return this.animState;
    }
    if (input.speed > 5.4) {
      this.animState = 'run';
      return this.animState;
    }
    if (input.speed > 0.25) {
      this.animState = 'walk';
      return this.animState;
    }
    this.animState = 'idle';
    return this.animState;
  }

  public update(
    dt: number,
    inputOrSpeed: HumanMotionInput | number,
    legacyJetpackingOrElapsed: boolean | number = false,
    legacyElapsed = 0,
  ): void {
    const legacyJetpacking = typeof legacyJetpackingOrElapsed === 'boolean' ? legacyJetpackingOrElapsed : false;
    const input: HumanMotionInput =
      typeof inputOrSpeed === 'number'
        ? {
            speed: inputOrSpeed,
            isJetpacking: legacyJetpacking,
            grounded: !legacyJetpacking,
          }
        : inputOrSpeed;
    const elapsed =
      typeof legacyJetpackingOrElapsed === 'number'
        ? legacyJetpackingOrElapsed
        : typeof inputOrSpeed === 'number'
          ? legacyElapsed
          : legacyElapsed || performance.now() * 0.001;

    const safeDt = clamp(dt, 0.001, 0.05);
    const state = this.resolveAnimState(input, safeDt);
    const blend = 1 - Math.exp(-12 * safeDt);

    // Piscar natural dos olhos
    this.blinkTimer -= safeDt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.11 : 2.2 + Math.abs(Math.sin(elapsed * 1.7)) * 2.8;
    }
    const lidRotX = this.isBlinking ? 0.12 : -0.65;
    this.eyelidLMesh.rotation.x = lidRotX;
    this.eyelidRMesh.rotation.x = lidRotX;

    // Alvos de animação articular
    let pelvisY = 0.94;
    let pelvisRotX = 0;
    let spineRotX = 0;
    let spineRotY = 0;
    let legSwing = 0;
    let kneeLRot = 0.05;
    let kneeRRot = 0.05;
    let armSwingL = 0;
    let armSwingR = 0;
    let elbowLRot = -0.18;
    let elbowRRot = -0.18;
    let shoulderAbduct = 0.09;
    let headPitch = 0;
    let headYaw = 0;

    if (state === 'walk' || state === 'run') {
      const isRun = state === 'run';
      this.gaitPhase += safeDt * (isRun ? 9.6 : 6.2 + input.speed * 0.65);
      const amp = isRun ? 0.72 : 0.44;
      legSwing = Math.sin(this.gaitPhase) * amp;
      kneeLRot = Math.max(0.06, Math.sin(this.gaitPhase + 0.6) * (isRun ? 0.95 : 0.55));
      kneeRRot = Math.max(0.06, Math.sin(-this.gaitPhase + 0.6) * (isRun ? 0.95 : 0.55));
      armSwingL = -legSwing * 0.85;
      armSwingR = legSwing * 0.85;
      elbowLRot = isRun ? -1.15 : -0.45;
      elbowRRot = isRun ? -1.15 : -0.45;
      pelvisY = 0.94 - Math.abs(Math.sin(this.gaitPhase)) * (isRun ? 0.055 : 0.025);
      spineRotX = isRun ? 0.2 : 0.07;
      spineRotY = Math.sin(this.gaitPhase) * 0.07;
    } else if (state === 'jump' || state === 'fall') {
      const upPhase = state === 'jump';
      pelvisY = 0.97;
      spineRotX = upPhase ? -0.06 : 0.14;
      legSwing = upPhase ? -0.35 : -0.18;
      kneeLRot = upPhase ? 0.85 : 0.48;
      kneeRRot = upPhase ? 0.35 : 0.62;
      armSwingL = upPhase ? -0.95 : -1.45;
      armSwingR = upPhase ? -0.75 : -1.45;
      shoulderAbduct = 0.38;
    } else if (state === 'land') {
      pelvisY = 0.76;
      spineRotX = 0.28;
      legSwing = -0.38;
      kneeLRot = 0.95;
      kneeRRot = 0.95;
      armSwingL = 0.35;
      armSwingR = 0.35;
    } else if (state === 'crouch') {
      pelvisY = 0.68;
      spineRotX = 0.32;
      if (input.speed > 0.25) {
        this.gaitPhase += safeDt * 5.2;
        legSwing = Math.sin(this.gaitPhase) * 0.34 - 0.35;
      } else {
        legSwing = -0.42;
      }
      kneeLRot = 1.05;
      kneeRRot = 1.05;
      elbowLRot = -0.75;
      elbowRRot = -0.75;
    } else if (state === 'climb') {
      this.gaitPhase += safeDt * 6.8;
      const wave = Math.sin(this.gaitPhase);
      pelvisY = 0.9;
      spineRotX = 0.18;
      armSwingL = -1.65 + wave * 0.52;
      armSwingR = -1.65 - wave * 0.52;
      legSwing = -0.45 - wave * 0.35;
      kneeLRot = 0.8 + wave * 0.25;
      kneeRRot = 0.8 - wave * 0.25;
    } else if (state === 'swim' || state === 'low_grav_swim') {
      const rate = state === 'low_grav_swim' ? 2.8 : 5.2;
      this.gaitPhase += safeDt * rate;
      pelvisRotX = 1.18;
      pelvisY = 0.75 + Math.sin(elapsed * 2.2) * 0.06;
      legSwing = Math.sin(this.gaitPhase) * 0.42;
      armSwingL = -1.35 + Math.cos(this.gaitPhase) * 0.65;
      armSwingR = -1.35 - Math.cos(this.gaitPhase) * 0.65;
      headPitch = -0.68;
    } else if (state === 'combat') {
      this.gaitPhase += safeDt * 8.5;
      const strike = Math.sin(this.gaitPhase);
      pelvisY = 0.88;
      spineRotX = 0.16;
      spineRotY = -0.3 + strike * 0.22;
      legSwing = -0.22;
      kneeLRot = 0.36;
      kneeRRot = 0.42;
      armSwingR = -1.15 + strike * 0.65;
      elbowRRot = -0.35;
      armSwingL = -0.55;
      elbowLRot = -0.95;
    } else if (state === 'mine' || state === 'build') {
      this.gaitPhase += safeDt * 7.4;
      spineRotX = 0.14;
      armSwingR = -1.05 + Math.sin(this.gaitPhase) * 0.2;
      elbowRRot = -0.48;
      armSwingL = -0.62;
      elbowLRot = -0.82;
    } else if (state === 'pilot') {
      pelvisY = 0.62;
      spineRotX = -0.08;
      legSwing = -1.28;
      kneeLRot = 1.25;
      kneeRRot = 1.25;
      armSwingL = -0.85;
      armSwingR = -0.85;
      elbowLRot = -0.65;
      elbowRRot = -0.65;
    } else if (state === 'hit_react') {
      pelvisY = 0.89;
      spineRotX = -0.36;
      headPitch = -0.3;
      armSwingL = 0.45;
      armSwingR = 0.45;
      shoulderAbduct = 0.42;
    } else if (state === 'die') {
      pelvisY = 0.22;
      pelvisRotX = -Math.PI * 0.48;
      spineRotX = 0.18;
      armSwingL = 0.25;
      armSwingR = -0.15;
      shoulderAbduct = 0.55;
    } else {
      // idle natural com respiração sutil e inspeção
      pelvisY = 0.94 + Math.sin(elapsed * 2.1) * 0.008;
      spineRotX = Math.sin(elapsed * 2.1) * 0.016;
      headYaw = Math.sin(elapsed * 0.85) * 0.16;
      headPitch = Math.sin(elapsed * 1.1) * 0.04;
      elbowLRot = -0.22;
      elbowRRot = -0.22;
    }

    // Damping suave nas articulações
    this.pelvisPivot.position.y = THREE.MathUtils.lerp(this.pelvisPivot.position.y, pelvisY, blend);
    this.pelvisPivot.rotation.x = THREE.MathUtils.lerp(this.pelvisPivot.rotation.x, pelvisRotX, blend);
    this.spineLower.rotation.x = THREE.MathUtils.lerp(this.spineLower.rotation.x, spineRotX, blend);
    this.spineLower.rotation.y = THREE.MathUtils.lerp(this.spineLower.rotation.y, spineRotY, blend);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, headPitch, blend);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, headYaw, blend);

    this.hipL.rotation.x = THREE.MathUtils.lerp(this.hipL.rotation.x, legSwing, blend);
    this.hipR.rotation.x = THREE.MathUtils.lerp(this.hipR.rotation.x, state === 'combat' || state === 'crouch' || state === 'pilot' ? legSwing : -legSwing, blend);
    this.kneeL.rotation.x = THREE.MathUtils.lerp(this.kneeL.rotation.x, kneeLRot, blend);
    this.kneeR.rotation.x = THREE.MathUtils.lerp(this.kneeR.rotation.x, kneeRRot, blend);

    this.shoulderL.rotation.x = THREE.MathUtils.lerp(this.shoulderL.rotation.x, armSwingL, blend);
    this.shoulderR.rotation.x = THREE.MathUtils.lerp(this.shoulderR.rotation.x, armSwingR, blend);
    this.shoulderL.rotation.z = THREE.MathUtils.lerp(this.shoulderL.rotation.z, -shoulderAbduct, blend);
    this.shoulderR.rotation.z = THREE.MathUtils.lerp(this.shoulderR.rotation.z, shoulderAbduct, blend);
    this.forearmL.rotation.x = THREE.MathUtils.lerp(this.forearmL.rotation.x, elbowLRot, blend);
    this.forearmR.rotation.x = THREE.MathUtils.lerp(this.forearmR.rotation.x, elbowRRot, blend);

    // Chamas do Jetpack
    const jetActive = Boolean(input.isJetpacking);
    this.thrusterLeftFlame.visible = jetActive;
    this.thrusterRightFlame.visible = jetActive;
    if (jetActive) {
      const flicker = 0.84 + Math.sin(elapsed * 42) * 0.24;
      this.thrusterLeftFlame.scale.set(1, flicker, 1);
      this.thrusterRightFlame.scale.set(1, flicker, 1);
    }

    // Movimento dinâmico de cabelo e manto conforme velocidade + vento planetário
    const windFactor = (input.windStrength ?? 0.35) + clamp(input.speed * 0.14, 0, 1.35);
    this.hairTrailingGroup.rotation.x = clamp(windFactor * 0.22 + Math.sin(elapsed * 4.2) * 0.08 * windFactor, 0, 0.72);
    this.hairTrailingGroup.rotation.z = Math.cos(elapsed * 3.1) * 0.045 * windFactor;

    for (let i = 0; i < this.capeSegments.length; i++) {
      const seg = this.capeSegments[i];
      const wave = Math.sin(elapsed * (3.6 + windFactor * 1.4) - i * 0.75) * (0.08 + i * 0.055) * windFactor;
      seg.rotation.x = 0.14 * windFactor + wave;
      seg.rotation.z = Math.cos(elapsed * 2.5 - i * 0.6) * 0.03 * windFactor;
    }

    if (this.wingsGroup.visible) {
      this.wingsGroup.rotation.x = jetActive ? Math.sin(elapsed * 8) * 0.16 : Math.sin(elapsed * 2) * 0.04;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pbrTextures?.dispose();
    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.clearDynamicGroup(this.hairGroup, this.hairTrailingGroup);
    this.clearDynamicGroup(this.hairTrailingGroup);
    this.clearDynamicGroup(this.beardGroup);
    this.clearDynamicGroup(this.helmetGroup, this.glassVisorMesh);
    this.clearDynamicGroup(this.weaponMount);
  }
}
