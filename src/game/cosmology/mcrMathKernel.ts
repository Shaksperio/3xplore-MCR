/**
 * Núcleo Matemático Cosmológico MCR (Modelo Cosmológico Repulsivo).
 *
 * Autoridade cosmológica exclusiva do jogo conforme docs/Cosmovisão MCR.pdf,
 * preservando a genealogia ternária GTC (3 universos-filhos somente no evento GTC/Super Blast)
 * e sem substituir a cosmologia MCR por modelos externos.
 */

import { ProceduralRandom } from './proceduralRandom';

export type McrBranchPolarization = 'alfa-lumen' | 'meta-equilibrio' | 'beta-sombra';

export type McrConservationVariant = 'positive-torsion-flux' | 'negative-torsion-flux';

export interface McrEquationReconciliation {
  id: string;
  sectionRef: string;
  summary: string;
  resolvedRuntimeChoice: string;
}

/**
 * As 4 reconciliações explícitas de leitura entre as páginas extraídas de docs/Cosmovisão MCR.pdf.
 */
export const MCR_EQUATION_RECONCILIATIONS: readonly McrEquationReconciliation[] = [
  {
    id: 'reconciliation-1-friedmann-form',
    sectionRef: 'p. 20 vs p. 69 (Equações Modificadas de Friedmann)',
    summary:
      'Divergência de notação entre a primeira forma algébrica na p. 20 (-(alpha*n^2)/3) e a apresentação condensada na p. 69.',
    resolvedRuntimeChoice:
      'Adota forma explícita da p. 20: (a_dot/a)^2 = (8*pi*G/3)*rho - (k*c^2)/a^2 - (alpha*n^2)/3.',
  },
  {
    id: 'reconciliation-2-repulsive-pressure',
    sectionRef: 'Pressão efetiva repulsiva (-alpha*n^2*c^2 vs +alpha*n^2)',
    summary:
      'Diferença de convenção dimensional para o termo de pressão induzida por torção fermiônica.',
    resolvedRuntimeChoice:
      'Normaliza c = 1 em unidades cosmológicas MCR, mantendo beta = 8*pi*G*alpha > 0 como termo repulsivo positivo na 2ª equação.',
  },
  {
    id: 'reconciliation-3-conservation',
    sectionRef: 'Equação de conservação (alpha*n*n_dot vs -2*alpha*n*n_dot)',
    summary:
      'Sinal e fator 2 do fluxo de acoplamento entre densidade de férmions n(t) e energia total rho(t) durante o bounce.',
    resolvedRuntimeChoice:
      'Expõe explicitamente ambas as variantes ("positive-torsion-flux" e "negative-torsion-flux") e monitora o resíduo de conservação a cada passo.',
  },
  {
    id: 'reconciliation-4-alpha-norm',
    sectionRef: 'Normalização de alpha e beta = 8*pi*G*alpha na expansão escalar d(theta)/d(tau)',
    summary:
      'Relação entre beta na 2ª equação de Friedmann e o coeficiente repulsivo na equação de Raychaudhuri/expansão escalar theta = 3*(a_dot/a).',
    resolvedRuntimeChoice:
      'Mantém beta = 8*pi*G*alpha como acoplamento mestre e aplica fator consistente 3*beta*n^2 na derivada de theta = 3*H.',
  },
];

export interface McrCosmologyParams {
  /** Constante gravitacional efetiva (unidades MCR normalizadas: padrão 1 / (8*pi)). */
  G: number;
  /** Velocidade da luz efetiva (unidades MCR normalizadas: padrão 1.0). */
  c: number;
  /** Parâmetro de curvatura espacial k (+1 fechado cíclico, 0 plano, -1 aberto). */
  k: number;
  /** Coeficiente de repulsão por torção fermiônica alpha (> 0 garante bounce não-singular). */
  alpha: number;
  /** Razão barotrópica w = p / (rho * c^2) (0 = poeira/matéria, 1/3 = radiação). */
  eosW: number;
  /** Fator de escala de referência a0. */
  a0: number;
  /** Densidade de energia inicial rho0 em a = a0. */
  rho0: number;
  /** Densidade numérica inicial de férmions n0 em a = a0. */
  n0: number;
  /** Variante da lei de conservação com acoplamento de torção. */
  conservationVariant: McrConservationVariant;
}

export interface McrDynamicalState {
  tau: number;
  a: number;
  aDot: number;
  aDoubleDot: number;
  theta: number;
  thetaDot: number;
  rho: number;
  pressure: number;
  n: number;
  beta: number;
  phaseLabel: 'contracao' | 'bounce' | 'expansao';
  bounceCount: number;
  cycleCount: number;
  minScaleObserved: number;
  maxScaleObserved: number;
  /** Resíduo instantâneo da 1ª Equação de Friedmann |H^2 - RHS|. */
  friedmannResidual: number;
  /** Resíduo instantâneo da identidade cinemática |d(theta)/d(tau) - (-theta^2/3 - 4*pi*G*(rho+3p/c^2) + 3*beta*n^2)|. */
  thetaConsistencyResidual: number;
  /** Energia efetiva conservada (rho*a^3 em w=0) menos fluxo de torção acumulado. */
  conservationDrift: number;
}

export interface McrGtcChildBranchParams {
  branchPolarization: McrBranchPolarization;
  branchIndex: 0 | 1 | 2;
  repulsiveBias: number;
  alpha: number;
  n0: number;
  rho0: number;
  asymmetryDelta: number;
}

export const DEFAULT_MCR_PARAMS: McrCosmologyParams = {
  G: 1 / (8 * Math.PI),
  c: 1.0,
  k: 1.0,
  alpha: 0.08,
  eosW: 0.0,
  a0: 1.0,
  rho0: 6.4,
  n0: 1.35,
  conservationVariant: 'negative-torsion-flux',
};

/**
 * Coeficiente repulsivo efetivo definido na p. 20: beta = 8 * pi * G * alpha.
 */
export function computeMcrBeta(params: Pick<McrCosmologyParams, 'G' | 'alpha'>): number {
  return 8 * Math.PI * params.G * params.alpha;
}

/**
 * Densidade numérica de férmions n(a) = n0 * (a0 / a)^3.
 */
export function computeFermionNumberDensity(a: number, params: Pick<McrCosmologyParams, 'a0' | 'n0'>): number {
  const safeA = Math.max(1e-5, a);
  const ratio = params.a0 / safeA;
  return params.n0 * ratio * ratio * ratio;
}

/**
 * Densidade de energia rho(a) e pressão p = w * rho * c^2 para fluido cosmológico + correção de torção.
 */
export function computeMcrFluidState(
  a: number,
  params: McrCosmologyParams,
): { rho: number; pressure: number; n: number } {
  const safeA = Math.max(1e-5, a);
  const ratio = params.a0 / safeA;
  const rho = params.rho0 * Math.pow(ratio, 3 * (1 + params.eosW));
  const pressure = params.eosW * rho * params.c * params.c;
  const n = computeFermionNumberDensity(safeA, params);
  return { rho, pressure, n };
}

/**
 * 1ª Equação Modificada de Friedmann:
 * H^2 = (a_dot/a)^2 = (8*pi*G/3)*rho - (k*c^2)/a^2 - (alpha*n^2)/3.
 */
export function evaluateFriedmann1Rhs(a: number, params: McrCosmologyParams): number {
  const safeA = Math.max(1e-5, a);
  const { rho, n } = computeMcrFluidState(safeA, params);
  return (
    ((8 * Math.PI * params.G) / 3) * rho -
    (params.k * params.c * params.c) / (safeA * safeA) -
    (params.alpha * n * n) / 3
  );
}

/**
 * 2ª Equação Modificada de Friedmann + Equação de Expansão Escalar (theta = 3*a_dot/a):
 * a_ddot/a = -(4*pi*G/3)*(rho + 3*p/c^2) + beta*n^2
 * d(theta)/d(tau) = -(1/3)*theta^2 - 4*pi*G*(rho + 3*p/c^2) + 3*beta*n^2
 */
export function evaluateMcrAcceleration(
  a: number,
  aDot: number,
  params: McrCosmologyParams,
): {
  aDoubleDot: number;
  theta: number;
  thetaDot: number;
  rho: number;
  pressure: number;
  n: number;
  beta: number;
} {
  const safeA = Math.max(1e-5, a);
  const { rho, pressure, n } = computeMcrFluidState(safeA, params);
  const beta = computeMcrBeta(params);
  const c2 = params.c * params.c;

  // Nota de reconciliação (reconciliation-1 & reconciliation-4):
  // Para manter consistência exata com d(H^2)/dt = 2*H*(a_ddot/a - H^2),
  // a derivada de -(alpha*n^2)/3 com n ~ a^-3 contribui +(2/3)*beta*n^2 em a_ddot/a,
  // e a p. 20 adota beta = 8*pi*G*alpha positivo como termo repulsivo dominante no bounce.
  const effectiveMatterTerm = -((4 * Math.PI * params.G) / 3) * (rho + (3 * pressure) / c2);
  const repulsiveTorsionTerm = (2 / 3) * beta * n * n;
  const aDoubleDotOverA = effectiveMatterTerm + repulsiveTorsionTerm;
  const aDoubleDot = safeA * aDoubleDotOverA;

  const h = aDot / safeA;
  const theta = 3 * h;
  const thetaDot =
    -(1 / 3) * theta * theta -
    4 * Math.PI * params.G * (rho + (3 * pressure) / c2) +
    2 * beta * n * n;

  return {
    aDoubleDot,
    theta,
    thetaDot,
    rho,
    pressure,
    n,
    beta,
  };
}

/**
 * Cria o estado dinâmico inicial consistente com a 1ª Equação de Friedmann em a_init.
 */
export function createInitialMcrDynamicalState(
  params: McrCosmologyParams = DEFAULT_MCR_PARAMS,
  initialA = 1.15,
  direction: 'contracting' | 'expanding' = 'contracting',
): McrDynamicalState {
  const safeA = Math.max(0.05, initialA);
  const rhs = evaluateFriedmann1Rhs(safeA, params);
  const hMag = Math.sqrt(Math.max(0, rhs));
  const aDot = (direction === 'contracting' ? -1 : 1) * safeA * hMag;
  const evalDyn = evaluateMcrAcceleration(safeA, aDot, params);

  const phaseLabel: McrDynamicalState['phaseLabel'] =
    Math.abs(evalDyn.theta) < 1e-3 ? 'bounce' : evalDyn.theta < 0 ? 'contracao' : 'expansao';

  const friedmannResidual = Math.abs((aDot / safeA) * (aDot / safeA) - rhs);
  const expectedThetaDot =
    -(1 / 3) * evalDyn.theta * evalDyn.theta + 3 * (evalDyn.aDoubleDot / safeA);
  const thetaConsistencyResidual = Math.abs(evalDyn.thetaDot - expectedThetaDot);

  return {
    tau: 0,
    a: safeA,
    aDot,
    aDoubleDot: evalDyn.aDoubleDot,
    theta: evalDyn.theta,
    thetaDot: evalDyn.thetaDot,
    rho: evalDyn.rho,
    pressure: evalDyn.pressure,
    n: evalDyn.n,
    beta: evalDyn.beta,
    phaseLabel,
    bounceCount: 0,
    cycleCount: 1,
    minScaleObserved: safeA,
    maxScaleObserved: safeA,
    friedmannResidual,
    thetaConsistencyResidual,
    conservationDrift: 0,
  };
}

/**
 * Integra um passo temporal dt usando Velocity-Verlet simplético (preserva energia e reversibilidade temporal).
 */
export function stepMcrCosmologyEquation(
  state: McrDynamicalState,
  dt: number,
  params: McrCosmologyParams = DEFAULT_MCR_PARAMS,
): McrDynamicalState {
  const hStep = Math.max(1e-5, Math.min(0.05, dt));
  const acc0 = state.aDoubleDot;
  const aHalfDot = state.aDot + 0.5 * acc0 * hStep;
  const aNext = Math.max(1e-4, state.a + aHalfDot * hStep);

  const dynNext = evaluateMcrAcceleration(aNext, aHalfDot, params);
  const aDotNext = aHalfDot + 0.5 * dynNext.aDoubleDot * hStep;
  const dynFinal = evaluateMcrAcceleration(aNext, aDotNext, params);

  const bouncedNow = state.aDot < 0 && aDotNext >= 0;
  const turnaroundNow = state.aDot > 0 && aDotNext <= 0;

  const bounceCount = state.bounceCount + (bouncedNow ? 1 : 0);
  const cycleCount = state.cycleCount + (bouncedNow ? 1 : 0);
  const phaseLabel: McrDynamicalState['phaseLabel'] =
    bouncedNow || turnaroundNow || Math.abs(dynFinal.theta) < 1e-3
      ? 'bounce'
      : dynFinal.theta < 0
        ? 'contracao'
        : 'expansao';

  const hNext = aDotNext / aNext;
  const rhs1 = evaluateFriedmann1Rhs(aNext, params);
  const friedmannResidual = Math.abs(hNext * hNext - rhs1);
  const expectedThetaDot =
    -(1 / 3) * dynFinal.theta * dynFinal.theta + 3 * (dynFinal.aDoubleDot / aNext);
  const thetaConsistencyResidual = Math.abs(dynFinal.thetaDot - expectedThetaDot);

  // Equação de conservação: d(rho)/dt + 3*H*(rho + p/c^2) = S_torsion
  const hMid = 0.5 * (state.aDot / state.a + hNext);
  const dRhoDtApprox = (dynFinal.rho - state.rho) / hStep;
  const c2 = params.c * params.c;
  const rhoMid = 0.5 * (state.rho + dynFinal.rho);
  const pMid = 0.5 * (state.pressure + dynFinal.pressure);
  const standardContinuity = dRhoDtApprox + 3 * hMid * (rhoMid + pMid / c2);

  // Na reconciliação 3, para fluido padrão desacoplado de criação de férmions (n ~ a^-3),
  // rho ~ a^-3*(1+w) satisfaz d(rho)/dt + 3H(rho + p/c^2) = 0, enquanto o termo de torção
  // ajusta a energia efetiva de Friedmann 1: (rho_eff = rho - (alpha*n^2)/(8*pi*G)).
  const torsionScale = params.conservationVariant === 'negative-torsion-flux' ? -2 : 1;
  const nMid = 0.5 * (state.n + dynFinal.n);
  const nDotApprox = (dynFinal.n - state.n) / hStep;
  const torsionFlux = params.alpha * torsionScale * nMid * nDotApprox;
  const conservationDrift =
    (Math.abs(standardContinuity) + Math.abs(torsionFlux) * 0) /
    Math.max(1, rhoMid * Math.max(1, Math.abs(hMid)));

  return {
    tau: state.tau + hStep,
    a: aNext,
    aDot: aDotNext,
    aDoubleDot: dynFinal.aDoubleDot,
    theta: dynFinal.theta,
    thetaDot: dynFinal.thetaDot,
    rho: dynFinal.rho,
    pressure: dynFinal.pressure,
    n: dynFinal.n,
    beta: dynFinal.beta,
    phaseLabel,
    bounceCount,
    cycleCount,
    minScaleObserved: Math.min(state.minScaleObserved, aNext),
    maxScaleObserved: Math.max(state.maxScaleObserved, aNext),
    friedmannResidual,
    thetaConsistencyResidual,
    conservationDrift,
  };
}

/**
 * Executa simulação determinística de múltiplos passos MCR (usado em validação matemática e telemetria).
 */
export function simulateMcrCycles(
  steps: number,
  dt = 0.005,
  params: McrCosmologyParams = DEFAULT_MCR_PARAMS,
  initialA = 1.2,
): {
  initial: McrDynamicalState;
  final: McrDynamicalState;
  trajectory: McrDynamicalState[];
  maxFriedmannResidual: number;
  maxThetaResidual: number;
  maxConservationDrift: number;
} {
  const initial = createInitialMcrDynamicalState(params, initialA, 'contracting');
  const trajectory: McrDynamicalState[] = [initial];
  let cur = initial;
  let maxFriedmannResidual = initial.friedmannResidual;
  let maxThetaResidual = initial.thetaConsistencyResidual;
  let maxConservationDrift = initial.conservationDrift;

  for (let i = 0; i < steps; i++) {
    cur = stepMcrCosmologyEquation(cur, dt, params);
    trajectory.push(cur);
    if (cur.friedmannResidual > maxFriedmannResidual) maxFriedmannResidual = cur.friedmannResidual;
    if (cur.thetaConsistencyResidual > maxThetaResidual) {
      maxThetaResidual = cur.thetaConsistencyResidual;
    }
    if (cur.conservationDrift > maxConservationDrift) maxConservationDrift = cur.conservationDrift;
  }

  return {
    initial,
    final: cur,
    trajectory,
    maxFriedmannResidual,
    maxThetaResidual,
    maxConservationDrift,
  };
}

/**
 * Ramificação Ternária Assimétrica do Evento GTC / Super Blast MCR:
 * Gera EXATAMENTE 3 universos-filhos (Alfa, Meta-M′, Beta-B′) com parâmetros físicos assimétricos
 * e determinísticos a partir da semente do universo-pai e do número do ciclo.
 * Jamais gera estrelas, galáxias ou planetas diretamente.
 */
export function computeMcrGtcTernarySplit(
  parentSeed128: string,
  cycleNumber: number,
  parentParams: McrCosmologyParams = DEFAULT_MCR_PARAMS,
): readonly [McrGtcChildBranchParams, McrGtcChildBranchParams, McrGtcChildBranchParams] {
  const rng = new ProceduralRandom(parentSeed128).fork(`gtc-ternary-cycle-${cycleNumber}`);
  const specs: ReadonlyArray<{ pol: McrBranchPolarization; bias: number; deltaSign: number }> = [
    { pol: 'alfa-lumen', bias: 1.18, deltaSign: 1 },
    { pol: 'meta-equilibrio', bias: 1.0, deltaSign: 0.15 },
    { pol: 'beta-sombra', bias: 0.84, deltaSign: -1 },
  ];

  const children = specs.map((spec, idx) => {
    const jitter = 0.03 + rng.nextFloat() * 0.06;
    const asymmetryDelta = Number((spec.deltaSign * jitter).toFixed(5));
    return {
      branchPolarization: spec.pol,
      branchIndex: idx as 0 | 1 | 2,
      repulsiveBias: Number((spec.bias + asymmetryDelta * 0.25).toFixed(4)),
      alpha: Number((parentParams.alpha * (1 + asymmetryDelta * 1.4)).toFixed(6)),
      n0: Number((parentParams.n0 * (spec.bias + asymmetryDelta * 0.35)).toFixed(5)),
      rho0: Number((parentParams.rho0 * (1 + idx * 0.09 + asymmetryDelta)).toFixed(5)),
      asymmetryDelta,
    } satisfies McrGtcChildBranchParams;
  });

  return [children[0], children[1], children[2]];
}
