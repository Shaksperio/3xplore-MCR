/**
 * Fluxo pseudoaleatório reproduzível alinhado à T-227 (`proceduralRandom.ts`).
 * Entrada: seed hexadecimal de 128 bits produzida pelo contrato de identidade.
 * Algoritmo: xorshift128+ com aritmética unsigned de 64 bits e fork por domínio.
 */

const MASK_64 = (1n << 64n) - 1n;
const RANGE_64 = 1n << 64n;
const FLOAT_SCALE = 2 ** 53;

function validateSeed(seed: string): string {
  if (typeof seed !== 'string' || !/^[0-9a-fA-F]{32}$/.test(seed)) {
    throw new TypeError('seed deve conter exatamente 32 caracteres hexadecimais (128 bits).');
  }
  const normalized = seed.toLowerCase();
  if (/^0{32}$/.test(normalized)) {
    throw new RangeError('seed zero não é permitida para xorshift128+.');
  }
  return normalized;
}

function validateForkLabel(label: string): string {
  if (
    typeof label !== 'string'
    || label.length === 0
    || label.length > 96
    || !/^[a-z0-9][a-z0-9._:/-]*$/.test(label)
  ) {
    throw new TypeError('label deve ser ASCII minúsculo, não vazio e ter até 96 caracteres.');
  }
  return label;
}

function deriveSeed(value: string): string {
  let hash = 0x6c62272e07bb014262b821756295c58dn;
  const prime = 0x0000000001000000000000000000013bn;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = BigInt.asUintN(128, hash * prime);
  }
  const hex = hash.toString(16).padStart(32, '0');
  return /^0{32}$/.test(hex) ? '00000000000000000000000000000001' : hex;
}

export class ProceduralRandom {
  readonly seed: string;
  private state0: bigint;
  private state1: bigint;

  constructor(seed: string) {
    this.seed = validateSeed(seed);
    this.state0 = BigInt(`0x${this.seed.slice(0, 16)}`);
    this.state1 = BigInt(`0x${this.seed.slice(16)}`);
    if ((this.state0 | this.state1) === 0n) {
      throw new RangeError('estado interno zero não é permitido.');
    }
  }

  /** Retorna um inteiro unsigned de 64 bits. */
  nextUint64(): bigint {
    let first = this.state0;
    const second = this.state1;
    this.state0 = second;
    first ^= (first << 23n) & MASK_64;
    this.state1 = (first ^ second ^ (first >> 17n) ^ (second >> 26n)) & MASK_64;
    return (this.state1 + second) & MASK_64;
  }

  /** Retorna um número no intervalo [0, 1), com 53 bits de precisão. */
  nextFloat(): number {
    return Number(this.nextUint64() >> 11n) / FLOAT_SCALE;
  }

  /** Retorna um inteiro em [minimum, maximumExclusive), sem viés de módulo. */
  nextInt(minimum: number, maximumExclusive: number): number {
    if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximumExclusive)) {
      throw new TypeError('limites precisam ser inteiros seguros.');
    }
    if (maximumExclusive <= minimum) {
      throw new RangeError('maximumExclusive precisa ser maior que minimum.');
    }
    const span = BigInt(maximumExclusive) - BigInt(minimum);
    if (span > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new RangeError('intervalo excede o limite de inteiros seguros.');
    }
    const acceptedLimit = (RANGE_64 / span) * span;
    let sample = this.nextUint64();
    while (sample >= acceptedLimit) sample = this.nextUint64();
    return Number(BigInt(minimum) + (sample % span));
  }

  /**
   * Cria um fluxo independente por domínio sem consumir o estado deste fluxo.
   * Ex.: "terrain", "climate", "flora", "fauna", "cosmology".
   */
  fork(label: string): ProceduralRandom {
    const canonicalLabel = validateForkLabel(label);
    const childSeed = deriveSeed(`mundo-virtual:v1|stream|${this.seed}|${canonicalLabel}`);
    return new ProceduralRandom(childSeed);
  }
}
