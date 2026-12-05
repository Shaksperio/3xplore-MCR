/**
 * Sistema Global de Física, Colisões em Camadas, Chunks com LOD sem Frestas,
 * Sub-stepping Contínuo (Anti-Tunneling) e Física Planetária Esférica.
 */

import * as THREE from 'three';

export type CollisionLayer =
  | 'player'
  | 'terrain'
  | 'vegetation'
  | 'solidObject'
  | 'creature'
  | 'interactive'
  | 'projectile'
  | 'water'
  | 'nonSolid';

export const COLLISION_LAYER_MASKS: Record<CollisionLayer, readonly CollisionLayer[]> = {
  player: ['terrain', 'vegetation', 'solidObject', 'creature', 'interactive', 'water'],
  terrain: ['player', 'creature', 'projectile'],
  vegetation: ['player', 'creature', 'projectile'],
  solidObject: ['player', 'creature', 'projectile'],
  creature: ['player', 'terrain', 'vegetation', 'solidObject', 'interactive', 'water'],
  interactive: ['player', 'projectile'],
  projectile: ['terrain', 'vegetation', 'solidObject', 'creature', 'interactive'],
  water: ['player', 'creature'],
  nonSolid: [],
};

export function tagToDefaultLayer(tag: string): CollisionLayer {
  switch (tag) {
    case 'flora':
    case 'tree':
    case 'vegetation':
      return 'vegetation';
    case 'island':
    case 'bridge':
    case 'platform':
    case 'road':
    case 'terrain':
      return 'terrain';
    case 'creature':
      return 'creature';
    case 'water':
      return 'water';
    case 'interactive':
    case 'terminal':
      return 'interactive';
    case 'nonSolid':
    case 'decor':
      return 'nonSolid';
    default:
      return 'solidObject';
  }
}

export function computeChunkKey(x: number, z: number, chunkSize = 36): string {
  const cx = Math.floor(x / chunkSize);
  const cz = Math.floor(z / chunkSize);
  return `${cx}:${cz}`;
}

export interface ColliderScale {
  x: number;
  y: number;
  z: number;
}

interface BaseColliderFields {
  id: string;
  tag: string;
  layer: CollisionLayer;
  enabled: boolean;
  scale: ColliderScale;
  chunkKey?: string;
  x: number;
  z: number;
  minY: number;
  maxY: number;
  baseMinY: number;
  baseMaxY: number;
  walkableTop?: boolean;
}

export interface CylinderCollider extends BaseColliderFields {
  kind: 'cylinder';
  radius: number;
  baseRadius: number;
}

export interface BoxCollider extends BaseColliderFields {
  kind: 'box';
  halfW: number;
  halfD: number;
  baseHalfW: number;
  baseHalfD: number;
  rotationY?: number;
}

export type SolidCollider = CylinderCollider | BoxCollider;

export type AddCylinderInput = {
  id: string;
  tag: string;
  layer?: CollisionLayer;
  enabled?: boolean;
  scale?: ColliderScale;
  chunkKey?: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  walkableTop?: boolean;
};

export type AddBoxInput = {
  id: string;
  tag: string;
  layer?: CollisionLayer;
  enabled?: boolean;
  scale?: ColliderScale;
  chunkKey?: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  minY: number;
  maxY: number;
  rotationY?: number;
  walkableTop?: boolean;
};

export interface MovementResolutionResult {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  inWater: boolean;
  collided: boolean;
  slopeBlocked: boolean;
  ceilingHit: boolean;
  surfaceNormal: { x: number; y: number; z: number };
}

export function sampleTerrainNormal(
  terrainYAt: (x: number, z: number) => number,
  x: number,
  z: number,
  eps = 0.45,
): { x: number; y: number; z: number; slopeDeg: number } {
  const hL = terrainYAt(x - eps, z);
  const hR = terrainYAt(x + eps, z);
  const hD = terrainYAt(x, z - eps);
  const hU = terrainYAt(x, z + eps);
  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);
  const len = Math.hypot(-dx, 1, -dz) || 1;
  const ny = 1 / len;
  const slopeDeg = (Math.acos(Math.max(-1, Math.min(1, ny))) * 180) / Math.PI;
  return {
    x: -dx / len,
    y: ny,
    z: -dz / len,
    slopeDeg,
  };
}

export class ColliderRegistry {
  private readonly items: SolidCollider[] = [];
  private readonly byId = new Map<string, SolidCollider>();
  private readonly chunkDisabledKeys = new Set<string>();

  addCylinder(c: AddCylinderInput): void {
    if (this.byId.has(c.id)) return;
    const scale = c.scale ? { ...c.scale } : { x: 1, y: 1, z: 1 };
    const layer = c.layer ?? tagToDefaultLayer(c.tag);
    const chunkKey = c.chunkKey ?? computeChunkKey(c.x, c.z);
    const radialScale = Math.max(scale.x, scale.z);
    const heightSpan = c.maxY - c.minY;
    const item: CylinderCollider = {
      kind: 'cylinder',
      id: c.id,
      tag: c.tag,
      layer,
      enabled: c.enabled ?? !this.chunkDisabledKeys.has(chunkKey),
      scale,
      chunkKey,
      x: c.x,
      z: c.z,
      baseRadius: c.radius,
      radius: c.radius * radialScale,
      baseMinY: c.minY,
      baseMaxY: c.maxY,
      minY: c.minY,
      maxY: c.minY + heightSpan * scale.y,
      walkableTop: c.walkableTop,
    };
    this.byId.set(item.id, item);
    this.items.push(item);
  }

  addBox(b: AddBoxInput): void {
    if (this.byId.has(b.id)) return;
    const scale = b.scale ? { ...b.scale } : { x: 1, y: 1, z: 1 };
    const layer = b.layer ?? tagToDefaultLayer(b.tag);
    const chunkKey = b.chunkKey ?? computeChunkKey(b.x, b.z);
    const heightSpan = b.maxY - b.minY;
    const item: BoxCollider = {
      kind: 'box',
      id: b.id,
      tag: b.tag,
      layer,
      enabled: b.enabled ?? !this.chunkDisabledKeys.has(chunkKey),
      scale,
      chunkKey,
      x: b.x,
      z: b.z,
      baseHalfW: b.halfW,
      baseHalfD: b.halfD,
      halfW: b.halfW * scale.x,
      halfD: b.halfD * scale.z,
      baseMinY: b.minY,
      baseMaxY: b.maxY,
      minY: b.minY,
      maxY: b.minY + heightSpan * scale.y,
      rotationY: b.rotationY,
      walkableTop: b.walkableTop,
    };
    this.byId.set(item.id, item);
    this.items.push(item);
  }

  getById(id: string): SolidCollider | undefined {
    return this.byId.get(id);
  }

  setColliderEnabled(id: string, enabled: boolean): void {
    const c = this.byId.get(id);
    if (c) c.enabled = enabled;
  }

  setColliderScale(id: string, sx: number, sy: number, sz: number): void {
    const c = this.byId.get(id);
    if (!c) return;
    c.scale = { x: sx, y: sy, z: sz };
    const span = c.baseMaxY - c.baseMinY;
    c.minY = c.baseMinY;
    c.maxY = c.baseMinY + span * sy;
    if (c.kind === 'cylinder') {
      c.radius = c.baseRadius * Math.max(sx, sz);
    } else {
      c.halfW = c.baseHalfW * sx;
      c.halfD = c.baseHalfD * sz;
    }
  }

  updateColliderTransform(
    id: string,
    patch: {
      x?: number;
      z?: number;
      minY?: number;
      maxY?: number;
      rotationY?: number;
      enabled?: boolean;
    },
  ): void {
    const c = this.byId.get(id);
    if (!c) return;
    if (patch.x !== undefined) c.x = patch.x;
    if (patch.z !== undefined) c.z = patch.z;
    if (patch.minY !== undefined) {
      c.baseMinY = patch.minY;
      c.minY = patch.minY;
    }
    if (patch.maxY !== undefined) {
      c.baseMaxY = patch.maxY;
      c.maxY = patch.maxY;
    }
    if (c.kind === 'box' && patch.rotationY !== undefined) {
      c.rotationY = patch.rotationY;
    }
    if (patch.enabled !== undefined) c.enabled = patch.enabled;
    c.chunkKey = computeChunkKey(c.x, c.z);
  }

  /**
   * Gerencia ativação/desativação de colisores por chunk mantendo o chunk sob o jogador
   * sempre ativo e restaurando exatamente o mesmo estado ao recarregar.
   */
  updateChunkColliders(
    playerX: number,
    playerZ: number,
    chunkSize = 36,
    activeRadiusMeters = 108,
  ): { activeCount: number; disabledCount: number } {
    const playerChunk = computeChunkKey(playerX, playerZ, chunkSize);
    const [pcx, pcz] = playerChunk.split(':').map(Number);

    this.chunkDisabledKeys.clear();
    let activeCount = 0;
    let disabledCount = 0;

    for (const c of this.items) {
      // Estruturas globais ou muito grandes (pontes, ilhas, deck) permanecem ativas
      if (c.tag === 'island' || c.tag === 'bridge' || c.tag === 'platform') {
        activeCount += c.enabled ? 1 : 0;
        continue;
      }
      const key = c.chunkKey ?? computeChunkKey(c.x, c.z, chunkSize);
      const [cx, cz] = key.split(':').map(Number);
      const isPlayerChunk = cx === pcx && cz === pcz;
      const dist = Math.hypot(c.x - playerX, c.z - playerZ);
      const shouldBeActive = isPlayerChunk || dist <= activeRadiusMeters;
      if (!shouldBeActive) {
        this.chunkDisabledKeys.add(key);
        c.enabled = false;
        disabledCount++;
      } else {
        // Só reativa automaticamente se não foi explicitamente desativado (e.g. minério coletado)
        if (!this.manuallyDisabledIds.has(c.id)) {
          c.enabled = true;
        }
        if (c.enabled) activeCount++;
        else disabledCount++;
      }
    }
    return { activeCount, disabledCount };
  }

  private readonly manuallyDisabledIds = new Set<string>();

  markPermanentlyDisabled(id: string): void {
    this.manuallyDisabledIds.add(id);
    this.setColliderEnabled(id, false);
  }

  removeByPrefix(prefix: string): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].id.startsWith(prefix)) {
        this.byId.delete(this.items[i].id);
        this.manuallyDisabledIds.delete(this.items[i].id);
        this.items.splice(i, 1);
      }
    }
  }

  getAll(): readonly SolidCollider[] {
    return this.items;
  }

  private isLayerSolidFor(colliderLayer: CollisionLayer, actorLayer: CollisionLayer): boolean {
    if (colliderLayer === 'nonSolid' || colliderLayer === 'water') return false;
    return COLLISION_LAYER_MASKS[actorLayer].includes(colliderLayer);
  }

  /**
   * Calcula a altura máxima de suporte sólido abaixo dos pés (terreno, pontes, tetos, plataformas).
   */
  sampleSupportY(
    x: number,
    z: number,
    playerFeetY: number,
    terrainY: number,
    playerRadius = 0.45,
    stepHeight = 0.65,
    actorLayer: CollisionLayer = 'player',
  ): number {
    let supportY = terrainY;
    for (const c of this.items) {
      if (!c.enabled || !c.walkableTop || !this.isLayerSolidFor(c.layer, actorLayer)) continue;
      if (c.kind === 'cylinder') {
        const dist = Math.hypot(x - c.x, z - c.z);
        if (dist <= c.radius + playerRadius * 0.25 && playerFeetY + stepHeight >= c.maxY) {
          if (c.maxY > supportY) supportY = c.maxY;
        }
      } else {
        const dx = x - c.x;
        const dz = z - c.z;
        const rot = -(c.rotationY ?? 0);
        const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
        const lz = dx * Math.sin(rot) + dz * Math.cos(rot);
        if (
          Math.abs(lx) <= c.halfW + playerRadius * 0.3 &&
          Math.abs(lz) <= c.halfD + playerRadius * 0.3 &&
          playerFeetY + stepHeight >= c.maxY
        ) {
          if (c.maxY > supportY) supportY = c.maxY;
        }
      }
    }
    return supportY;
  }

  private separateHorizontal(
    x: number,
    y: number,
    z: number,
    playerRadius: number,
    playerHeight: number,
    stepHeight: number,
    bounds: number,
    actorLayer: CollisionLayer,
  ): { x: number; z: number; collided: boolean } {
    let cx = Math.max(-bounds, Math.min(bounds, x));
    let cz = Math.max(-bounds, Math.min(bounds, z));
    let collided = false;

    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.items) {
        if (!c.enabled || !this.isLayerSolidFor(c.layer, actorLayer)) continue;
        // Ignora se o jogador está completamente acima ou abaixo do obstáculo
        if (y + stepHeight >= c.maxY || y + playerHeight <= c.minY) {
          continue;
        }

        if (c.kind === 'cylinder') {
          const dx = cx - c.x;
          const dz = cz - c.z;
          const dist = Math.hypot(dx, dz);
          const minDist = c.radius + playerRadius;
          if (dist < minDist) {
            collided = true;
            if (dist < 1e-4) {
              cx += minDist;
            } else {
              const push = (minDist - dist) / dist;
              cx += dx * push;
              cz += dz * push;
            }
          }
        } else {
          const rot = c.rotationY ?? 0;
          const cos = Math.cos(-rot);
          const sin = Math.sin(-rot);
          const dx = cx - c.x;
          const dz = cz - c.z;
          const lx = dx * cos - dz * sin;
          const lz = dx * sin + dz * cos;

          const clampedX = Math.max(-c.halfW, Math.min(c.halfW, lx));
          const clampedZ = Math.max(-c.halfD, Math.min(c.halfD, lz));
          const offX = lx - clampedX;
          const offZ = lz - clampedZ;
          const distSq = offX * offX + offZ * offZ;

          if (distSq < playerRadius * playerRadius) {
            collided = true;
            let pushLx = 0;
            let pushLz = 0;
            if (distSq > 1e-6) {
              const dist = Math.sqrt(distSq);
              const overlap = playerRadius - dist;
              pushLx = (offX / dist) * overlap;
              pushLz = (offZ / dist) * overlap;
            } else {
              const penX = c.halfW - Math.abs(lx) + playerRadius;
              const penZ = c.halfD - Math.abs(lz) + playerRadius;
              if (penX < penZ) {
                pushLx = lx >= 0 ? penX : -penX;
              } else {
                pushLz = lz >= 0 ? penZ : -penZ;
              }
            }
            const invCos = Math.cos(rot);
            const invSin = Math.sin(rot);
            cx += pushLx * invCos - pushLz * invSin;
            cz += pushLx * invSin + pushLz * invCos;
          }
        }
      }
      cx = Math.max(-bounds, Math.min(bounds, cx));
      cz = Math.max(-bounds, Math.min(bounds, cz));
    }

    return { x: cx, z: cz, collided };
  }

  /**
   * Resolve colisão contínua (sub-stepping anti-tunneling), rampas/paredões de terreno,
   * obstáculos sólidos, tetos de cavernas/pontes e flutuabilidade em água.
   */
  resolveMovement(params: {
    prevX?: number;
    prevY?: number;
    prevZ?: number;
    prevGrounded?: boolean;
    nextX: number;
    nextY: number;
    nextZ: number;
    vy: number;
    terrainYAt: (x: number, z: number) => number;
    waterLevelY: number | null;
    playerRadius?: number;
    playerHeight?: number;
    stepHeight?: number;
    worldBounds?: number;
    maxSlopeDeg?: number;
    ignoreSlopeBlock?: boolean;
    actorLayer?: CollisionLayer;
  }): MovementResolutionResult {
    const playerRadius = params.playerRadius ?? 0.45;
    const playerHeight = params.playerHeight ?? 1.75;
    const stepHeight = params.stepHeight ?? 0.6;
    const bounds = params.worldBounds ?? 95;
    const maxSlopeDeg = params.maxSlopeDeg ?? 50;
    const actorLayer = params.actorLayer ?? 'player';

    const startX = params.prevX ?? params.nextX;
    const startZ = params.prevZ ?? params.nextZ;
    const totalDx = params.nextX - startX;
    const totalDz = params.nextZ - startZ;
    const totalDist = Math.hypot(totalDx, totalDz);

    // Sub-stepping contínuo incremental evita atravessar troncos/paredes em altas velocidades
    const stepMax = Math.max(0.18, playerRadius * 0.45);
    const subSteps = params.prevX !== undefined ? Math.min(48, Math.max(1, Math.ceil(totalDist / stepMax))) : 1;
    const stepDx = totalDx / subSteps;
    const stepDz = totalDz / subSteps;

    let x = Math.max(-bounds, Math.min(bounds, startX));
    let z = Math.max(-bounds, Math.min(bounds, startZ));
    let y = params.nextY;
    let vy = params.vy;
    let collided = false;
    let slopeBlocked = false;
    let ceilingHit = false;

    for (let s = 1; s <= subSteps; s++) {
      const prevStepX = x;
      const prevStepZ = z;
      const candX = x + stepDx;
      const candZ = z + stepDz;

      // Bloqueio / deslizamento em encostas muito íngremes (paredões de montanha)
      let targetX = candX;
      let targetZ = candZ;
      if (params.prevGrounded && !params.ignoreSlopeBlock && Math.hypot(candX - prevStepX, candZ - prevStepZ) > 1e-4) {
        const prevH = params.terrainYAt(prevStepX, prevStepZ);
        const candH = params.terrainYAt(candX, candZ);
        if (candH > prevH + 0.04) {
          const norm = sampleTerrainNormal(params.terrainYAt, candX, candZ);
          if (norm.slopeDeg > maxSlopeDeg) {
            slopeBlocked = true;
            // Desliza tangencialmente ao longo da curva de nível em vez de escalar o penhasco
            const moveX = candX - prevStepX;
            const moveZ = candZ - prevStepZ;
            const horizLen = Math.hypot(norm.x, norm.z) || 1;
            const gx = norm.x / horizLen;
            const gz = norm.z / horizLen;
            const dot = moveX * gx + moveZ * gz;
            if (dot < 0) {
              targetX = prevStepX + (moveX - dot * gx);
              targetZ = prevStepZ + (moveZ - dot * gz);
            }
          }
        }
      }

      const sep = this.separateHorizontal(
        targetX,
        y,
        targetZ,
        playerRadius,
        playerHeight,
        stepHeight,
        bounds,
        actorLayer,
      );
      x = sep.x;
      z = sep.z;
      if (sep.collided) collided = true;
    }

    // Colisão de teto (cavernas, pontes inferiores, plataformas elevadas)
    if (vy > 0) {
      for (const c of this.items) {
        if (!c.enabled || !this.isLayerSolidFor(c.layer, actorLayer)) continue;
        if (y + playerHeight > c.minY && (params.prevY ?? y) + playerHeight <= c.minY + 0.25) {
          let inside = false;
          if (c.kind === 'cylinder') {
            inside = Math.hypot(x - c.x, z - c.z) < c.radius + playerRadius * 0.7;
          } else {
            const rot = -(c.rotationY ?? 0);
            const dx = x - c.x;
            const dz = z - c.z;
            const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
            const lz = dx * Math.sin(rot) + dz * Math.cos(rot);
            inside = Math.abs(lx) < c.halfW + playerRadius * 0.6 && Math.abs(lz) < c.halfD + playerRadius * 0.6;
          }
          if (inside) {
            y = Math.min(y, c.minY - playerHeight);
            vy = 0;
            ceilingHit = true;
            collided = true;
          }
        }
      }
    }

    const terrainY = params.terrainYAt(x, z);
    const supportY = this.sampleSupportY(x, z, y, terrainY, playerRadius, stepHeight, actorLayer);
    const surfaceNormal = sampleTerrainNormal(params.terrainYAt, x, z);

    let inWater = false;
    let floorY = supportY;
    if (params.waterLevelY !== null && supportY < params.waterLevelY - 0.12) {
      inWater = true;
      floorY = params.waterLevelY - 0.35;
    }

    let grounded = false;
    if (y <= floorY) {
      y = floorY;
      vy = 0;
      grounded = true;
    }

    return {
      x,
      y,
      z,
      vy,
      grounded,
      inWater,
      collided,
      slopeBlocked,
      ceilingHit,
      surfaceNormal: { x: surfaceNormal.x, y: surfaceNormal.y, z: surfaceNormal.z },
    };
  }
}

/**
 * Controlador Físico Esférico Planetário:
 * Gravidade aponta continuamente para o centro do planeta, com orientação local
 * acompanhando a curvatura, colisão com obstáculos esféricos, pulo radial e aterrissagem.
 */
export interface SphericalObstacle {
  id: string;
  direction: THREE.Vector3;
  angularRadiusRad: number;
  heightOffset: number;
}

export class SphericalPlanetController {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly orientation = new THREE.Quaternion();
  readonly gravityMs2: number;
  readonly planetRadius: number;
  readonly playerRadius: number;
  readonly obstacles: SphericalObstacle[] = [];
  grounded = false;

  private readonly heightAtDir: (dir: THREE.Vector3) => number;
  private forwardTangent = new THREE.Vector3(0, 0, -1);

  constructor(params: {
    planetRadius?: number;
    gravityG?: number;
    playerRadius?: number;
    initialDirection?: THREE.Vector3;
    heightAtDir?: (dir: THREE.Vector3) => number;
  }) {
    this.planetRadius = params.planetRadius ?? 42;
    this.gravityMs2 = Math.max(1.2, (params.gravityG ?? 1.0) * 9.81);
    this.playerRadius = params.playerRadius ?? 0.45;
    this.heightAtDir = params.heightAtDir ?? (() => 0);

    const dir = (params.initialDirection ?? new THREE.Vector3(0, 1, 0)).clone().normalize();
    const h = this.heightAtDir(dir);
    this.position.copy(dir).multiplyScalar(this.planetRadius + h);
    this.grounded = true;
    this.syncOrientation(dir);
  }

  addSurfaceObstacle(id: string, direction: THREE.Vector3, radiusMeters: number, heightOffset = 3.5): void {
    this.obstacles.push({
      id,
      direction: direction.clone().normalize(),
      angularRadiusRad: (radiusMeters + this.playerRadius) / this.planetRadius,
      heightOffset,
    });
  }

  getLocalUp(target = new THREE.Vector3()): THREE.Vector3 {
    return target.copy(this.position).normalize();
  }

  getGravityDirection(target = new THREE.Vector3()): THREE.Vector3 {
    return target.copy(this.position).normalize().negate();
  }

  private syncOrientation(up: THREE.Vector3): void {
    // Projeta forward no plano tangente local
    this.forwardTangent
      .addScaledVector(up, -this.forwardTangent.dot(up))
      .normalize();
    if (this.forwardTangent.lengthSq() < 1e-5) {
      this.forwardTangent.set(1, 0, 0).cross(up).normalize();
    }
    this.orientation.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  }

  step(
    dt: number,
    input: { forward: number; strafe: number; jump: boolean; speed?: number },
  ): { grounded: boolean; collided: boolean; radialAltitude: number } {
    const up = this.getLocalUp(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(this.forwardTangent, up).normalize();
    const moveDir = new THREE.Vector3()
      .addScaledVector(this.forwardTangent, input.forward)
      .addScaledVector(right, input.strafe);

    const speed = input.speed ?? 8.5;
    if (moveDir.lengthSq() > 1e-5) {
      moveDir.normalize();
      this.forwardTangent.lerp(moveDir, 0.35).normalize();
    }

    if (input.jump && this.grounded) {
      this.velocity.addScaledVector(up, Math.sqrt(2 * this.gravityMs2 * 1.9));
      this.grounded = false;
    }

    // Gravidade apontando para o centro do planeta
    const radialVel = this.velocity.dot(up) - this.gravityMs2 * dt;
    const tangentMove = moveDir.multiplyScalar(speed * dt);

    const radialLen = this.position.length() + radialVel * dt;
    const nextPos = this.position.clone().normalize().multiplyScalar(radialLen).add(tangentMove);

    // Colisão com obstáculos sobre a superfície esférica
    let collided = false;
    const nextDir = nextPos.clone().normalize();
    const surfaceBaseR = this.planetRadius + this.heightAtDir(nextDir);
    const altitude = nextPos.length() - surfaceBaseR;

    for (const obs of this.obstacles) {
      if (altitude >= obs.heightOffset) continue;
      const dot = Math.max(-1, Math.min(1, nextDir.dot(obs.direction)));
      const ang = Math.acos(dot);
      if (ang < obs.angularRadiusRad) {
        collided = true;
        const pushTangent = nextDir.clone().addScaledVector(obs.direction, -dot);
        if (pushTangent.lengthSq() < 1e-8) {
          pushTangent.copy(right);
        }
        pushTangent.normalize();
        const correctedDir = obs.direction
          .clone()
          .multiplyScalar(Math.cos(obs.angularRadiusRad))
          .addScaledVector(pushTangent, Math.sin(obs.angularRadiusRad))
          .normalize();
        nextDir.copy(correctedDir);
      }
    }

    const groundRadius = this.planetRadius + this.heightAtDir(nextDir);
    const finalRadius = Math.max(groundRadius, radialLen);
    this.position.copy(nextDir).multiplyScalar(finalRadius);

    if (finalRadius <= groundRadius + 1e-4 && radialVel <= 0) {
      this.velocity.set(0, 0, 0);
      this.grounded = true;
    } else {
      this.velocity.copy(nextDir).multiplyScalar(radialVel);
      this.grounded = false;
    }

    this.syncOrientation(nextDir);

    return {
      grounded: this.grounded,
      collided,
      radialAltitude: Math.max(0, this.position.length() - groundRadius),
    };
  }
}

interface TerrainChunkRecord {
  key: string;
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  lodSegments: number;
  mesh: THREE.Mesh;
}

/**
 * Gerencia terreno dividido em chunks 36x36m com 3 níveis de LOD e saias de borda (skirts)
 * que eliminam completamente frestas ou buracos nas junções entre chunks de LOD distintos.
 */
export class ChunkGridManager {
  readonly group = new THREE.Group();
  private readonly chunks: TerrainChunkRecord[] = [];
  private readonly chunkSize: number;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly heightAt: (x: number, z: number) => number;
  private lastAnchorX = Number.NaN;
  private lastAnchorZ = Number.NaN;

  constructor(params: {
    worldHalfExtent?: number;
    chunkSize?: number;
    material: THREE.MeshStandardMaterial;
    heightAt: (x: number, z: number) => number;
  }) {
    const half = params.worldHalfExtent ?? 108;
    this.chunkSize = params.chunkSize ?? 36;
    this.material = params.material;
    this.heightAt = params.heightAt;
    this.group.name = 'terrain-chunks';

    const gridRadius = Math.ceil(half / this.chunkSize);
    for (let cx = -gridRadius; cx < gridRadius; cx++) {
      for (let cz = -gridRadius; cz < gridRadius; cz++) {
        const centerX = (cx + 0.5) * this.chunkSize;
        const centerZ = (cz + 0.5) * this.chunkSize;
        const initSegs = Math.hypot(centerX, centerZ) < 55 ? 20 : 8;
        const geo = this.buildChunkGeometry(centerX, centerZ, initSegs);
        const mesh = new THREE.Mesh(geo, this.material);
        mesh.position.set(centerX, 0, centerZ);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.chunks.push({
          key: `${cx}:${cz}`,
          cx,
          cz,
          centerX,
          centerZ,
          lodSegments: initSegs,
          mesh,
        });
      }
    }
  }

  getChunks(): readonly TerrainChunkRecord[] {
    return this.chunks;
  }

  private buildChunkGeometry(centerX: number, centerZ: number, segments: number): THREE.BufferGeometry {
    const N = segments + 1;
    const half = this.chunkSize * 0.5;
    const skirtDepth = 1.6;

    // Grade principal N x N + 4 bordas com vértices de saia para vedar qualquer fresta de LOD
    const gridVerts = N * N;
    const borderVerts = N * 4;
    const totalVerts = gridVerts + borderVerts;

    const positions = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    for (let iz = 0; iz < N; iz++) {
      const tz = iz / segments;
      const lz = -half + tz * this.chunkSize;
      for (let ix = 0; ix < N; ix++) {
        const tx = ix / segments;
        const lx = -half + tx * this.chunkSize;
        const idx = iz * N + ix;
        const h = this.heightAt(centerX + lx, centerZ + lz);
        positions[idx * 3] = lx;
        positions[idx * 3 + 1] = h;
        positions[idx * 3 + 2] = lz;
        uvs[idx * 2] = tx;
        uvs[idx * 2 + 1] = tz;
      }
    }

    const indices: number[] = [];
    for (let iz = 0; iz < segments; iz++) {
      for (let ix = 0; ix < segments; ix++) {
        const a = iz * N + ix;
        const b = a + 1;
        const c = a + N;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    // Saias verticais ao longo das 4 arestas do chunk
    let skirtCursor = gridVerts;
    const addBorderSkirt = (getTopIdx: (k: number) => number, reverseWinding: boolean) => {
      const startSkirt = skirtCursor;
      for (let k = 0; k < N; k++) {
        const topIdx = getTopIdx(k);
        positions[skirtCursor * 3] = positions[topIdx * 3];
        positions[skirtCursor * 3 + 1] = positions[topIdx * 3 + 1] - skirtDepth;
        positions[skirtCursor * 3 + 2] = positions[topIdx * 3 + 2];
        uvs[skirtCursor * 2] = uvs[topIdx * 2];
        uvs[skirtCursor * 2 + 1] = uvs[topIdx * 2 + 1];
        skirtCursor++;
      }
      for (let k = 0; k < segments; k++) {
        const t0 = getTopIdx(k);
        const t1 = getTopIdx(k + 1);
        const s0 = startSkirt + k;
        const s1 = startSkirt + k + 1;
        if (reverseWinding) {
          indices.push(t0, t1, s0, t1, s1, s0);
        } else {
          indices.push(t0, s0, t1, t1, s0, s1);
        }
      }
    };

    addBorderSkirt((k) => k, false); // Norte (iz = 0)
    addBorderSkirt((k) => (N - 1) * N + k, true); // Sul (iz = N-1)
    addBorderSkirt((k) => k * N, true); // Oeste (ix = 0)
    addBorderSkirt((k) => k * N + (N - 1), false); // Leste (ix = N-1)

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('uv2', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  update(playerX: number, playerZ: number): void {
    if (!Number.isNaN(this.lastAnchorX) && Math.hypot(playerX - this.lastAnchorX, playerZ - this.lastAnchorZ) < 8) {
      return;
    }
    this.lastAnchorX = playerX;
    this.lastAnchorZ = playerZ;

    for (const c of this.chunks) {
      const dist = Math.hypot(c.centerX - playerX, c.centerZ - playerZ);
      const desiredVisible = dist <= 165;
      c.mesh.visible = desiredVisible;
      if (!desiredVisible) continue;

      const desiredSegs = dist <= 52 ? 22 : dist <= 96 ? 12 : 6;
      if (desiredSegs !== c.lodSegments) {
        const nextGeo = this.buildChunkGeometry(c.centerX, c.centerZ, desiredSegs);
        c.mesh.geometry.dispose();
        c.mesh.geometry = nextGeo;
        c.lodSegments = desiredSegs;
      }
    }
  }

  dispose(): void {
    for (const c of this.chunks) {
      c.mesh.geometry.dispose();
    }
    this.chunks.length = 0;
  }
}
