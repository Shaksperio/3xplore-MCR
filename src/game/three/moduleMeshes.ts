import * as THREE from 'three';
import { type ConstructionAssetId, isApprovedAsset } from '../expansion/expandedCatalog';
import { createPortalVortexTexture, createSciFiPanelTexture } from './proceduralTextures';

function mat(color: number, roughness = 0.84, metalness = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  y = h / 2,
  x = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildShelter(): THREE.Group {
  const g = new THREE.Group();
  const stone = mat(0x64748b, 0.92, 0.05);
  const timber = mat(0x7c5338, 0.86, 0.02);
  const roofMat = mat(0x1e3a5f, 0.65, 0.35);
  g.add(box(2.5, 0.22, 2.3, stone, 0.11));
  for (const x of [-0.95, 0.95]) {
    for (const z of [-0.82, 0.82]) {
      g.add(box(0.16, 1.55, 0.16, timber, 0.98, x, z));
    }
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.85, 4), roofMat);
  roof.position.y = 2.1;
  roof.rotation.y = Math.PI / 4;
  roof.scale.z = 0.84;
  roof.castShadow = true;
  g.add(roof);
  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.28, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 }),
  );
  beacon.position.set(0, 1.05, 0.96);
  g.add(beacon);
  return g;
}

function buildWarehouse(): THREE.Group {
  const g = new THREE.Group();
  const panelTex = createSciFiPanelTexture(0x475569, 0x38bdf8);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    map: panelTex ?? undefined,
    roughness: 0.62,
    metalness: 0.35,
  });
  g.add(box(3.2, 1.9, 2.8, wallMat, 0.95));
  g.add(box(3.4, 0.22, 3.0, mat(0x1e293b, 0.45, 0.65), 2.0));
  g.add(box(1.1, 1.4, 0.14, mat(0x38bdf8, 0.3, 0.5), 0.7, 0, 1.44));
  return g;
}

function buildWorkshop(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(2.8, 1.55, 2.4, mat(0xb45309, 0.75, 0.2), 0.78));
  g.add(box(3.0, 0.2, 2.6, mat(0x451a03, 0.82), 1.65));
  g.add(box(1.1, 0.6, 0.9, mat(0x334155, 0.35, 0.7), 0.4, 0.65, 0.25));
  return g;
}

function buildFarmPlot(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(3.0, 0.14, 3.0, mat(0x3f6212, 0.95), 0.07));
  const soil = mat(0x44403c, 0.98);
  for (let i = -1; i <= 1; i++) {
    g.add(box(2.6, 0.08, 0.36, soil, 0.14, 0, i * 0.85));
  }
  const cropMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x3f6212,
    emissiveIntensity: 0.35,
    roughness: 0.6,
  });
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 5), cropMat);
    c.position.set(-0.9 + (i % 3) * 0.9, 0.38, -0.65 + Math.floor(i / 3) * 1.2);
    c.castShadow = true;
    g.add(c);
  }
  return g;
}

function buildWatchtower(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = mat(0x475569, 0.45, 0.65);
  for (const x of [-0.58, 0.58]) {
    for (const z of [-0.58, 0.58]) {
      g.add(box(0.28, 3.2, 0.28, frameMat, 1.6, x, z));
    }
  }
  g.add(box(1.7, 0.22, 1.7, mat(0x1e293b, 0.5, 0.5), 3.3));
  g.add(box(1.3, 0.9, 1.3, mat(0x92400e, 0.75), 3.85));
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.6 }),
  );
  lamp.position.set(0, 4.45, 0);
  lamp.userData.pulseBeacon = true;
  g.add(lamp);
  return g;
}

function buildMarketStall(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.9, 0.16, 1.5, mat(0x78350f), 0.92));
  for (const x of [-0.82, 0.82]) {
    for (const z of [-0.58, 0.58]) {
      g.add(box(0.12, 0.95, 0.12, mat(0x451a03), 0.48, x, z));
    }
  }
  const canopy = box(2.15, 0.1, 1.75, mat(0x0ea5e9, 0.65), 1.55);
  g.add(canopy);
  return g;
}

function buildBridgeSegment(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(4.0, 0.22, 1.5, mat(0x64748b, 0.82, 0.2), 0.35));
  for (const x of [-1.8, 1.8]) {
    for (const z of [-0.6, 0.6]) {
      g.add(box(0.16, 0.75, 0.16, mat(0x334155, 0.5, 0.5), 0.38, x, z));
    }
  }
  return g;
}

function buildRoadSegment(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(4.0, 0.12, 2.0, mat(0x334155, 0.95), 0.06));
  g.add(box(3.6, 0.02, 0.12, mat(0xfbbf24, 0.5), 0.13));
  return g;
}

function buildPortalGate(): THREE.Group {
  const g = new THREE.Group();
  const basalt = mat(0x1e293b, 0.45, 0.68);
  const glyphTrim = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.6,
  });
  g.add(box(4.0, 0.38, 2.3, basalt, 0.19));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.22, 14, 36), basalt);
  ring.position.set(0, 2.2, 0);
  ring.castShadow = true;
  g.add(ring);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.065, 10, 36), glyphTrim);
  innerRing.position.set(0, 2.2, 0);
  innerRing.userData.spinZ = true;
  g.add(innerRing);

  const vortexTex = createPortalVortexTexture(0x22d3ee);
  const eventHorizon = new THREE.Mesh(
    new THREE.CircleGeometry(1.38, 36),
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      map: vortexTex ?? undefined,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  eventHorizon.position.set(0, 2.2, 0);
  eventHorizon.userData.spinVortex = true;
  g.add(eventHorizon);
  return g;
}

function buildSolarArray(): THREE.Group {
  const g = new THREE.Group();
  const metal = mat(0x334155, 0.35, 0.8);
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x0369a1,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.88,
  });
  g.add(box(1.4, 0.2, 1.4, metal, 0.1));
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.3, 10), metal);
  mast.position.y = 0.75;
  mast.castShadow = true;
  g.add(mast);

  const panelWing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.4), panelMat);
  panelWing.position.set(0, 1.45, 0);
  panelWing.rotation.x = 0.45;
  panelWing.castShadow = true;
  g.add(panelWing);
  return g;
}

function buildBioDome(): THREE.Group {
  const g = new THREE.Group();
  const ringBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 2.2, 0.45, 20),
    mat(0x334155, 0.4, 0.7),
  );
  ringBase.position.y = 0.22;
  ringBase.castShadow = true;
  ringBase.receiveShadow = true;
  g.add(ringBase);

  const domeGeo = new THREE.SphereGeometry(1.95, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(domeGeo, glassMat);
  dome.position.y = 0.42;
  dome.renderOrder = 2;
  g.add(dome);

  // Plantas internas iluminadas
  const floraMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x15803d,
    emissiveIntensity: 0.5,
    roughness: 0.65,
  });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const plant = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 6), floraMat);
    plant.position.set(Math.cos(angle) * 0.85, 0.85, Math.sin(angle) * 0.85);
    g.add(plant);
  }
  return g;
}

function buildScannerBeacon(): THREE.Group {
  const g = new THREE.Group();
  const metal = mat(0x475569, 0.3, 0.82);
  g.add(box(1.5, 0.24, 1.5, metal, 0.12));
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 3.6, 8), metal);
  spire.position.y = 1.9;
  spire.castShadow = true;
  g.add(spire);
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.6 }),
  );
  core.position.y = 4.05;
  core.userData.spinPulse = true;
  g.add(core);
  return g;
}

function buildRefinerUnit(): THREE.Group {
  const g = new THREE.Group();
  const hull = mat(0x9a3412, 0.45, 0.6);
  const darkMetal = mat(0x1e293b, 0.35, 0.8);
  g.add(box(1.6, 0.28, 1.6, darkMetal, 0.14));
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 1.1, 12), hull);
  drum.position.y = 0.82;
  drum.castShadow = true;
  g.add(drum);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.06, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.2 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.1;
  g.add(ring);
  return g;
}

function buildLandingPad(): THREE.Group {
  const g = new THREE.Group();
  const padMat = mat(0x1e293b, 0.55, 0.6);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.65, 0.32, 8), padMat);
  base.position.y = 0.16;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.65, 24), trimMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.33;
  g.add(ring);
  return g;
}

const BUILDERS: Record<ConstructionAssetId, () => THREE.Group> = {
  module_shelter_basic: buildShelter,
  module_warehouse: buildWarehouse,
  module_workshop: buildWorkshop,
  module_farm_plot: buildFarmPlot,
  module_watchtower: buildWatchtower,
  module_market_stall: buildMarketStall,
  module_bridge_segment: buildBridgeSegment,
  module_road_segment: buildRoadSegment,
  module_portal_gate: buildPortalGate,
  module_solar_array: buildSolarArray,
  module_bio_dome: buildBioDome,
  module_scanner_beacon: buildScannerBeacon,
  module_refiner_unit: buildRefinerUnit,
  module_landing_pad: buildLandingPad,
};

export interface ModuleColliderSpec {
  shape: 'box' | 'cylinder';
  layer: 'terrain' | 'solidObject';
  halfW?: number;
  halfD?: number;
  radius?: number;
  minYOffset: number;
  maxYOffset: number;
  walkableTop: boolean;
}

const MODULE_COLLIDER_SPECS: Record<ConstructionAssetId, ModuleColliderSpec> = {
  module_shelter_basic: { shape: 'box', layer: 'solidObject', halfW: 1.3, halfD: 1.2, minYOffset: -0.2, maxYOffset: 2.3, walkableTop: true },
  module_warehouse: { shape: 'box', layer: 'solidObject', halfW: 1.7, halfD: 1.5, minYOffset: -0.2, maxYOffset: 2.15, walkableTop: true },
  module_workshop: { shape: 'box', layer: 'solidObject', halfW: 1.5, halfD: 1.3, minYOffset: -0.2, maxYOffset: 1.75, walkableTop: true },
  module_farm_plot: { shape: 'box', layer: 'terrain', halfW: 1.5, halfD: 1.5, minYOffset: -0.2, maxYOffset: 0.16, walkableTop: true },
  module_watchtower: { shape: 'box', layer: 'solidObject', halfW: 0.85, halfD: 0.85, minYOffset: -0.2, maxYOffset: 4.3, walkableTop: true },
  module_market_stall: { shape: 'box', layer: 'solidObject', halfW: 1.05, halfD: 0.85, minYOffset: -0.2, maxYOffset: 1.65, walkableTop: true },
  module_bridge_segment: { shape: 'box', layer: 'terrain', halfW: 2.0, halfD: 0.8, minYOffset: -0.3, maxYOffset: 0.46, walkableTop: true },
  module_road_segment: { shape: 'box', layer: 'terrain', halfW: 2.0, halfD: 1.0, minYOffset: -0.3, maxYOffset: 0.14, walkableTop: true },
  module_portal_gate: { shape: 'box', layer: 'solidObject', halfW: 2.05, halfD: 1.15, minYOffset: -0.2, maxYOffset: 3.9, walkableTop: false },
  module_solar_array: { shape: 'box', layer: 'solidObject', halfW: 1.2, halfD: 0.75, minYOffset: -0.2, maxYOffset: 1.65, walkableTop: false },
  module_bio_dome: { shape: 'cylinder', layer: 'solidObject', radius: 2.2, minYOffset: -0.2, maxYOffset: 2.45, walkableTop: false },
  module_scanner_beacon: { shape: 'cylinder', layer: 'solidObject', radius: 0.82, minYOffset: -0.2, maxYOffset: 4.1, walkableTop: false },
  module_refiner_unit: { shape: 'cylinder', layer: 'solidObject', radius: 0.85, minYOffset: -0.2, maxYOffset: 1.45, walkableTop: true },
  module_landing_pad: { shape: 'cylinder', layer: 'terrain', radius: 2.65, minYOffset: -0.4, maxYOffset: 0.34, walkableTop: true },
};

export function getModuleColliderSpecs(assetId: string): ModuleColliderSpec {
  const id = (isApprovedAsset(assetId) ? assetId : 'module_shelter_basic') as ConstructionAssetId;
  return MODULE_COLLIDER_SPECS[id];
}

export function createApprovedModuleMesh(assetId: string): THREE.Group {
  const id = (isApprovedAsset(assetId) ? assetId : 'module_shelter_basic') as ConstructionAssetId;
  const group = BUILDERS[id]();
  group.userData.assetId = id;
  return group;
}
