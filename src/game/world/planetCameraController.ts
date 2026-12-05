/**
 * Sincronização Unificada de Física em Passo Fixo (Fixed Timestep) e Câmera.
 *
 * Opera diretamente sobre o controlador existente (OrbitControls em modo planar e
 * SphericalPlanetController em modo esférico) sem criar um segundo controlador concorrente.
 * Garante:
 *  - Passo físico determinístico desacoplado do framerate (FIXED_DT = 1/60s)
 *  - Pulo/queda coerentes com a gravidade real do planeta (g = GM / R²)
 *  - Translação acoplada entre alvo e câmera sem conflito entre damping e lerp duplo
 *  - Suporte contínuo à orientação radial local sobre planetas esféricos
 */

import * as THREE from 'three';

export const FIXED_PHYSICS_DT = 1 / 60;
export const MAX_FRAME_ACCUM_DT = 0.1;
export const MAX_PHYSICS_SUBSTEPS = 5;

const _offset = new THREE.Vector3();
const _prevUp = new THREE.Vector3(0, 1, 0);
const _targetUp = new THREE.Vector3(0, 1, 0);
const _deltaRot = new THREE.Quaternion();
const _desiredCamPos = new THREE.Vector3();

export interface GravityJumpMetrics {
  gravityMs2: number;
  jumpVelocityMs: number;
  expectedMaxJumpHeightM: number;
  expectedAirTimeSec: number;
}

/**
 * Calcula parâmetros de pulo e aceleração gravitacional a partir de g = GM/R² (em g terrestre).
 * Planetas de baixa gravidade saltam proporcionalmente mais alto e passam mais tempo no ar;
 * mundos massivos puxam mais rápido mantendo estabilidade física.
 */
export function computeGravityJumpMetrics(
  gravityG: number,
  dualGravityFactor = 1.0,
  formJumpMultiplier = 1.0,
): GravityJumpMetrics {
  const clampedG = Math.max(0.08, Math.min(3.5, Number.isFinite(gravityG) ? gravityG : 1.0));
  const effG = clampedG / Math.max(0.5, dualGravityFactor);
  const gravityMs2 = 9.81 * effG;
  // Impulso de salto em 1g ≈ 6.26 m/s → ~2.0m de altura em 1g, escalado em baixa gravidade
  const baseJumpSpeed = 6.26 * Math.sqrt(Math.max(0.45, Math.min(2.4, Math.pow(effG, -0.35)))) * formJumpMultiplier;
  const expectedMaxJumpHeightM = (baseJumpSpeed * baseJumpSpeed) / (2 * gravityMs2);
  const expectedAirTimeSec = (2 * baseJumpSpeed) / gravityMs2;
  return {
    gravityMs2,
    jumpVelocityMs: baseJumpSpeed,
    expectedMaxJumpHeightM,
    expectedAirTimeSec,
  };
}

export class FixedStepAccumulator {
  private accumulator = 0;

  reset(): void {
    this.accumulator = 0;
  }

  /**
   * Acumula delta de renderização e executa N passos físicos fixos determinísticos.
   * Retorna quantos passos foram executados e a fração residual `alpha` em [0, 1).
   */
  advance(
    frameDt: number,
    onStep: (fixedDt: number, stepIndex: number) => void,
  ): { stepsExecuted: number; alpha: number } {
    const safeDt = Math.max(0, Math.min(MAX_FRAME_ACCUM_DT, Number.isFinite(frameDt) ? frameDt : 0));
    this.accumulator += safeDt;
    let stepsExecuted = 0;
    while (this.accumulator >= FIXED_PHYSICS_DT && stepsExecuted < MAX_PHYSICS_SUBSTEPS) {
      onStep(FIXED_PHYSICS_DT, stepsExecuted);
      this.accumulator -= FIXED_PHYSICS_DT;
      stepsExecuted += 1;
    }
    if (stepsExecuted >= MAX_PHYSICS_SUBSTEPS && this.accumulator > FIXED_PHYSICS_DT) {
      this.accumulator = FIXED_PHYSICS_DT * 0.5;
    }
    return {
      stepsExecuted,
      alpha: this.accumulator / FIXED_PHYSICS_DT,
    };
  }
}

export interface CameraFollowTarget {
  position: THREE.Vector3;
  up: THREE.Vector3;
}

export interface ControlsFollowTarget {
  target: THREE.Vector3;
  update: () => boolean | void;
}

export interface PlanetCameraSyncState {
  initialized: boolean;
  smoothedTargetX: number;
  smoothedTargetY: number;
  smoothedTargetZ: number;
  lastUp: THREE.Vector3;
  presetTransitionActive: boolean;
  presetOffset: THREE.Vector3;
  /** Rastreamento de diagnóstico para testes: registra maior desvio de órbita sem input. */
  lastTargetGap: number;
}

export function createPlanetCameraSyncState(): PlanetCameraSyncState {
  return {
    initialized: false,
    smoothedTargetX: 0,
    smoothedTargetY: 0.9,
    smoothedTargetZ: 0,
    lastUp: new THREE.Vector3(0, 1, 0),
    presetTransitionActive: false,
    presetOffset: new THREE.Vector3(0, 2.8, 6.4),
    lastTargetGap: 0,
  };
}

/**
 * Sincroniza a única câmera e seu OrbitControls com a posição autoritativa do jogador
 * após a resolução física do frame — eliminando completamente o cabo de guerra entre
 * `camera.position += delta`, `controls.target.lerp(...)` e `OrbitControls.damping`.
 *
 * Estratégia:
 *  - X e Z do alvo acompanham exatamente a posição do jogador (zero atraso horizontal),
 *    enquanto Y usa amortecimento exponencial para absorver degraus/declives sem tremer.
 *  - O vetor de deslocamento exato do alvo (dX, dY, dZ) é aplicado igualmente a `camera.position`
 *    e a `controls.target`, mantendo distância/ângulo orbital estáveis enquanto o jogador anda.
 *  - Em gravidade esférica (`upVector` não vertical), a câmera rotaciona suavemente seu vetor `up`
 *    e seu offset orbital junto à normal da superfície sem flips.
 */
export function syncUnifiedPlanetCamera(params: {
  state: PlanetCameraSyncState;
  camera: CameraFollowTarget;
  controls: ControlsFollowTarget;
  playerPos: { x: number; y: number; z: number; yaw?: number };
  dt: number;
  focusHeightOffset?: number;
  upVector?: { x: number; y: number; z: number };
}): void {
  const { state, camera, controls, playerPos, dt } = params;
  const focusYOffset = params.focusHeightOffset ?? 0.9;
  const safeDt = Math.max(0.0001, Math.min(0.1, dt));

  const targetX = playerPos.x;
  const targetY = playerPos.y + focusYOffset;
  const targetZ = playerPos.z;

  if (!state.initialized) {
    state.initialized = true;
    state.smoothedTargetX = targetX;
    state.smoothedTargetY = targetY;
    state.smoothedTargetZ = targetZ;
    if (params.upVector) {
      state.lastUp.set(params.upVector.x, params.upVector.y, params.upVector.z).normalize();
      camera.up.copy(state.lastUp);
    } else {
      state.lastUp.set(0, 1, 0);
      camera.up.set(0, 1, 0);
    }
    controls.target.set(targetX, targetY, targetZ);
    controls.update();
    state.lastTargetGap = 0;
    return;
  }

  // Alinhamento opcional de gravidade esférica (transporte paralelo suave)
  if (params.upVector) {
    _targetUp.set(params.upVector.x, params.upVector.y, params.upVector.z).normalize();
    _prevUp.copy(state.lastUp);
    const upAlpha = 1 - Math.exp(-10 * safeDt);
    state.lastUp.lerp(_targetUp, upAlpha).normalize();
    camera.up.copy(state.lastUp);

    if (_prevUp.distanceToSquared(state.lastUp) > 1e-10) {
      _deltaRot.setFromUnitVectors(_prevUp, state.lastUp);
      _offset.subVectors(camera.position, controls.target).applyQuaternion(_deltaRot);
      camera.position.copy(controls.target).add(_offset);
    }
  }

  // Preserva o offset orbital atual do usuário relativo ao `controls.target` antes de mover
  _offset.subVectors(camera.position, controls.target);

  // Alvo X/Z acompanha imediatamente sem lag; apenas Y suaviza variações bruscas de degrau/declive
  const ySmooth = 1 - Math.exp(-18 * safeDt);
  const nextX = targetX;
  const nextZ = targetZ;
  const nextY = state.smoothedTargetY + (targetY - state.smoothedTargetY) * ySmooth;

  // Se o salto ou queda for grande (> 1.4m de defasagem), acompanha mais rápido para não perder o personagem
  const finalY = Math.abs(targetY - nextY) > 1.4 ? targetY - Math.sign(targetY - nextY) * 1.4 : nextY;

  state.smoothedTargetX = nextX;
  state.smoothedTargetY = finalY;
  state.smoothedTargetZ = nextZ;

  controls.target.set(nextX, finalY, nextZ);
  camera.position.copy(controls.target).add(_offset);

  if (state.presetTransitionActive) {
    const yaw = playerPos.yaw ?? 0;
    _desiredCamPos.set(
      nextX - Math.sin(yaw) * state.presetOffset.z,
      finalY - focusYOffset + state.presetOffset.y,
      nextZ - Math.cos(yaw) * state.presetOffset.z,
    );
    camera.position.lerp(_desiredCamPos, 1 - Math.exp(-7 * safeDt));
    if (camera.position.distanceTo(_desiredCamPos) < 0.2) {
      state.presetTransitionActive = false;
    }
  }

  controls.update();
  state.lastTargetGap = controls.target.distanceTo(
    _desiredCamPos.set(targetX, targetY, targetZ),
  );
}
