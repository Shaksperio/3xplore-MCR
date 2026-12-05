import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  Check,
  Dices,
  FolderPlus,
  Layers,
  Play,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CHARACTER_CLASSES,
  ENVIRONMENTAL_SUITS_CATALOG,
  getCharacterClassDef,
  getEnvironmentalSuitDef,
  type ArtStylePreset,
  type CharacterClassId,
  type CharacterProfile,
  type EnvironmentalSuitId,
} from '../game/characters/core/characterTypes';
import { PRESET_CHARACTERS, cloneCharacterProfile } from '../game/characters/presets/presetCharacters';
import {
  ACCESSORIES_CATALOG,
  BEARD_STYLES,
  BODY_BUILDS,
  BOOTS_CATALOG,
  EYE_COLORS,
  FACE_SHAPES,
  GLOVES_CATALOG,
  HAIR_COLORS,
  HAIR_STYLES,
  HELMETS_CATALOG,
  OUTFITS_CATALOG,
  SKIN_TONES,
  WEAPONS_CATALOG,
  createCustomCharacter,
  normalizeAndValidateCharacter,
  randomizeCharacterAppearance,
} from '../game/characters/creator/characterCreator';
import type { AaaGraphicsSettings, GraphicsQualityPreset } from '../game/rendering/cng';
import { HumanCharacterRig, type HumanAnimState } from '../game/three/humanCharacterRig';

export interface CharacterSelectionScreenProps {
  initialProfile: CharacterProfile;
  savedCharacters: CharacterProfile[];
  aaaGraphics: AaaGraphicsSettings;
  isResumeSession: boolean;
  onChangeAaaGraphics: (next: AaaGraphicsSettings) => void;
  onSaveCharacterToList: (profile: CharacterProfile) => void;
  onDeleteSavedCharacter: (id: string) => void;
  onConfirmPlay: (profile: CharacterProfile) => void;
  onClose?: () => void;
}

type StudioTab = 'presets' | 'creator' | 'saved';
type CreatorSubTab = 'identity' | 'face' | 'skin' | 'hair' | 'body' | 'gear';
type StudioLightingId = 'studio' | 'solar' | 'golden' | 'night';

const LIGHTING_PRESETS: Record<
  StudioLightingId,
  {
    label: string;
    bg: number;
    keyColor: number;
    keyIntensity: number;
    keyPos: [number, number, number];
    rimColor: number;
    rimIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
  }
> = {
  studio: {
    label: 'Estúdio PBR',
    bg: 0x0b1120,
    keyColor: 0xf8fafc,
    keyIntensity: 2.3,
    keyPos: [3.2, 4.2, 3.6],
    rimColor: 0x38bdf8,
    rimIntensity: 1.35,
    hemiSky: 0xdbeafe,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.9,
  },
  solar: {
    label: 'Dia Solar',
    bg: 0x13243b,
    keyColor: 0xfff7ed,
    keyIntensity: 2.8,
    keyPos: [4.5, 5.2, 2.4],
    rimColor: 0x93c5fd,
    rimIntensity: 0.9,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x334155,
    hemiIntensity: 1.05,
  },
  golden: {
    label: 'Hora Dourada',
    bg: 0x1c1411,
    keyColor: 0xfdba74,
    keyIntensity: 2.6,
    keyPos: [-3.8, 2.4, 3.2],
    rimColor: 0x38bdf8,
    rimIntensity: 1.5,
    hemiSky: 0xfed7aa,
    hemiGround: 0x1f1916,
    hemiIntensity: 0.78,
  },
  night: {
    label: 'Noite Lunar',
    bg: 0x050814,
    keyColor: 0x93c5fd,
    keyIntensity: 1.35,
    keyPos: [2.4, 4.8, -2.5],
    rimColor: 0x22d3ee,
    rimIntensity: 1.9,
    hemiSky: 0x475569,
    hemiGround: 0x020617,
    hemiIntensity: 0.55,
  },
};

const POSE_OPTIONS: Array<{ id: HumanAnimState; label: string }> = [
  { id: 'idle', label: 'Parado' },
  { id: 'walk', label: 'Caminhar' },
  { id: 'run', label: 'Correr' },
  { id: 'combat', label: 'Combate' },
  { id: 'jump', label: 'Jetpack' },
];

const ART_STYLES: Array<{ id: ArtStylePreset; label: string }> = [
  { id: 'realismo-cinematografico', label: 'Realismo Cinematográfico' },
  { id: 'ficcao-cientifica', label: 'Ficção Científica' },
  { id: 'fantasia-medieval', label: 'Fantasia Medieval' },
  { id: 'hibrido-fantasia-scifi', label: 'Híbrido Fantasia + Sci-Fi' },
];

export const CharacterSelectionScreen: React.FC<CharacterSelectionScreenProps> = ({
  initialProfile,
  savedCharacters,
  aaaGraphics,
  isResumeSession,
  onChangeAaaGraphics,
  onSaveCharacterToList,
  onDeleteSavedCharacter,
  onConfirmPlay,
  onClose,
}) => {
  const [draft, setDraft] = useState<CharacterProfile>(() => cloneCharacterProfile(initialProfile));
  const [tab, setTab] = useState<StudioTab>('presets');
  const [creatorSubTab, setCreatorSubTab] = useState<CreatorSubTab>('identity');
  const [lightingId, setLightingId] = useState<StudioLightingId>('studio');
  const [previewPose, setPreviewPose] = useState<HumanAnimState>('idle');
  const [cameraFocus, setCameraFocus] = useState<'full' | 'face'>('full');
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HumanCharacterRig | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const lightsRef = useRef<{
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
  } | null>(null);
  const poseRef = useRef<HumanAnimState>('idle');

  useEffect(() => {
    poseRef.current = previewPose;
  }, [previewPose]);

  const validation = useMemo(() => normalizeAndValidateCharacter(draft), [draft]);
  const clsDef = useMemo(() => getCharacterClassDef(draft.classId), [draft.classId]);
  const suitDef = useMemo(
    () => getEnvironmentalSuitDef(draft.equipment.suitEnvId),
    [draft.equipment.suitEnvId],
  );

  // Monta cena Three.js 3D interativa para visualização ao vivo em 360 graus
  useEffect(() => {
    const mount = previewMountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(1, mount.clientWidth), Math.max(1, mount.clientHeight));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LIGHTING_PRESETS.studio.bg);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      40,
    );
    camera.position.set(0.55, 1.38, 3.15);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 1.02, 0);
    controls.minDistance = 0.72;
    controls.maxDistance = 5.2;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.update();
    controlsRef.current = controls;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xf8fafc, 2.3);
    key.position.set(3.2, 4.2, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.bias = -0.0004;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rim.position.set(-2.6, 2.2, -3.0);
    scene.add(rim);
    lightsRef.current = { key, rim, hemi };

    // Pedestal metálico PBR sutil sob os pés do personagem
    const plinthGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.12, 40);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.42,
      metalness: 0.78,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.06;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const ringGeo = new THREE.TorusGeometry(0.96, 0.015, 8, 48);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.005;
    scene.add(ring);

    const rig = new HumanCharacterRig(draft);
    rigRef.current = rig;
    scene.add(rig.root);

    let frameId = 0;
    let last = performance.now();
    const start = last;

    const onResize = () => {
      if (!mount) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const tick = (now: number) => {
      frameId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const elapsed = (now - start) / 1000;
      const pose = poseRef.current;
      rig.update(
        dt,
        {
          speed: pose === 'run' ? 6.5 : pose === 'walk' ? 3.2 : 0,
          isJetpacking: pose === 'jump',
          grounded: pose !== 'jump',
          overrideState: pose,
          windStrength: 0.45,
        },
        elapsed,
      );
      controls.update();
      renderer.render(scene, camera);
    };
    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', onResize);
      rig.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTarget.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Atualiza rig 3D ao vivo sem recriar WebGLRenderer
  useEffect(() => {
    rigRef.current?.applyProfile(validation.profile);
  }, [validation.profile]);

  // Atualiza iluminação de estúdio ao vivo
  useEffect(() => {
    const scene = sceneRef.current;
    const lights = lightsRef.current;
    if (!scene || !lights) return;
    const preset = LIGHTING_PRESETS[lightingId];
    scene.background = new THREE.Color(preset.bg);
    lights.key.color.setHex(preset.keyColor);
    lights.key.intensity = preset.keyIntensity;
    lights.key.position.set(...preset.keyPos);
    lights.rim.color.setHex(preset.rimColor);
    lights.rim.intensity = preset.rimIntensity;
    lights.hemi.color.setHex(preset.hemiSky);
    lights.hemi.groundColor.setHex(preset.hemiGround);
    lights.hemi.intensity = preset.hemiIntensity;
  }, [lightingId]);

  // Enquadramento Corpo Inteiro vs Rosto
  const applyCameraFocus = (focus: 'full' | 'face') => {
    setCameraFocus(focus);
    const cam = cameraRef.current;
    const ctrls = controlsRef.current;
    if (!cam || !ctrls) return;
    const h = draft.appearance.body.heightMeters;
    if (focus === 'face') {
      ctrls.target.set(0, h * 0.9, 0);
      cam.position.set(0.22, h * 0.92, 0.92);
    } else {
      ctrls.target.set(0, h * 0.56, 0);
      cam.position.set(0.55, h * 0.78, 3.15);
    }
    ctrls.update();
  };

  const stepZoom = (factor: number) => {
    const cam = cameraRef.current;
    const ctrls = controlsRef.current;
    if (!cam || !ctrls) return;
    const offset = cam.position.clone().sub(ctrls.target);
    const len = THREE.MathUtils.clamp(offset.length() * factor, 0.72, 5.2);
    offset.normalize().multiplyScalar(len);
    cam.position.copy(ctrls.target).add(offset);
    ctrls.update();
  };

  const updateAppearance = (
    updater: (prev: CharacterProfile['appearance']) => CharacterProfile['appearance'],
  ) => {
    setDraft((prev) => ({
      ...prev,
      sourceKind: 'custom',
      appearance: updater(prev.appearance),
    }));
  };

  const updateEquipment = (patch: Partial<CharacterProfile['equipment']>) => {
    setDraft((prev) => ({
      ...prev,
      equipment: { ...prev.equipment, ...patch },
    }));
  };

  const handleUploadGltf = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    setDraft((prev) => ({ ...prev, sourceKind: 'custom', customGltfUrl: blobUrl }));
  };

  const handleSaveToList = () => {
    const normalized = validation.profile;
    const finalProfile: CharacterProfile = {
      ...normalized,
      id:
        normalized.sourceKind === 'preset'
          ? `custom-${normalized.id}-${Date.now()}`
          : normalized.id,
      sourceKind: 'custom',
    };
    setDraft(finalProfile);
    onSaveCharacterToList(finalProfile);
    setSavedToast(`Personagem "${finalProfile.name}" salvo na lista!`);
    setTimeout(() => setSavedToast(null), 2600);
  };

  const qualityPresets: Array<{ id: GraphicsQualityPreset; label: string }> = [
    { id: 'ultra', label: 'ULTRA' },
    { id: 'alto', label: 'ALTO' },
    { id: 'medio', label: 'MÉDIO' },
    { id: 'baixo', label: 'BAIXO' },
    { id: 'auto', label: 'AUTO' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 border-b border-slate-800 bg-slate-900 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-white">
              Seleção & Criação de Personagem Humano
            </h1>
            <p className="text-[11px] text-slate-400">
              Padrão Visual <span className="text-cyan-300 font-semibold">ULTRA REALISTIC UNIVERSE</span> · PBR · Física e Sobrevivência Integradas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 px-1.5">Gráficos</span>
            {qualityPresets.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onChangeAaaGraphics({ ...aaaGraphics, quality: q.id })}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition ${
                  aaaGraphics.quality === q.id
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          {isResumeSession && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" /> Cancelar
            </button>
          )}

          <button
            type="button"
            onClick={() => onConfirmPlay(validation.profile)}
            className="px-4 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-lg shadow-cyan-500/20"
          >
            <Play className="w-4 h-4 fill-current" />
            {isResumeSession ? 'Aplicar & Voltar ao Mundo 3D' : 'Iniciar Exploração 3D'}
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left Controls + Center Unobstructed 3D Viewport + Right Telemetry/Appearance Summary */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Drawer: Presets / Creator / Saved */}
        <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-900 flex flex-col min-h-0 max-h-[48vh] lg:max-h-none">
          {/* Primary Mode Tabs */}
          <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-950 p-1.5 gap-1">
            <button
              type="button"
              onClick={() => setTab('presets')}
              className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                tab === 'presets' ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" /> Prontos (8)
            </button>
            <button
              type="button"
              onClick={() => setTab('creator')}
              className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                tab === 'creator' ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" /> Criador
            </button>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                tab === 'saved' ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> Salvos ({savedCharacters.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {tab === 'presets' && (
              <div className="space-y-2.5">
                {PRESET_CHARACTERS.map((entry) => {
                  const p = entry.profile;
                  const cDef = getCharacterClassDef(p.classId);
                  const selected = draft.presetOriginId === p.id && draft.sourceKind === 'preset';
                  return (
                    <div
                      key={p.id}
                      onClick={() => setDraft(cloneCharacterProfile(p))}
                      className={`cursor-pointer rounded-xl border p-3 transition ${
                        selected
                          ? 'border-cyan-400 bg-cyan-950/35'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-white">{p.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-semibold">
                              {cDef.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{p.origin}</div>
                        </div>
                        {selected && <Check className="w-4 h-4 text-cyan-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-300 mt-2 leading-relaxed">{p.biography}</p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-400">
                          {p.appearance.gender === 'feminino' ? 'Feminino' : 'Masculino'} · {p.appearance.body.heightMeters.toFixed(2)}m · {getEnvironmentalSuitDef(p.equipment.suitEnvId).name}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDraft({ ...cloneCharacterProfile(p), sourceKind: 'custom' });
                            setTab('creator');
                          }}
                          className="text-[11px] text-cyan-300 hover:text-cyan-200 font-semibold shrink-0"
                        >
                          Personalizar →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'creator' && (
              <div className="space-y-3">
                {/* Action Row */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => randomizeCharacterAppearance(prev))}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Dices className="w-3.5 h-3.5 text-amber-300" /> Aleatório
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveToList}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> Salvar na Lista
                  </button>
                </div>

                {savedToast && (
                  <div className="text-xs px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200">
                    {savedToast}
                  </div>
                )}

                {validation.warnings.length > 0 && (
                  <div className="text-[11px] px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200">
                    {validation.warnings[0].message}
                  </div>
                )}

                {/* Creator Sub-tabs */}
                <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                  {(
                    [
                      ['identity', 'Identidade'],
                      ['face', 'Rosto'],
                      ['skin', 'Pele/Olhos'],
                      ['hair', 'Cabelo'],
                      ['body', 'Corpo'],
                      ['gear', 'Trajes'],
                    ] as Array<[CreatorSubTab, string]>
                  ).map(([subId, label]) => (
                    <button
                      key={subId}
                      type="button"
                      onClick={() => setCreatorSubTab(subId)}
                      className={`py-1.5 rounded text-[11px] font-semibold ${
                        creatorSubTab === subId ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {creatorSubTab === 'identity' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Nome do Explorador</label>
                      <input
                        type="text"
                        value={draft.name}
                        maxLength={36}
                        onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value, sourceKind: 'custom' }))}
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Apresentação Corporal</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['masculino', 'feminino'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() =>
                              setDraft((prev) =>
                                createCustomCharacter({
                                  name: prev.name,
                                  gender: g,
                                  classId: prev.classId,
                                  basePresetId: prev.presetOriginId,
                                }),
                              )
                            }
                            className={`py-2 rounded-lg border text-xs font-semibold capitalize ${
                              draft.appearance.gender === g
                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                : 'border-slate-800 bg-slate-950 text-slate-400'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Classe & Especialidade</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(Object.keys(CHARACTER_CLASSES) as CharacterClassId[]).map((cid) => {
                          const c = CHARACTER_CLASSES[cid];
                          return (
                            <button
                              key={cid}
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  classId: cid,
                                  sourceKind: 'custom',
                                  attributes: { ...c.attributes },
                                  unlockedAbilities: [...c.startingAbilities],
                                }))
                              }
                              className={`text-left p-2 rounded-lg border text-[11px] ${
                                draft.classId === cid
                                  ? 'border-cyan-400 bg-cyan-500/15 text-white'
                                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                              }`}
                            >
                              <div className="font-semibold">{c.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">{c.subtitle}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {creatorSubTab === 'face' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Formato do Rosto</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {FACE_SHAPES.map((fs) => (
                          <button
                            key={fs.id}
                            type="button"
                            onClick={() =>
                              updateAppearance((a) => ({ ...a, face: { ...a.face, shape: fs.id } }))
                            }
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium ${
                              draft.appearance.face.shape === fs.id
                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                : 'border-slate-800 bg-slate-950 text-slate-300'
                            }`}
                          >
                            {fs.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(
                      [
                        ['jawWidth', 'Largura do Maxilar', -1, 1, 0.05],
                        ['chinLength', 'Comprimento do Queixo', -1, 1, 0.05],
                        ['cheekboneProminence', 'Maçãs do Rosto', -1, 1, 0.05],
                        ['foreheadHeight', 'Altura da Testa', -1, 1, 0.05],
                        ['noseWidth', 'Largura do Nariz', -1, 1, 0.05],
                        ['noseBridge', 'Ponte Nasal', -1, 1, 0.05],
                        ['mouthWidth', 'Largura da Boca', -1, 1, 0.05],
                        ['browTilt', 'Expressão das Sobrancelhas', -1, 1, 0.05],
                        ['eyeSize', 'Tamanho dos Olhos', 0.85, 1.18, 0.02],
                      ] as const
                    ).map(([key, label, min, max, step]) => (
                      <div key={key}>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                          <span>{label}</span>
                          <span className="font-mono text-cyan-300">
                            {Number(draft.appearance.face[key]).toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={draft.appearance.face[key]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateAppearance((a) => ({
                              ...a,
                              face: { ...a.face, [key]: val },
                            }));
                          }}
                          className="w-full accent-cyan-400"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {creatorSubTab === 'skin' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1.5">Tom de Pele Natural</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {SKIN_TONES.map((st) => (
                          <button
                            key={st.hex}
                            type="button"
                            onClick={() =>
                              updateAppearance((a) => ({ ...a, skin: { ...a.skin, toneHex: st.hex } }))
                            }
                            className={`p-1.5 rounded-lg border flex items-center gap-2 text-[11px] ${
                              draft.appearance.skin.toneHex === st.hex
                                ? 'border-cyan-400 bg-slate-800'
                                : 'border-slate-800 bg-slate-950'
                            }`}
                          >
                            <span
                              className="w-4 h-4 rounded-sm shrink-0 border border-white/20"
                              style={{ backgroundColor: st.hex }}
                            />
                            <span className="truncate">{st.label.split(' ')[0]}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1.5">Cor dos Olhos</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {EYE_COLORS.map((ec) => (
                          <button
                            key={ec.hex}
                            type="button"
                            onClick={() =>
                              updateAppearance((a) => ({ ...a, eyes: { ...a.eyes, colorHex: ec.hex } }))
                            }
                            className={`p-1.5 rounded-lg border flex items-center gap-2 text-[11px] ${
                              draft.appearance.eyes.colorHex === ec.hex
                                ? 'border-cyan-400 bg-slate-800'
                                : 'border-slate-800 bg-slate-950'
                            }`}
                          >
                            <span
                              className="w-4 h-4 rounded-full shrink-0 border border-white/20"
                              style={{ backgroundColor: ec.hex }}
                            />
                            <span className="truncate">{ec.label.split(' ')[0]}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Marca Facial / Cicatriz / Implante</label>
                      <select
                        value={draft.appearance.skin.facialMark}
                        onChange={(e) =>
                          updateAppearance((a) => ({
                            ...a,
                            skin: {
                              ...a.skin,
                              facialMark: e.target.value as CharacterProfile['appearance']['skin']['facialMark'],
                            },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                      >
                        <option value="nenhuma">Rosto Limpo</option>
                        <option value="cicatriz-sobrancelha">Cicatriz de Combate</option>
                        <option value="pintura-tatica">Pintura Tática de Fronteira</option>
                        <option value="implante-neural">Implante Neural Luminoso</option>
                      </select>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                        <span>Desgaste Climático da Pele</span>
                        <span className="font-mono text-cyan-300">
                          {Math.round(draft.appearance.skin.weathering * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={draft.appearance.skin.weathering}
                        onChange={(e) =>
                          updateAppearance((a) => ({
                            ...a,
                            skin: { ...a.skin, weathering: Number(e.target.value) },
                          }))
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>
                  </div>
                )}

                {creatorSubTab === 'hair' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Estilo de Cabelo</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {HAIR_STYLES.map((hs) => (
                          <button
                            key={hs.id}
                            type="button"
                            onClick={() =>
                              updateAppearance((a) => ({ ...a, hair: { ...a.hair, style: hs.id } }))
                            }
                            className={`py-1.5 px-2 rounded-lg border text-[11px] text-left ${
                              draft.appearance.hair.style === hs.id
                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                                : 'border-slate-800 bg-slate-950 text-slate-300'
                            }`}
                          >
                            {hs.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1.5">Cor do Cabelo & Barba</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {HAIR_COLORS.map((hc) => (
                          <button
                            key={hc.hex}
                            type="button"
                            onClick={() =>
                              updateAppearance((a) => ({ ...a, hair: { ...a.hair, colorHex: hc.hex } }))
                            }
                            className={`p-1.5 rounded-lg border flex items-center gap-2 text-[11px] ${
                              draft.appearance.hair.colorHex === hc.hex
                                ? 'border-cyan-400 bg-slate-800'
                                : 'border-slate-800 bg-slate-950'
                            }`}
                          >
                            <span
                              className="w-4 h-4 rounded-sm shrink-0 border border-white/20"
                              style={{ backgroundColor: hc.hex }}
                            />
                            <span className="truncate">{hc.label.split(' ')[0]}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Barba / Pelos Faciais</label>
                      <select
                        value={draft.appearance.hair.beardStyle}
                        onChange={(e) =>
                          updateAppearance((a) => ({
                            ...a,
                            hair: {
                              ...a.hair,
                              beardStyle: e.target.value as CharacterProfile['appearance']['hair']['beardStyle'],
                            },
                          }))
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                      >
                        {BEARD_STYLES.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {creatorSubTab === 'body' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Porte Físico</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {BODY_BUILDS.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() =>
                              updateAppearance((a) => ({ ...a, body: { ...a.body, build: b.id } }))
                            }
                            className={`py-2 rounded-lg border text-xs font-semibold ${
                              draft.appearance.body.build === b.id
                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                : 'border-slate-800 bg-slate-950 text-slate-300'
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(
                      [
                        ['heightMeters', 'Altura Realista (m)', 1.62, 1.96, 0.01],
                        ['shoulderScale', 'Largura dos Ombros', 0.88, 1.18, 0.02],
                        ['torsoScale', 'Estrutura do Torso', 0.88, 1.16, 0.02],
                        ['limbScale', 'Proporção dos Membros', 0.9, 1.12, 0.02],
                      ] as const
                    ).map(([key, label, min, max, step]) => (
                      <div key={key}>
                        <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                          <span>{label}</span>
                          <span className="font-mono text-cyan-300">
                            {Number(draft.appearance.body[key]).toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={draft.appearance.body[key]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateAppearance((a) => ({
                              ...a,
                              body: { ...a.body, [key]: val },
                            }));
                          }}
                          className="w-full accent-cyan-400"
                        />
                      </div>
                    ))}

                    <div className="pt-2 border-t border-slate-800">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Importar Modelo Humano Externo (.GLB / .GLTF opcional)
                      </label>
                      <label className="cursor-pointer flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-dashed border-slate-700 hover:border-cyan-400 text-xs text-slate-300">
                        <FolderPlus className="w-4 h-4 text-cyan-300" />
                        <span>Selecionar arquivo .glb/.gltf local</span>
                        <input
                          type="file"
                          accept=".glb,.gltf"
                          onChange={handleUploadGltf}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {creatorSubTab === 'gear' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Conjunto / Armadura</label>
                      <select
                        value={draft.equipment.outfitId}
                        onChange={(e) =>
                          updateEquipment({ outfitId: e.target.value as CharacterProfile['equipment']['outfitId'] })
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                      >
                        {OUTFITS_CATALOG.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label} ({o.category})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Traje Ambiental (Sobrevivência)</label>
                      <select
                        value={draft.equipment.suitEnvId}
                        onChange={(e) =>
                          updateEquipment({ suitEnvId: e.target.value as EnvironmentalSuitId })
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                      >
                        {ENVIRONMENTAL_SUITS_CATALOG.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} — {s.tierLabel}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Capacete / Elmo</label>
                      <select
                        value={draft.equipment.helmetId}
                        onChange={(e) =>
                          updateEquipment({ helmetId: e.target.value as CharacterProfile['equipment']['helmetId'] })
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                      >
                        {HELMETS_CATALOG.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                      <span className="text-xs text-slate-300">Visor Selado (EVA / Vácuo)</span>
                      <button
                        type="button"
                        disabled={draft.equipment.helmetId === 'none'}
                        onClick={() => updateEquipment({ visorClosed: !draft.equipment.visorClosed })}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                          draft.equipment.visorClosed
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        } disabled:opacity-40`}
                      >
                        {draft.equipment.visorClosed ? 'Fechado' : 'Aberto'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Luvas</label>
                        <select
                          value={draft.equipment.glovesId}
                          onChange={(e) =>
                            updateEquipment({ glovesId: e.target.value as CharacterProfile['equipment']['glovesId'] })
                          }
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white"
                        >
                          {GLOVES_CATALOG.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Botas</label>
                        <select
                          value={draft.equipment.bootsId}
                          onChange={(e) =>
                            updateEquipment({ bootsId: e.target.value as CharacterProfile['equipment']['bootsId'] })
                          }
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white"
                        >
                          {BOOTS_CATALOG.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Acessório Dorsal / Manto</label>
                      <select
                        value={draft.equipment.accessoryId}
                        onChange={(e) =>
                          updateEquipment({ accessoryId: e.target.value as CharacterProfile['equipment']['accessoryId'] })
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                      >
                        {ACCESSORIES_CATALOG.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Equipamento / Arma Principal</label>
                      <select
                        value={draft.equipment.weaponToolId}
                        onChange={(e) =>
                          updateEquipment({ weaponToolId: e.target.value as CharacterProfile['equipment']['weaponToolId'] })
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                      >
                        {WEAPONS_CATALOG.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">Cor Armadura</label>
                        <input
                          type="color"
                          value={draft.equipment.armorTintHex}
                          onChange={(e) => updateEquipment({ armorTintHex: e.target.value })}
                          className="w-full h-8 rounded bg-slate-950 border border-slate-700 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">Cor Tecido</label>
                        <input
                          type="color"
                          value={draft.equipment.clothTintHex}
                          onChange={(e) => updateEquipment({ clothTintHex: e.target.value })}
                          className="w-full h-8 rounded bg-slate-950 border border-slate-700 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">Energia / Visor</label>
                        <input
                          type="color"
                          value={draft.equipment.accentHex}
                          onChange={(e) => updateEquipment({ accentHex: e.target.value })}
                          className="w-full h-8 rounded bg-slate-950 border border-slate-700 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'saved' && (
              <div className="space-y-2.5">
                {savedCharacters.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-center space-y-2">
                    <p className="text-xs text-slate-400">
                      Nenhum personagem personalizado salvo ainda. Crie um no Criador e clique em "Salvar na Lista".
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('creator')}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 text-xs font-semibold"
                    >
                      Abrir Criador
                    </button>
                  </div>
                ) : (
                  savedCharacters.map((sc) => {
                    const scClass = getCharacterClassDef(sc.classId);
                    const active = draft.id === sc.id;
                    return (
                      <div
                        key={sc.id}
                        onClick={() => setDraft(cloneCharacterProfile(sc))}
                        className={`cursor-pointer rounded-xl border p-3 flex items-center justify-between gap-2 ${
                          active
                            ? 'border-cyan-400 bg-cyan-950/35'
                            : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">{sc.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {scClass.name} · {sc.appearance.body.heightMeters.toFixed(2)}m ·{' '}
                            {getEnvironmentalSuitDef(sc.equipment.suitEnvId).name}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSavedCharacter(sc.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800"
                          title="Remover personagem salvo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Center Unobstructed 3D Turntable Stage */}
        <main className="relative flex-1 min-h-[280px] bg-slate-950 flex flex-col">
          <div ref={previewMountRef} className="flex-1 w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Bottom Clean Stage Bar (outside central character) */}
          <div className="shrink-0 border-t border-slate-800 bg-slate-900 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1">Pose:</span>
              {POSE_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreviewPose(p.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium ${
                    previewPose === p.id
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                <Sun className="w-3.5 h-3.5 text-amber-300 ml-1" />
                {(Object.keys(LIGHTING_PRESETS) as StudioLightingId[]).map((lid) => (
                  <button
                    key={lid}
                    type="button"
                    onClick={() => setLightingId(lid)}
                    className={`px-2 py-1 rounded text-[10px] font-semibold ${
                      lightingId === lid ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {LIGHTING_PRESETS[lid].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                <Camera className="w-3.5 h-3.5 text-cyan-300 ml-1" />
                <button
                  type="button"
                  onClick={() => applyCameraFocus('full')}
                  className={`px-2 py-1 rounded text-[10px] font-semibold ${
                    cameraFocus === 'full' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Corpo
                </button>
                <button
                  type="button"
                  onClick={() => applyCameraFocus('face')}
                  className={`px-2 py-1 rounded text-[10px] font-semibold ${
                    cameraFocus === 'face' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Rosto
                </button>
                <button
                  type="button"
                  onClick={() => stepZoom(0.8)}
                  className="p-1 text-slate-300 hover:text-white"
                  title="Aproximar câmera"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepZoom(1.25)}
                  className="p-1 text-slate-300 hover:text-white"
                  title="Afastar câmera"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* Right Summary Panel: Class, Suit Protection, Attributes, Art Direction */}
        <aside className="hidden xl:flex w-[310px] shrink-0 border-l border-slate-800 bg-slate-900 flex-col overflow-y-auto p-4 space-y-4">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-cyan-400 font-semibold">
              Perfil Selecionado
            </div>
            <h2 className="text-lg font-bold text-white mt-0.5">{validation.profile.name}</h2>
            <p className="text-xs text-slate-400">
              {clsDef.name} · {clsDef.subtitle}
            </p>
            <p className="text-[11px] text-slate-300 mt-2 leading-relaxed">{clsDef.description}</p>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <div className="text-[11px] font-semibold text-slate-200 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Atributos & Bônus Reais
            </div>
            <div className="space-y-1.5">
              {(
                [
                  ['Vitalidade', draft.attributes.vitality],
                  ['Força / Combate', draft.attributes.strength],
                  ['Agilidade / Jetpack', draft.attributes.agility],
                  ['Ciência / Scan', draft.attributes.science],
                  ['Engenharia', draft.attributes.engineering],
                  ['Pilotagem / Nave', draft.attributes.piloting],
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">{label}</span>
                    <span className="font-mono text-slate-200">{val}/10</span>
                  </div>
                  <div className="h-1.5 rounded bg-slate-950 overflow-hidden">
                    <div className="h-full bg-cyan-400" style={{ width: `${val * 10}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <div className="text-[11px] font-semibold text-slate-200 mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-400" /> Proteção Ambiental do Traje
            </div>
            <div className="text-xs font-medium text-emerald-300">{suitDef.name}</div>
            <p className="text-[11px] text-slate-400 mt-1">{suitDef.description}</p>
            <div className="grid grid-cols-2 gap-1.5 mt-2 text-[10px]">
              <div className="bg-slate-950 border border-slate-800 rounded px-2 py-1">
                Calor: <span className="text-amber-300 font-mono">{Math.round(suitDef.protection.heat * 100)}%</span>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded px-2 py-1">
                Frio: <span className="text-sky-300 font-mono">{Math.round(suitDef.protection.cold * 100)}%</span>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded px-2 py-1">
                Vácuo: <span className="text-indigo-300 font-mono">{Math.round(suitDef.protection.vacuum * 100)}%</span>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded px-2 py-1">
                Tóxico: <span className="text-lime-300 font-mono">{Math.round(suitDef.protection.toxic * 100)}%</span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <label className="block text-[11px] font-semibold text-slate-200 mb-1.5">
              Direção Artística Global
            </label>
            <select
              value={aaaGraphics.artStyle}
              onChange={(e) =>
                onChangeAaaGraphics({ ...aaaGraphics, artStyle: e.target.value as ArtStylePreset })
              }
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
            >
              {ART_STYLES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </aside>
      </div>
    </div>
  );
};
