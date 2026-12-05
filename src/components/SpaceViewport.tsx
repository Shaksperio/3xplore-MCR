import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  computeCharacterGameplayBonuses,
  type CharacterProfile,
} from '../game/characters/core/characterTypes';
import { createDefaultCharacterProfile } from '../game/characters/creator/characterCreator';
import type {
  AutonomousAstroRecord,
  DeepSpaceCatalogObject,
  DiscoveryEntry,
  NasaSpacecraftProbe,
  PlanetDefinition,
  ReadyConstructionPlacement,
  ResourceId,
  SpaceTrackableTarget,
  SpaceTrackerTelemetry,
  StarSystemDefinition,
} from '../game/expansion/contracts';
import { getOrganicFormDef, type OrganicFormId } from '../game/opening/openingFlow';
import type { GraphicsProfile } from '../game/rendering/cng';
import { daysSinceJ2000, j2000DaysToIsoDate } from '../game/space/keplerianPhysics';
import type { PropulsionMode, SpacecraftSimulationState } from '../game/space/spacecraftPhysics';
import type { SpacecraftState } from '../game/space/spacecraftSystem';
import { cosmicAudio } from '../game/three/audio';
import { HumanCharacterRig, type HumanMotionInput } from '../game/three/humanCharacterRig';
import { buildSpaceFlightScene, type FlightSceneHandle } from '../game/three/flightScene';
import { buildGalaxyMapScene, type GalaxySceneHandle } from '../game/three/galaxyScene';
import {
  buildPlanetScene,
  type BuiltPlanetScene,
  type MinableTargetData,
  type ScannableTargetData,
} from '../game/three/planetSceneBuilder';
import {
  FixedStepAccumulator,
  computeGravityJumpMetrics,
  createPlanetCameraSyncState,
  syncUnifiedPlanetCamera,
} from '../game/world/planetCameraController';

export type ViewportMode = 'planet' | 'flight' | 'galaxy';

export interface TouchControlState {
  moveX: number;
  moveZ: number;
  jetpack: boolean;
}

export interface GalaxyZoomCommand {
  dir: 'in' | 'out' | 'approach';
  nonce: number;
}

export interface SpaceViewportProps {
  mode: ViewportMode;
  activePlanet: PlanetDefinition;
  activeSystem: StarSystemDefinition;
  systems: readonly StarSystemDefinition[];
  galaxyIndex?: number;
  autonomousAstros?: readonly AutonomousAstroRecord[];
  placements: readonly ReadyConstructionPlacement[];
  visorActive: boolean;
  cameraPreset: 'chase' | 'orbit' | 'top';
  cameraPresetTrigger: number;
  galaxyFocusSystemId: string | null;
  galaxyFocusTrigger: number;
  trackedTarget?: SpaceTrackableTarget | null;
  trackingEnabled?: boolean;
  galaxyZoomCommand?: GalaxyZoomCommand | null;
  simTimeSpeedDaysPerSec?: number;
  resetEpochNonce?: number;
  activeFormId: OrganicFormId;
  characterProfile?: CharacterProfile;
  activeAnimAction?: 'combat' | 'mine' | 'build' | 'pilot' | 'hit_react' | 'die' | null;
  dualGravityActive: boolean;
  spacecraft?: SpacecraftState;
  propulsionMode?: PropulsionMode;
  cngProfile: GraphicsProfile;
  softwareRenderer: boolean;
  touchInputRef?: MutableRefObject<TouchControlState>;
  onScanDiscovery: (entry: Omit<DiscoveryEntry, 'scannedAt'>) => void;
  onHarvestResource: (resourceId: ResourceId, amount: number) => void;
  onOpenPortalModal: () => void;
  onBoardSpaceship: () => void;
  onLandOnPlanet: (planet: PlanetDefinition) => void;
  onSelectGalaxyPlanet: (planet: PlanetDefinition) => void;
  onSelectGalaxyAstro?: (astro: AutonomousAstroRecord) => void;
  onSelectSpaceTarget?: (target: SpaceTrackableTarget) => void;
  onSpaceTrackerTelemetry?: (telemetry: SpaceTrackerTelemetry) => void;
  onPlayerMove?: (x: number, z: number, hazardActive: boolean, sheltered: boolean, nearShip: boolean) => void;
  onFlightTelemetry?: (nearestPlanet: PlanetDefinition | null, nearestDist: number, speed: number) => void;
  onFlightSimTelemetry?: (sim: SpacecraftSimulationState) => void;
  onPerformanceSample?: (fps: number, frameTimeMs: number) => void;
  onToggleVisor?: () => void;
  onToggleMap?: () => void;
  onToggleHud?: () => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _quatTilt = new THREE.Quaternion();
const _quatYaw = new THREE.Quaternion();
const _quatTarget = new THREE.Quaternion();
const _pointer = new THREE.Vector2();
const _humanMotionScratch: HumanMotionInput = { speed: 0 };

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function computePlanetFogDensity(planet: PlanetDefinition): number {
  const pressureBar = planet.atmosphere?.pressureBar ?? 1.0;
  if (pressureBar < 0.02) return 0.00045;
  if (planet.physical?.isGasGiant) return 0.0075;
  return THREE.MathUtils.clamp(0.0018 + Math.log1p(pressureBar * 1.4) * 0.0032, 0.0018, 0.0085);
}

export function SpaceViewport({
  mode,
  activePlanet,
  activeSystem,
  systems,
  galaxyIndex = 0,
  autonomousAstros = [],
  placements,
  visorActive,
  cameraPreset,
  cameraPresetTrigger,
  galaxyFocusSystemId,
  galaxyFocusTrigger,
  trackedTarget = null,
  trackingEnabled = true,
  galaxyZoomCommand = null,
  simTimeSpeedDaysPerSec = 1,
  resetEpochNonce = 0,
  activeFormId,
  characterProfile,
  activeAnimAction = null,
  dualGravityActive,
  spacecraft,
  propulsionMode = 'chemical',
  cngProfile,
  softwareRenderer,
  touchInputRef,
  onScanDiscovery,
  onHarvestResource,
  onOpenPortalModal,
  onBoardSpaceship,
  onLandOnPlanet,
  onSelectGalaxyPlanet,
  onSelectGalaxyAstro,
  onSelectSpaceTarget,
  onSpaceTrackerTelemetry,
  onPlayerMove,
  onFlightTelemetry,
  onFlightSimTelemetry,
  onPerformanceSample,
  onToggleVisor,
  onToggleMap,
  onToggleHud,
}: SpaceViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const simDaysJ2000Ref = useRef<number>(daysSinceJ2000(Date.now()));
  const lastAudioAlertAtRef = useRef<{ thermal: number; impact: number; boom: boolean }>({
    thermal: 0,
    impact: 0,
    boom: false,
  });

  const propsRef = useRef({
    mode,
    activePlanet,
    activeSystem,
    galaxyIndex,
    placements,
    visorActive,
    cameraPreset,
    trackedTarget,
    trackingEnabled,
    simTimeSpeedDaysPerSec,
    activeFormId,
    characterProfile,
    activeAnimAction,
    dualGravityActive,
    spacecraft,
    propulsionMode,
    cngProfile,
    softwareRenderer,
    touchInputRef,
    onScanDiscovery,
    onHarvestResource,
    onOpenPortalModal,
    onBoardSpaceship,
    onLandOnPlanet,
    onSelectGalaxyPlanet,
    onSelectGalaxyAstro,
    onSelectSpaceTarget,
    onSpaceTrackerTelemetry,
    onPlayerMove,
    onFlightTelemetry,
    onFlightSimTelemetry,
    onPerformanceSample,
    onToggleVisor,
    onToggleMap,
    onToggleHud,
  });
  propsRef.current = {
    mode,
    activePlanet,
    activeSystem,
    galaxyIndex,
    placements,
    visorActive,
    cameraPreset,
    trackedTarget,
    trackingEnabled,
    simTimeSpeedDaysPerSec,
    activeFormId,
    characterProfile,
    activeAnimAction,
    dualGravityActive,
    spacecraft,
    propulsionMode,
    cngProfile,
    softwareRenderer,
    touchInputRef,
    onScanDiscovery,
    onHarvestResource,
    onOpenPortalModal,
    onBoardSpaceship,
    onLandOnPlanet,
    onSelectGalaxyPlanet,
    onSelectGalaxyAstro,
    onSelectSpaceTarget,
    onSpaceTrackerTelemetry,
    onPlayerMove,
    onFlightTelemetry,
    onFlightSimTelemetry,
    onPerformanceSample,
    onToggleVisor,
    onToggleMap,
    onToggleHud,
  };

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const bloomPassRef = useRef<UnrealBloomPass | null>(null);
  const bokehPassRef = useRef<BokehPass | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const sceneCacheRef = useRef<Map<string, BuiltPlanetScene>>(new Map());
  const activeSceneRef = useRef<BuiltPlanetScene | null>(null);
  const planetGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const galaxyHandleRef = useRef<GalaxySceneHandle | null>(null);
  const galaxyDirtyRef = useRef(false);
  const lastGalaxyRebuildAtRef = useRef(0);
  const flightHandleRef = useRef<FlightSceneHandle | null>(null);
  const humanRigRef = useRef<HumanCharacterRig | null>(null);
  const isCrouchingRef = useRef(false);
  const actionPulseRef = useRef<{ action: 'mine' | 'build' | 'combat' | null; timer: number }>({
    action: null,
    timer: 0,
  });
  const fixedStepAccRef = useRef(new FixedStepAccumulator());
  const planetCamSyncRef = useRef(createPlanetCameraSyncState());
  const suppressTransitionTargetIdRef = useRef<string | null>(null);
  const lastTrackedPosRef = useRef<{ valid: boolean; pos: THREE.Vector3 }>({
    valid: false,
    pos: new THREE.Vector3(),
  });
  const galaxyCameraTransitionRef = useRef<{
    active: boolean;
    camPos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    camPos: new THREE.Vector3(0, 34, 52),
    target: new THREE.Vector3(0, 0, -6),
  });
  const playerPosRef = useRef({
    x: activePlanet.spawn.x,
    y: 0,
    z: activePlanet.spawn.z,
    vy: 0,
    yaw: Math.PI,
    grounded: true,
    wasJumpDown: false,
    queuedJump: false,
    surfaceNormalX: 0,
    surfaceNormalY: 1,
    surfaceNormalZ: 0,
  });

  // Efeito principal: cria WebGLRenderer, RoomEnvironment, luzes, TomasMorphRig e loop
  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = propsRef.current.softwareRenderer;
    const renderer = new THREE.WebGLRenderer({
      antialias: isSoftwareGl ? false : cngProfile.antialias,
      powerPreference: 'high-performance',
    });
    rendererRef.current = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, cngProfile.pixelRatioCap),
    );
    renderer.shadowMap.enabled = !isSoftwareGl && cngProfile.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      55,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      2400,
    );
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = false;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 160;
    controls.minDistance = 3.2;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.addEventListener('start', () => {
      planetCamSyncRef.current.presetTransitionActive = false;
      galaxyCameraTransitionRef.current.active = false;
    });

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const keyLight = new THREE.DirectionalLight(0xfff4d2, 2.2);
    keyLight.position.set(28, 44, 24);
    keyLight.castShadow = !isSoftwareGl && cngProfile.shadows;
    const shadowRes = !isSoftwareGl ? cngProfile.shadowMapSize : 1024;
    keyLight.shadow.mapSize.width = shadowRes;
    keyLight.shadow.mapSize.height = shadowRes;
    keyLight.shadow.camera.left = -38;
    keyLight.shadow.camera.right = 38;
    keyLight.shadow.camera.top = 38;
    keyLight.shadow.camera.bottom = -38;
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.018;
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-24, 18, -30);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // EffectComposer AAA (RenderPass + UnrealBloomPass + BokehPass opcional + OutputPass)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, mount.clientWidth), Math.max(1, mount.clientHeight)),
      cngProfile.bloomStrength,
      0.42,
      0.88,
    );
    bloomPass.enabled = !isSoftwareGl && cngProfile.bloomEnabled;
    composer.addPass(bloomPass);
    bloomPassRef.current = bloomPass;

    const bokehPass = new BokehPass(scene, camera, {
      focus: 8.5,
      aperture: 0.00018,
      maxblur: 0.0045,
    });
    bokehPass.enabled = !isSoftwareGl && cngProfile.dofEnabled;
    composer.addPass(bokehPass);
    bokehPassRef.current = bokehPass;

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
    composerRef.current = composer;

    // Container para cenas planetárias
    const planetRootContainer = new THREE.Group();
    planetRootContainer.name = 'PlanetWorldsContainer';
    scene.add(planetRootContainer);
    planetGroupRef.current = planetRootContainer;

    // Rig Humano Articulado Realista (substitui modelo felino antigo)
    const humanRig = new HumanCharacterRig(
      propsRef.current.characterProfile ?? createDefaultCharacterProfile(),
    );
    humanRig.setForm(propsRef.current.activeFormId);
    planetRootContainer.add(humanRig.root);
    humanRigRef.current = humanRig;

    // Lanterna / Visor luminoso para exploração noturna
    const visorLantern = new THREE.PointLight(0xbae6fd, 0.0, 18, 1.4);
    visorLantern.position.set(0, 0.08, 0.25);
    humanRig.headGroup.add(visorLantern);

    // Raio Multi-Tool / Scanner
    const beamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
    ]);
    const beamMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
    const beamLine = new THREE.Line(beamGeo, beamMat);
    beamLine.visible = false;
    planetRootContainer.add(beamLine);
    let beamTimer = 0;

    // Onda expansiva 3D de Sonar / Mineração
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pulseRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.92, 32), pulseRingMat);
    pulseRingMesh.rotation.x = -Math.PI / 2;
    pulseRingMesh.visible = false;
    planetRootContainer.add(pulseRingMesh);
    let pulseTimer = 0;

    const triggerPulseWave = (x: number, y: number, z: number, colorHex: number) => {
      pulseRingMesh.position.set(x, y + 0.12, z);
      pulseRingMesh.scale.setScalar(0.5);
      pulseRingMat.color.setHex(colorHex);
      pulseRingMat.opacity = 0.9;
      pulseRingMesh.visible = true;
      pulseTimer = 0.55;
    };

    // Mapa Galáctico 3D
    const galaxyHandle = buildGalaxyMapScene(
      systems,
      activePlanet.id,
      autonomousAstros,
      activeSystem.id,
      galaxyIndex,
    );
    galaxyHandle.root.visible = false;
    scene.add(galaxyHandle.root);
    galaxyHandleRef.current = galaxyHandle;

    // Voo Espacial Orbital
    const flightHandle = buildSpaceFlightScene(
      propsRef.current.activeSystem,
      propsRef.current.spacecraft,
    );
    flightHandle.root.visible = false;
    scene.add(flightHandle.root);
    flightHandleRef.current = flightHandle;

    // Planeta inicial
    const initialBuilt = buildPlanetScene(activePlanet, propsRef.current.cngProfile);
    initialBuilt.syncPlacements(placements);
    sceneCacheRef.current.set(activePlanet.id, initialBuilt);
    planetRootContainer.add(initialBuilt.root);
    activeSceneRef.current = initialBuilt;
    scene.background = new THREE.Color(activePlanet.palette.skyHorizon);
    scene.fog = new THREE.FogExp2(activePlanet.palette.fogColor, computePlanetFogDensity(activePlanet));

    const spawnGroundY = initialBuilt.heightAt(activePlanet.spawn.x, activePlanet.spawn.z);
    playerPosRef.current = {
      x: activePlanet.spawn.x,
      y: spawnGroundY,
      z: activePlanet.spawn.z,
      vy: 0,
      yaw: Math.PI,
      grounded: true,
      wasJumpDown: false,
      queuedJump: false,
      surfaceNormalX: 0,
      surfaceNormalY: 1,
      surfaceNormalZ: 0,
    };
    humanRig.root.position.set(activePlanet.spawn.x, spawnGroundY, activePlanet.spawn.z);
    humanRig.root.rotation.y = Math.PI;
    camera.position.set(activePlanet.spawn.x + 2.1, spawnGroundY + 2.8, activePlanet.spawn.z + 6.4);
    planetCamSyncRef.current.initialized = false;
    syncUnifiedPlanetCamera({
      state: planetCamSyncRef.current,
      camera,
      controls,
      playerPos: playerPosRef.current,
      dt: 1 / 60,
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const keys = new Set<string>();
    const raycaster = new THREE.Raycaster();
    const fireBeamVisual = (targetPos: THREE.Vector3, colorHex: number) => {
      humanRig.getBeamWorldOrigin(_vec3A);
      const posAttr = beamLine.geometry.attributes.position as THREE.BufferAttribute;
      posAttr.setXYZ(0, _vec3A.x, _vec3A.y, _vec3A.z);
      posAttr.setXYZ(1, targetPos.x, targetPos.y + 0.8, targetPos.z);
      posAttr.needsUpdate = true;
      beamMat.color.setHex(colorHex);
      beamLine.visible = true;
      beamTimer = 0.28;
      triggerPulseWave(targetPos.x, targetPos.y, targetPos.z, colorHex);
    };

    function fireNearestMiningBeam() {
      const built = activeSceneRef.current;
      if (!built || propsRef.current.mode !== 'planet') return;
      const p = playerPosRef.current;
      let nearestObj: THREE.Object3D | null = null;
      let nearestDist = 16;
      for (const obj of built.minableMeshes) {
        if (!obj.visible) continue;
        const d = Math.hypot(obj.position.x - p.x, obj.position.z - p.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestObj = obj;
        }
      }
      if (!nearestObj) {
        triggerPulseWave(p.x, p.y, p.z, 0xf97316);
        return;
      }
      const minable = nearestObj.userData.minable as MinableTargetData | undefined;
      if (!minable) return;
      cosmicAudio.playMiningPulse();
      actionPulseRef.current = { action: 'mine', timer: 0.42 };
      fireBeamVisual(nearestObj.position, 0xf97316);
      minable.hp -= 1;
      nearestObj.scale.multiplyScalar(0.86);
      const cid = targetColliderIdFromObj(nearestObj);
      if (cid) {
        built.colliders.setColliderScale(cid, nearestObj.scale.x, nearestObj.scale.y, nearestObj.scale.z);
      }
      if (minable.hp <= 0) {
        nearestObj.visible = false;
        if (cid) {
          built.colliders.markPermanentlyDisabled(cid);
          built.markObjectDepleted(cid);
        }
        propsRef.current.onHarvestResource(minable.resourceId, minable.amount);
      }
    }

    function targetColliderIdFromObj(obj: THREE.Object3D): string | undefined {
      return obj.userData.colliderId as string | undefined;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keys.add(e.code);
      if (e.code === 'KeyV') propsRef.current.onToggleVisor?.();
      if (e.code === 'KeyM') propsRef.current.onToggleMap?.();
      if (e.code === 'KeyH') propsRef.current.onToggleHud?.();
      if (e.code === 'KeyC') isCrouchingRef.current = !isCrouchingRef.current;
      if (e.code === 'KeyF') fireNearestMiningBeam();
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onWindowBlur = () => {
      keys.clear();
      if (propsRef.current.touchInputRef?.current) {
        propsRef.current.touchInputRef.current.moveX = 0;
        propsRef.current.touchInputRef.current.moveZ = 0;
        propsRef.current.touchInputRef.current.jetpack = false;
      }
    };
    const onMineEvent = () => fireNearestMiningBeam();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('tomas:mine', onMineEvent);

    let lastSeekNotifyAt = 0;
    const seekObjectAlongNdc = (ndcX: number, ndcY: number, pullWeight: number, lockAndNotify: boolean) => {
      const gh = galaxyHandleRef.current;
      if (!gh || propsRef.current.mode !== 'galaxy') return;
      _pointer.set(ndcX, ndcY);
      raycaster.setFromCamera(_pointer, camera);
      const found = gh.findNearestObjectAlongRay(raycaster.ray, lockAndNotify ? 0.08 : 0.11);
      if (!found) return;

      const distToFound = controls.target.distanceTo(found.worldPos);
      if (distToFound > 1.2) {
        controls.target.lerp(found.worldPos, THREE.MathUtils.clamp(pullWeight, 0.08, 0.65));
      }
      if (lockAndNotify || distToFound < Math.max(8, found.radius * 3.5)) {
        gh.setTrackedTarget(found.target);
        lastTrackedPosRef.current.pos.copy(found.worldPos);
        lastTrackedPosRef.current.valid = true;
        const now = Date.now();
        if (lockAndNotify || now - lastSeekNotifyAt > 260) {
          lastSeekNotifyAt = now;
          if (!lockAndNotify) {
            suppressTransitionTargetIdRef.current = found.target.id;
          }
          propsRef.current.onSelectSpaceTarget?.(found.target);
          if (found.target.kind === 'planet') {
            propsRef.current.onSelectGalaxyPlanet(found.target.planet);
          } else if (found.target.kind === 'star-system' && found.target.system.planets[0]) {
            propsRef.current.onSelectGalaxyPlanet(found.target.system.planets[0]);
          } else if (found.target.kind === 'astro') {
            propsRef.current.onSelectGalaxyAstro?.(found.target.astro);
          }
        }
      }
    };

    let lastPinchDist: number | null = null;
    const onTouchStartSeek = (e: TouchEvent) => {
      if (propsRef.current.mode !== 'galaxy') return;
      if (e.touches.length === 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        lastPinchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      } else {
        lastPinchDist = null;
      }
    };
    const onTouchMoveSeek = (e: TouchEvent) => {
      if (propsRef.current.mode !== 'galaxy' || e.touches.length !== 2) {
        lastPinchDist = null;
        return;
      }
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const curDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (lastPinchDist !== null) {
        const pinchDelta = curDist - lastPinchDist;
        // Dedos abrindo (zoom-in): guia o alvo diretamente para a estrela/astro sob o ponto médio dos dedos!
        if (pinchDelta > 2.2) {
          const rect = renderer.domElement.getBoundingClientRect();
          const midX = (t0.clientX + t1.clientX) * 0.5;
          const midY = (t0.clientY + t1.clientY) * 0.5;
          const ndcX = ((midX - rect.left) / rect.width) * 2 - 1;
          const ndcY = -((midY - rect.top) / rect.height) * 2 + 1;
          seekObjectAlongNdc(ndcX, ndcY, Math.min(0.42, pinchDelta * 0.011), false);
        }
      }
      lastPinchDist = curDist;
    };
    const onTouchEndSeek = () => {
      lastPinchDist = null;
    };
    const onWheelSeek = (e: WheelEvent) => {
      if (propsRef.current.mode !== 'galaxy') return;
      if (e.deltaY < -4) {
        const rect = renderer.domElement.getBoundingClientRect();
        const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        seekObjectAlongNdc(ndcX, ndcY, 0.24, false);
      }
    };
    renderer.domElement.addEventListener('touchstart', onTouchStartSeek, { passive: true });
    renderer.domElement.addEventListener('touchmove', onTouchMoveSeek, { passive: true });
    renderer.domElement.addEventListener('touchend', onTouchEndSeek, { passive: true });
    renderer.domElement.addEventListener('touchcancel', onTouchEndSeek, { passive: true });
    renderer.domElement.addEventListener('wheel', onWheelSeek, { passive: true });

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      // Ignora arrastes longos de rotação de câmera para não acionar clique acidental
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 12) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);

      if (propsRef.current.mode === 'galaxy') {
        const gh = galaxyHandleRef.current;
        if (!gh) return;
        const hits = raycaster.intersectObjects(gh.clickTargets, false);
        const focusSpaceTarget = (target: SpaceTrackableTarget, worldPos: THREE.Vector3, radius: number) => {
          cosmicAudio.playScanPing();
          gh.setTrackedTarget(target);
          lastTrackedPosRef.current.pos.copy(worldPos);
          lastTrackedPosRef.current.valid = true;
          propsRef.current.onSelectSpaceTarget?.(target);

          const distFactor = Math.max(4.8, Math.min(34, radius * 3.2));
          galaxyCameraTransitionRef.current.target.copy(worldPos);
          galaxyCameraTransitionRef.current.camPos.set(
            worldPos.x,
            worldPos.y + distFactor * 0.55,
            worldPos.z + distFactor,
          );
          galaxyCameraTransitionRef.current.active = true;
        };

        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const nasaProbe = hitObj.userData.nasaProbe as NasaSpacecraftProbe | undefined;
          const planetDef = hitObj.userData.planetDef as PlanetDefinition | undefined;
          const sysDef = hitObj.userData.starSystem as StarSystemDefinition | undefined;
          const astroRec = hitObj.userData.astroRecord as AutonomousAstroRecord | undefined;
          const deepObj = hitObj.userData.deepSpaceObject as DeepSpaceCatalogObject | undefined;
          if (nasaProbe) {
            const ownerSys =
              sysDef ??
              systems.find((s) => s.id === nasaProbe.targetSystemId) ??
              propsRef.current.activeSystem;
            const t: SpaceTrackableTarget = {
              kind: 'probe',
              id: nasaProbe.id,
              probe: nasaProbe,
              system: ownerSys,
            };
            gh.getTrackableWorldPosition(t, _vec3C);
            focusSpaceTarget(t, _vec3C, 1.8);
          } else if (planetDef) {
            const ownerSys =
              sysDef ??
              systems.find((s) => s.id === planetDef.systemId) ??
              propsRef.current.activeSystem;
            const t: SpaceTrackableTarget = {
              kind: 'planet',
              id: planetDef.id,
              planet: planetDef,
              system: ownerSys,
            };
            gh.getTrackableWorldPosition(t, _vec3C);
            propsRef.current.onSelectGalaxyPlanet(planetDef);
            focusSpaceTarget(t, _vec3C, planetDef.isMoon ? 1.5 : 2.2);
          } else if (sysDef) {
            const t: SpaceTrackableTarget = {
              kind: 'star-system',
              id: sysDef.id,
              system: sysDef,
            };
            gh.getTrackableWorldPosition(t, _vec3C);
            if (sysDef.planets[0]) propsRef.current.onSelectGalaxyPlanet(sysDef.planets[0]);
            focusSpaceTarget(t, _vec3C, 4.5);
          } else if (astroRec) {
            const t: SpaceTrackableTarget = {
              kind: 'astro',
              id: astroRec.id,
              astro: astroRec,
            };
            _vec3C.set(astroRec.coordinates.x, astroRec.coordinates.y, astroRec.coordinates.z);
            propsRef.current.onSelectGalaxyAstro?.(astroRec);
            focusSpaceTarget(t, _vec3C, astroRec.kind === 'black-hole' ? 4.8 : 3.5);
          } else if (deepObj) {
            const t: SpaceTrackableTarget = {
              kind: 'deep-star',
              id: deepObj.id,
              deepObject: deepObj,
            };
            _vec3C.set(deepObj.coordinates.x, deepObj.coordinates.y, deepObj.coordinates.z);
            focusSpaceTarget(t, _vec3C, deepObj.visualRadius);
          }
        } else {
          // Fallback de cone espacial para tocar em qualquer estrela distante ou aglomerado
          const rayHit = gh.findNearestObjectAlongRay(raycaster.ray, 0.065);
          if (rayHit) {
            if (rayHit.target.kind === 'planet') {
              propsRef.current.onSelectGalaxyPlanet(rayHit.target.planet);
            } else if (rayHit.target.kind === 'astro') {
              propsRef.current.onSelectGalaxyAstro?.(rayHit.target.astro);
            }
            focusSpaceTarget(rayHit.target, rayHit.worldPos, rayHit.radius);
          }
        }
        return;
      }

      if (propsRef.current.mode === 'flight') {
        const fh = flightHandleRef.current;
        if (!fh) return;
        const hits = raycaster.intersectObjects(fh.planetTargets, false);
        if (hits.length > 0) {
          const planetDef = hits[0].object.userData.planetDef as PlanetDefinition | undefined;
          if (planetDef) {
            cosmicAudio.playPortalWarp();
            propsRef.current.onLandOnPlanet(planetDef);
          }
        }
        return;
      }

      const built = activeSceneRef.current;
      if (!built) return;
      const hits = raycaster.intersectObjects(built.scannableMeshes, true);
      if (hits.length === 0) return;

      let target: THREE.Object3D | null = hits[0].object;
      while (
        target &&
        !target.userData.scannable &&
        !target.userData.minable &&
        !target.userData.isPortalGate &&
        !target.userData.isSpaceship
      ) {
        target = target.parent;
      }
      if (!target) return;

      if (target.userData.isSpaceship) {
        cosmicAudio.playScanPing();
        propsRef.current.onBoardSpaceship();
        return;
      }

      if (target.userData.isPortalGate) {
        const d = Math.hypot(
          target.position.x - playerPosRef.current.x,
          target.position.z - playerPosRef.current.z,
        );
        if (d < 24) {
          cosmicAudio.playScanPing();
          propsRef.current.onOpenPortalModal();
          return;
        }
      }

      if (propsRef.current.visorActive && target.userData.scannable) {
        const scanData = target.userData.scannable as ScannableTargetData;
        fireBeamVisual(target.position, 0x22d3ee);
        if (!scanData.scanned) {
          scanData.scanned = true;
          cosmicAudio.playDiscoveryChime();
          propsRef.current.onScanDiscovery(scanData.discovery);
        } else {
          cosmicAudio.playScanPing();
        }
      } else if (target.userData.minable) {
        const minable = target.userData.minable as MinableTargetData;
        fireBeamVisual(target.position, 0xf97316);
        cosmicAudio.playMiningPulse();
        minable.hp -= 1;
        target.scale.multiplyScalar(0.86);
        const cid = target.userData.colliderId as string | undefined;
        if (cid) {
          built.colliders.setColliderScale(cid, target.scale.x, target.scale.y, target.scale.z);
        }
        if (minable.hp <= 0) {
          target.visible = false;
          if (cid) {
            built.colliders.markPermanentlyDisabled(cid);
            built.markObjectDepleted(cid);
          }
          propsRef.current.onHarvestResource(minable.resourceId, minable.amount);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!mount) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (ev: Event) => ev.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let moveNotifyAccum = 0;
    let fpsAccum = 0;
    let fpsFrames = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(0.05, rawDt);
      const elapsed = clock.elapsedTime;
      const currentProps = propsRef.current;
      const touch = currentProps.touchInputRef?.current;

      fpsAccum += Math.max(0.001, rawDt);
      fpsFrames += 1;
      if (fpsAccum >= 0.9) {
        const fps = Math.round(fpsFrames / fpsAccum);
        const ms = Number(((fpsAccum / fpsFrames) * 1000).toFixed(1));
        currentProps.onPerformanceSample?.(fps, ms);
        fpsAccum = 0;
        fpsFrames = 0;
      }

      if (currentProps.mode === 'galaxy') {
        planetRootContainer.visible = false;
        if (flightHandleRef.current) flightHandleRef.current.root.visible = false;
        simDaysJ2000Ref.current += dt * currentProps.simTimeSpeedDaysPerSec;
        const gh = galaxyHandleRef.current;
        if (gh) {
          gh.root.visible = true;
          gh.update(elapsed, currentProps.activePlanet.id, simDaysJ2000Ref.current);
        }
        scene.background = new THREE.Color(0x03050d);
        scene.fog = null;

        // Modo Simulador Espacial Livre: zoom com dedos para qualquer distância, 360° e zoomToCursor
        controls.enableDamping = !currentProps.softwareRenderer;
        controls.minDistance = 0.55;
        controls.maxDistance = 950;
        controls.minPolarAngle = 0.04;
        controls.maxPolarAngle = Math.PI - 0.04;
        controls.screenSpacePanning = true;
        controls.zoomToCursor = true;
        controls.zoomSpeed = 1.45;
        controls.panSpeed = 1.15;

        if (galaxyCameraTransitionRef.current.active) {
          const alpha = 1 - Math.exp(-5.2 * dt);
          camera.position.lerp(galaxyCameraTransitionRef.current.camPos, alpha);
          controls.target.lerp(galaxyCameraTransitionRef.current.target, alpha);
          if (camera.position.distanceTo(galaxyCameraTransitionRef.current.camPos) < 0.35) {
            galaxyCameraTransitionRef.current.active = false;
          }
        } else if (
          gh &&
          currentProps.trackingEnabled &&
          currentProps.trackedTarget &&
          gh.getTrackableWorldPosition(currentProps.trackedTarget, _vec3C)
        ) {
          // Acompanha continuamente planetas, luas, sondas ou nave em órbita sem bloquear zoom/rotação do usuário
          const camDist = camera.position.distanceTo(controls.target);
          const pivotDrift = controls.target.distanceTo(_vec3C);
          if (pivotDrift < Math.max(20, camDist * 0.55)) {
            if (lastTrackedPosRef.current.valid) {
              _vec3B.subVectors(_vec3C, lastTrackedPosRef.current.pos);
              camera.position.add(_vec3B);
              controls.target.add(_vec3B);
            }
            lastTrackedPosRef.current.pos.copy(_vec3C);
            lastTrackedPosRef.current.valid = true;
          }
        }
        controls.update();

        moveNotifyAccum += dt;
        if (moveNotifyAccum > 0.16) {
          moveNotifyAccum = 0;
          const distUnits = camera.position.distanceTo(controls.target);
          const scaleLabel =
            distUnits >= 180
              ? `${Math.round(distUnits * 42).toLocaleString('pt-BR')} al (Intergaláctico)`
              : distUnits >= 22
                ? `${Math.round(distUnits * 18).toLocaleString('pt-BR')} al (Braço Espiral)`
                : distUnits >= 4
                  ? `${(distUnits * 0.45).toFixed(2)} UA (Sistema)`
                  : `${Math.round(distUnits * 125_000).toLocaleString('pt-BR')} km (Órbita)`;
          currentProps.onSpaceTrackerTelemetry?.({
            cameraDistance: Number(distUnits.toFixed(2)),
            cameraPosition: {
              x: Number(camera.position.x.toFixed(1)),
              y: Number(camera.position.y.toFixed(1)),
              z: Number(camera.position.z.toFixed(1)),
            },
            targetPosition: {
              x: Number(controls.target.x.toFixed(1)),
              y: Number(controls.target.y.toFixed(1)),
              z: Number(controls.target.z.toFixed(1)),
            },
            trackingLocked: Boolean(currentProps.trackingEnabled && currentProps.trackedTarget),
            scaleLabel,
            simEpochIso: j2000DaysToIsoDate(simDaysJ2000Ref.current),
            simDaysJ2000: Number(simDaysJ2000Ref.current.toFixed(2)),
          });
        }
      } else if (currentProps.mode === 'flight') {
        planetRootContainer.visible = false;
        if (galaxyHandleRef.current) galaxyHandleRef.current.root.visible = false;
        controls.enableDamping = !currentProps.softwareRenderer;
        controls.minDistance = 3.2;
        controls.maxDistance = 90;
        controls.minPolarAngle = 0;
        controls.maxPolarAngle = Math.PI * 0.485;
        controls.screenSpacePanning = false;
        controls.zoomToCursor = false;
        controls.zoomSpeed = 1.0;
        const fh = flightHandleRef.current;
        if (fh) {
          fh.root.visible = true;
          scene.background = new THREE.Color(0x030612);
          scene.fog = new THREE.FogExp2(0x050a1b, 0.0025);

          const keyFwd = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : keys.has('KeyS') || keys.has('ArrowDown') ? -1 : 0;
          const keyYaw = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
          const forward = keyFwd !== 0 ? keyFwd : touch ? -touch.moveZ : 0;
          const yawInput = keyYaw !== 0 ? keyYaw : touch ? touch.moveX : 0;
          const vertical = (keys.has('Space') || keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') || keys.has('KeyC') ? 1 : 0);
          const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(touch?.jetpack);
          const brake = keys.has('KeyB') || keys.has('KeyX');

          const res = fh.update(dt, elapsed, { forward, yawInput, vertical, boost, brake });
          const shipPos = fh.ship.root.position;
          const shipYaw = fh.ship.root.rotation.y;
          controls.target.lerp(_vec3A.set(shipPos.x, shipPos.y + 1.2, shipPos.z), 1 - Math.exp(-7 * dt));
          _vec3B.set(
            shipPos.x - Math.sin(shipYaw) * 10.5,
            shipPos.y + 3.8,
            shipPos.z - Math.cos(shipYaw) * 10.5,
          );
          camera.position.lerp(_vec3B, 1 - Math.exp(-4.5 * dt));
          controls.update();

          // Alertas sonoros físicos (impactos, explosão, perigo térmico) com throttling
          const nowMs = Date.now();
          if (res.sim.destroyed && !lastAudioAlertAtRef.current.boom) {
            lastAudioAlertAtRef.current.boom = true;
            cosmicAudio.playDestructionBoom();
          } else if (!res.sim.destroyed) {
            lastAudioAlertAtRef.current.boom = false;
            if (res.sim.shieldImpactFlash > 0.85 && nowMs - lastAudioAlertAtRef.current.impact > 650) {
              lastAudioAlertAtRef.current.impact = nowMs;
              cosmicAudio.playHullImpact(Math.min(1, res.sim.lastImpactEnergyMJ / 15000));
            }
            if (
              (res.sim.thermalState === 'SUPERAQUECIMENTO' ||
                res.sim.thermalState === 'TEMPERATURA CRITICA' ||
                res.sim.thermalState === 'CONGELAMENTO') &&
              nowMs - lastAudioAlertAtRef.current.thermal > 3600
            ) {
              lastAudioAlertAtRef.current.thermal = nowMs;
              cosmicAudio.playThermalAlert();
            }
          }

          moveNotifyAccum += dt;
          if (moveNotifyAccum > 0.25) {
            moveNotifyAccum = 0;
            currentProps.onFlightTelemetry?.(res.nearestPlanet, res.nearestDist, res.speed);
            currentProps.onFlightSimTelemetry?.({
              ...res.sim,
              components: { ...res.sim.components },
              activeAlerts: [...res.sim.activeAlerts],
              damageFlags: [...res.sim.damageFlags],
            });
          }
        }
      } else {
        planetRootContainer.visible = true;
        if (galaxyHandleRef.current) galaxyHandleRef.current.root.visible = false;
        if (flightHandleRef.current) flightHandleRef.current.root.visible = false;
        // Desativa damping do OrbitControls em modo planar para eliminar oscilação/repetição no follow do alvo
        controls.enableDamping = false;
        controls.minDistance = 3.2;
        controls.maxDistance = 85;
        controls.minPolarAngle = 0;
        controls.maxPolarAngle = Math.PI * 0.485;
        controls.screenSpacePanning = false;
        controls.zoomToCursor = false;
        controls.zoomSpeed = 1.0;

        const built = activeSceneRef.current;
        if (built) {
          built.update(dt, elapsed, {
            sunLight: keyLight,
            hemiLight,
            rimLight,
            fog: scene.fog instanceof THREE.FogExp2 ? scene.fog : null,
            scene,
            dayNightEnabled: currentProps.cngProfile.dayNightCycleEnabled,
          });
        }
        // Acende automaticamente a lanterna do visor quando a luz estelar diminui
        visorLantern.intensity = Math.max(0, (0.95 - keyLight.intensity) * 2.4);

        const formSpec = getOrganicFormDef(currentProps.activeFormId);
        const charBonuses = currentProps.characterProfile
          ? computeCharacterGameplayBonuses(currentProps.characterProfile)
          : null;
        const dualGravityFactor = currentProps.dualGravityActive ? 1.22 : 1.0;
        const planetGravityG = Math.max(0.12, Math.min(2.5, currentProps.activePlanet.gravityG ?? 1.0));
        const jumpMetrics = computeGravityJumpMetrics(
          planetGravityG,
          dualGravityFactor,
          formSpec.jetpackMultiplier * (charBonuses?.jetpackMultiplier ?? 1),
        );
        const lowGravityLift = Math.min(2.1, 1 / Math.pow(planetGravityG, 0.35));

        const p = playerPosRef.current;
        let moveX = touch ? touch.moveX : 0;
        let moveZ = touch ? touch.moveZ : 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;

        const isSprinting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !isCrouchingRef.current;
        const baseSpeed = isCrouchingRef.current ? 4.6 : isSprinting ? 13 : 8.5;
        const speed = baseSpeed * formSpec.speedMultiplier * (charBonuses?.moveSpeedMultiplier ?? 1);
        const hasMoveInput = Math.abs(moveX) > 0.08 || Math.abs(moveZ) > 0.08;
        let moveNx = 0;
        let moveNz = 0;
        let moveMag = 0;

        if (hasMoveInput) {
          camera.getWorldDirection(_vec3A);
          _vec3A.y = 0;
          if (_vec3A.lengthSq() < 0.0001) _vec3A.set(0, 0, -1);
          _vec3A.normalize();
          _vec3B.crossVectors(_vec3A, THREE.Object3D.DEFAULT_UP).normalize();

          const dx = _vec3B.x * moveX - _vec3A.x * moveZ;
          const dz = _vec3B.z * moveX - _vec3A.z * moveZ;
          const len = Math.hypot(dx, dz) || 1;
          moveNx = dx / len;
          moveNz = dz / len;
          moveMag = Math.min(1, Math.hypot(moveX, moveZ));
        }
        const horizontalSpeed = hasMoveInput ? speed * moveMag : 0;

        const isJetpacking = keys.has('Space') || Boolean(touch?.jetpack);
        if (isJetpacking && !p.wasJumpDown) {
          p.queuedJump = true;
        }
        p.wasJumpDown = isJetpacking;

        const targetYaw = hasMoveInput ? Math.atan2(moveNx, moveNz) : p.yaw;
        const maxAirCeiling = 28 * formSpec.jetpackMultiplier * lowGravityLift;
        const worldBounds = built?.worldBounds ?? 1400;

        fixedStepAccRef.current.advance(dt, (fixedDt) => {
          const prevX = p.x;
          const prevY = p.y;
          const prevZ = p.z;
          const desiredX = hasMoveInput ? prevX + moveNx * speed * moveMag * fixedDt : prevX;
          const desiredZ = hasMoveInput ? prevZ + moveNz * speed * moveMag * fixedDt : prevZ;

          if (hasMoveInput) {
            p.yaw = lerpAngle(p.yaw, targetYaw, 1 - Math.exp(-12 * fixedDt));
          }

          if (p.queuedJump && p.grounded) {
            p.vy = jumpMetrics.jumpVelocityMs;
            p.grounded = false;
            p.queuedJump = false;
          } else if (isJetpacking) {
            p.vy = Math.min(
              7.8 * formSpec.jetpackMultiplier * lowGravityLift,
              p.vy + (jumpMetrics.gravityMs2 + 11.5 * formSpec.jetpackMultiplier * dualGravityFactor) * fixedDt,
            );
            p.queuedJump = false;
          } else {
            p.vy -= jumpMetrics.gravityMs2 * fixedDt;
            if (p.grounded) p.queuedJump = false;
          }

          const desiredY = prevY + p.vy * fixedDt;
          if (built) {
            const resolved = built.colliders.resolveMovement({
              prevX,
              prevY,
              prevZ,
              prevGrounded: p.grounded,
              nextX: desiredX,
              nextY: desiredY,
              nextZ: desiredZ,
              vy: p.vy,
              terrainYAt: built.heightAt,
              waterLevelY: built.waterLevelY,
              worldBounds,
              maxSlopeDeg: 48,
              ignoreSlopeBlock: isJetpacking && p.vy > 0,
            });
            p.x = resolved.x;
            p.y = resolved.y;
            p.z = resolved.z;
            p.vy = resolved.vy;
            p.grounded = resolved.grounded;
            p.surfaceNormalX = resolved.surfaceNormal.x;
            p.surfaceNormalY = resolved.surfaceNormal.y;
            p.surfaceNormalZ = resolved.surfaceNormal.z;
            const gy = built.heightAt(p.x, p.z);
            p.y = Math.min(gy + maxAirCeiling, p.y);
          } else {
            p.x = THREE.MathUtils.clamp(desiredX, -worldBounds, worldBounds);
            p.z = THREE.MathUtils.clamp(desiredZ, -worldBounds, worldBounds);
            p.y = Math.max(0, Math.min(maxAirCeiling, desiredY));
            if (p.y <= 0) {
              p.vy = 0;
              p.grounded = true;
            } else {
              p.grounded = false;
            }
          }
        });

        // Streaming de terreno e objetos por frame (fora dos substeps físicos)
        if (built) {
          built.updateChunks(p.x, p.z, false);
        }
        const groundY = built ? built.heightAt(p.x, p.z) : 0;

        humanRig.root.position.set(p.x, p.y, p.z);
        if (p.grounded) {
          _vec3C
            .set(p.surfaceNormalX * 0.55, Math.max(0.75, p.surfaceNormalY), p.surfaceNormalZ * 0.55)
            .normalize();
        } else {
          _vec3C.copy(_upVec);
        }
        _quatTilt.setFromUnitVectors(_upVec, _vec3C);
        _quatYaw.setFromAxisAngle(_upVec, p.yaw);
        _quatTarget.multiplyQuaternions(_quatTilt, _quatYaw);
        humanRig.root.quaternion.slerp(_quatTarget, 1 - Math.exp(-10 * dt));

        if (actionPulseRef.current.timer > 0) {
          actionPulseRef.current.timer = Math.max(0, actionPulseRef.current.timer - dt);
          if (actionPulseRef.current.timer === 0) actionPulseRef.current.action = null;
        }
        const waterLevel = built?.waterLevelY ?? null;
        const isSwimming = waterLevel !== null && p.y <= waterLevel + 0.35;
        const isClimbing = p.grounded && p.surfaceNormalY < 0.86 && horizontalSpeed > 0.25;

        _humanMotionScratch.speed = horizontalSpeed;
        _humanMotionScratch.verticalVelocity = p.vy;
        _humanMotionScratch.grounded = p.grounded;
        _humanMotionScratch.isJetpacking = isJetpacking && p.y > groundY + 0.1;
        _humanMotionScratch.isCrouching = isCrouchingRef.current;
        _humanMotionScratch.isClimbing = isClimbing;
        _humanMotionScratch.isSwimming = isSwimming;
        _humanMotionScratch.lowGravity = planetGravityG < 0.55;
        _humanMotionScratch.forcedAction = currentProps.activeAnimAction ?? actionPulseRef.current.action;
        _humanMotionScratch.windStrength = Math.min(1.4, (currentProps.activePlanet.atmosphere?.windSpeedKmh ?? 20) / 55);
        humanRig.update(dt, _humanMotionScratch, elapsed);

        if (beamTimer > 0) {
          beamTimer -= dt;
          if (beamTimer <= 0) beamLine.visible = false;
        }
        if (pulseTimer > 0) {
          pulseTimer -= dt;
          const prog = 1 - Math.max(0, pulseTimer) / 0.55;
          pulseRingMesh.scale.setScalar(0.5 + prog * 4.5);
          pulseRingMat.opacity = (1 - prog) * 0.85;
          if (pulseTimer <= 0) pulseRingMesh.visible = false;
        }

        if (planetCamSyncRef.current.presetTransitionActive) {
          const presetOffset =
            currentProps.cameraPreset === 'top'
              ? { y: 17, z: 8.5 }
              : currentProps.cameraPreset === 'orbit'
                ? { y: 4.5, z: 9.8 }
                : { y: 2.8, z: 6.4 };
          planetCamSyncRef.current.presetOffset.set(0, presetOffset.y, presetOffset.z);
        }
        syncUnifiedPlanetCamera({
          state: planetCamSyncRef.current,
          camera,
          controls,
          playerPos: p,
          dt,
        });

        moveNotifyAccum += dt;
        if (moveNotifyAccum > 0.25) {
          moveNotifyAccum = 0;
          const distShip = Math.hypot(
            currentProps.activePlanet.shipLandingPad.x - p.x,
            currentProps.activePlanet.shipLandingPad.z - p.z,
          );
          const nearShip = distShip < 7;
          const nearShelter =
            nearShip ||
            currentProps.placements.some(
              (pl) =>
                pl.worldId === currentProps.activePlanet.id &&
                Math.hypot(pl.x - p.x, pl.z - p.z) < 6.5,
            );
          const hazardActive =
            currentProps.activePlanet.weather === 'acid_rain' ||
            currentProps.activePlanet.weather === 'freezing' ||
            currentProps.activePlanet.weather === 'snow';
          currentProps.onPlayerMove?.(p.x, p.z, hazardActive, nearShelter, nearShip);
        }
      }

      const useComposer =
        !currentProps.softwareRenderer &&
        currentProps.cngProfile.postProcessing &&
        currentProps.cngProfile.qualityPresetLabel !== 'BAIXO';
      if (useComposer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (propsRef.current.softwareRenderer) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('tomas:mine', onMineEvent);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('touchstart', onTouchStartSeek);
      renderer.domElement.removeEventListener('touchmove', onTouchMoveSeek);
      renderer.domElement.removeEventListener('touchend', onTouchEndSeek);
      renderer.domElement.removeEventListener('touchcancel', onTouchEndSeek);
      renderer.domElement.removeEventListener('wheel', onWheelSeek);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      humanRig.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      pulseRingMesh.geometry.dispose();
      pulseRingMat.dispose();
      sceneCacheRef.current.forEach((built) => built.dispose());
      sceneCacheRef.current.clear();
      galaxyHandleRef.current?.dispose();
      flightHandleRef.current?.dispose();
      composer.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Atualiza mapa galáctico apenas quando o modo 'galaxy' está ativo (ou ao abrir o mapa), evitando rebuild WebGL oculto a cada ciclo 2^64
  useEffect(() => {
    galaxyDirtyRef.current = true;
  }, [systems, autonomousAstros, activeSystem.id, activePlanet.id, galaxyIndex]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || mode !== 'galaxy' || !galaxyDirtyRef.current) return;
    const now = Date.now();
    if (now - lastGalaxyRebuildAtRef.current < 3200 && galaxyHandleRef.current) {
      return;
    }
    lastGalaxyRebuildAtRef.current = now;
    galaxyDirtyRef.current = false;

    if (galaxyHandleRef.current) {
      scene.remove(galaxyHandleRef.current.root);
      galaxyHandleRef.current.dispose();
    }
    const nextGalaxy = buildGalaxyMapScene(
      systems,
      propsRef.current.activePlanet.id,
      autonomousAstros,
      propsRef.current.activeSystem.id,
      propsRef.current.galaxyIndex,
    );
    nextGalaxy.setTrackedTarget(propsRef.current.trackedTarget ?? null);
    nextGalaxy.root.visible = true;
    scene.add(nextGalaxy.root);
    galaxyHandleRef.current = nextGalaxy;
  }, [systems, autonomousAstros, mode, activeSystem.id, activePlanet.id, galaxyIndex]);

  // Sincroniza alvo de rastreamento 3D e suaviza transição ao selecionar na barra de busca
  useEffect(() => {
    const gh = galaxyHandleRef.current;
    if (!gh) return;
    gh.setTrackedTarget(trackedTarget ?? null);
    lastTrackedPosRef.current.valid = false;
    if (trackedTarget && suppressTransitionTargetIdRef.current === trackedTarget.id) {
      suppressTransitionTargetIdRef.current = null;
      if (mode === 'galaxy' && gh.getTrackableWorldPosition(trackedTarget, _vec3C)) {
        lastTrackedPosRef.current.pos.copy(_vec3C);
        lastTrackedPosRef.current.valid = true;
      }
      return;
    }
    if (mode === 'galaxy' && trackedTarget && gh.getTrackableWorldPosition(trackedTarget, _vec3C)) {
      lastTrackedPosRef.current.pos.copy(_vec3C);
      lastTrackedPosRef.current.valid = true;
      const distFactor =
        trackedTarget.kind === 'deep-star'
          ? Math.max(5.5, Math.min(38, trackedTarget.deepObject.visualRadius * 3.0))
          : trackedTarget.kind === 'planet'
            ? 5.2
            : trackedTarget.kind === 'ship' || trackedTarget.kind === 'probe'
              ? 4.6
              : 13;
      galaxyCameraTransitionRef.current.target.copy(_vec3C);
      galaxyCameraTransitionRef.current.camPos.set(
        _vec3C.x,
        _vec3C.y + distFactor * 0.55,
        _vec3C.z + distFactor,
      );
      galaxyCameraTransitionRef.current.active = true;
    }
  }, [trackedTarget, mode]);

  // Reinicia Época J2000.0 para o instante real atual quando usuário clica em "Hoje"
  useEffect(() => {
    if (resetEpochNonce > 0) {
      simDaysJ2000Ref.current = daysSinceJ2000(Date.now());
    }
  }, [resetEpochNonce]);

  // Comandos explícitos de zoom (+ / - / Aproximar) no simulador espacial
  useEffect(() => {
    if (!galaxyZoomCommand || mode !== 'galaxy') return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const gh = galaxyHandleRef.current;
    if (!camera || !controls) return;

    if (galaxyZoomCommand.dir === 'approach' && trackedTarget && gh && gh.getTrackableWorldPosition(trackedTarget, _vec3C)) {
      const distFactor =
        trackedTarget.kind === 'deep-star'
          ? Math.max(4.0, Math.min(28, trackedTarget.deepObject.visualRadius * 2.4))
          : trackedTarget.kind === 'planet' || trackedTarget.kind === 'ship' || trackedTarget.kind === 'probe'
            ? 3.8
            : 10;
      galaxyCameraTransitionRef.current.target.copy(_vec3C);
      galaxyCameraTransitionRef.current.camPos.set(
        _vec3C.x,
        _vec3C.y + distFactor * 0.5,
        _vec3C.z + distFactor,
      );
      galaxyCameraTransitionRef.current.active = true;
      return;
    }

    _vec3A.subVectors(camera.position, controls.target);
    const curLen = Math.max(0.6, _vec3A.length());
    const factor = galaxyZoomCommand.dir === 'in' ? 0.52 : 1.75;
    const nextLen = THREE.MathUtils.clamp(curLen * factor, 0.75, 880);
    _vec3A.normalize().multiplyScalar(nextLen);
    galaxyCameraTransitionRef.current.target.copy(controls.target);
    galaxyCameraTransitionRef.current.camPos.copy(controls.target).add(_vec3A);
    galaxyCameraTransitionRef.current.active = true;
  }, [galaxyZoomCommand, mode, trackedTarget]);

  // Troca dinâmica de planeta com enquadramento próximo garantido
  useEffect(() => {
    const scene = sceneRef.current;
    const container = planetGroupRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!scene || !container) return;

    if (activeSceneRef.current) {
      activeSceneRef.current.root.visible = false;
    }

    let built = sceneCacheRef.current.get(activePlanet.id);
    if (!built) {
      built = buildPlanetScene(activePlanet, propsRef.current.cngProfile);
      sceneCacheRef.current.set(activePlanet.id, built);
      container.add(built.root);
    }
    built.root.visible = true;
    built.syncPlacements(propsRef.current.placements);
    activeSceneRef.current = built;

    built.updateChunks(activePlanet.spawn.x, activePlanet.spawn.z, true);
    const gy = built.heightAt(activePlanet.spawn.x, activePlanet.spawn.z);
    fixedStepAccRef.current.reset();
    playerPosRef.current.x = activePlanet.spawn.x;
    playerPosRef.current.z = activePlanet.spawn.z;
    playerPosRef.current.y = gy;
    playerPosRef.current.vy = 0;
    playerPosRef.current.yaw = Math.PI;
    playerPosRef.current.grounded = true;
    playerPosRef.current.wasJumpDown = false;
    playerPosRef.current.queuedJump = false;
    playerPosRef.current.surfaceNormalX = 0;
    playerPosRef.current.surfaceNormalY = 1;
    playerPosRef.current.surfaceNormalZ = 0;
    if (humanRigRef.current) {
      humanRigRef.current.root.position.set(activePlanet.spawn.x, gy, activePlanet.spawn.z);
      humanRigRef.current.root.rotation.set(0, Math.PI, 0);
    }
    if (camera && controls) {
      camera.position.set(activePlanet.spawn.x + 2.1, gy + 2.8, activePlanet.spawn.z + 6.4);
      planetCamSyncRef.current.initialized = false;
      planetCamSyncRef.current.presetTransitionActive = false;
      syncUnifiedPlanetCamera({
        state: planetCamSyncRef.current,
        camera,
        controls,
        playerPos: playerPosRef.current,
        dt: 1 / 60,
      });
    }
  }, [activePlanet]);

  // Transição explícita de preset de câmera (apenas quando botão é clicado)
  useEffect(() => {
    if (cameraPresetTrigger === 0) return;
    if (mode === 'planet') {
      planetCamSyncRef.current.presetTransitionActive = true;
    }
  }, [cameraPresetTrigger, mode]);

  // Enquadramento ao entrar no Mapa Galáctico ou focar um Sistema Estelar
  useEffect(() => {
    if (mode !== 'galaxy') return;
    const gh = galaxyHandleRef.current;
    if (galaxyFocusSystemId && gh && gh.getSystemFocusPosition(galaxyFocusSystemId, _vec3C)) {
      galaxyCameraTransitionRef.current.target.copy(_vec3C);
      galaxyCameraTransitionRef.current.camPos.set(_vec3C.x, _vec3C.y + 10, _vec3C.z + 16);
      galaxyCameraTransitionRef.current.active = true;
    } else {
      galaxyCameraTransitionRef.current.target.set(0, 0, -6);
      galaxyCameraTransitionRef.current.camPos.set(0, 34, 52);
      galaxyCameraTransitionRef.current.active = true;
    }
  }, [mode, galaxyFocusSystemId, galaxyFocusTrigger]);

  // Restaura câmera do planeta ao sair de Mapa/Voo
  useEffect(() => {
    if (mode === 'planet' && cameraRef.current && controlsRef.current) {
      const p = playerPosRef.current;
      fixedStepAccRef.current.reset();
      planetCamSyncRef.current.initialized = false;
      planetCamSyncRef.current.presetTransitionActive = false;
      cameraRef.current.position.set(p.x + 2.1, p.y + 2.8, p.z + 6.4);
      syncUnifiedPlanetCamera({
        state: planetCamSyncRef.current,
        camera: cameraRef.current,
        controls: controlsRef.current,
        playerPos: p,
        dt: 1 / 60,
      });
    }
  }, [mode]);

  // Reconstrói cena orbital ao mudar de Sistema Estelar
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (flightHandleRef.current) {
      scene.remove(flightHandleRef.current.root);
      flightHandleRef.current.dispose();
    }
    const nextFlight = buildSpaceFlightScene(activeSystem, propsRef.current.spacecraft);
    nextFlight.resetShipNearPlanet(activePlanet.id);
    nextFlight.root.visible = propsRef.current.mode === 'flight';
    scene.add(nextFlight.root);
    flightHandleRef.current = nextFlight;
  }, [activeSystem, activePlanet.id]);

  // Sincroniza categoria, reparo, combustível e tecnologia da nave com a cena 3D e voo
  useEffect(() => {
    if (!spacecraft) return;
    flightHandleRef.current?.syncSpacecraft(spacecraft);
    if (activeSceneRef.current?.shipRig) {
      activeSceneRef.current.shipRig.setShipClass(spacecraft.shipClass ?? 'explorer');
    }
  }, [spacecraft]);

  useEffect(() => {
    flightHandleRef.current?.setPropulsionMode(propulsionMode);
  }, [propulsionMode]);

  // Sincronizar fundo/neblina suave conforme pressão atmosférica do planeta
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (mode === 'planet') {
      scene.background = new THREE.Color(activePlanet.palette.skyHorizon);
      scene.fog = new THREE.FogExp2(
        activePlanet.palette.fogColor,
        computePlanetFogDensity(activePlanet),
      );
    }
  }, [activePlanet, mode]);

  // Exo-Modo tático no traje humano
  useEffect(() => {
    humanRigRef.current?.setForm(activeFormId);
  }, [activeFormId]);

  // Atualiza perfil humano ao vivo ao trocar ou editar no criador
  useEffect(() => {
    if (characterProfile && humanRigRef.current) {
      humanRigRef.current.applyProfile(characterProfile);
    }
  }, [characterProfile]);

  // Aplicar alterações de perfil CNG + pós-processamento ULTRA/ALTO/MÉDIO/BAIXO ao vivo
  useEffect(() => {
    const renderer = rendererRef.current;
    const keyLight = keyLightRef.current;
    if (!renderer) return;
    const isSw = propsRef.current.softwareRenderer;
    renderer.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio || 1, cngProfile.pixelRatioCap));
    renderer.shadowMap.enabled = !isSw && cngProfile.shadows;
    renderer.toneMappingExposure = cngProfile.exposure ?? 1.12;
    if (keyLight) {
      keyLight.castShadow = !isSw && cngProfile.shadows;
      if (keyLight.shadow.mapSize.width !== cngProfile.shadowMapSize && !isSw) {
        keyLight.shadow.mapSize.set(cngProfile.shadowMapSize, cngProfile.shadowMapSize);
        keyLight.shadow.map?.dispose();
        keyLight.shadow.map = null;
      }
    }
    if (bloomPassRef.current) {
      bloomPassRef.current.enabled = !isSw && cngProfile.bloomEnabled;
      bloomPassRef.current.strength = cngProfile.bloomStrength;
    }
    if (bokehPassRef.current) {
      bokehPassRef.current.enabled = !isSw && cngProfile.dofEnabled;
    }
  }, [cngProfile]);

  useEffect(() => {
    activeSceneRef.current?.syncPlacements(placements);
  }, [placements]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none"
      aria-label="Viewport 3D Ultra Realistic Universe"
    />
  );
}
