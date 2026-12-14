import * as THREE from 'three';
import { GAME_CONSTANTS, MissileMode } from '../types/game';
import { ActiveMissileBox } from './CollisionSystem';
import { MeshFactory } from './MeshFactory';

export interface MissileData {
  active: boolean;
  x: number;
  y: number;
  z: number;
  startZ: number;
  mode: MissileMode;
}

/**
 * Pure missile step update supporting both Mod A (straight) and Mod B (guided with player Vx).
 */
export function stepMissilePosition(
  missile: MissileData,
  playerVx: number,
  dt: number
): void {
  if (!missile.active) return;

  missile.z -= GAME_CONSTANTS.MISSILE_SPEED * dt;

  if (missile.mode === 'B') {
    missile.x += playerVx * GAME_CONSTANTS.MISSILE_GUIDED_FACTOR * dt;
  }

  if (missile.startZ - missile.z >= GAME_CONSTANTS.MISSILE_MAX_RANGE) {
    missile.active = false;
  }
}

export class MissileSystem {
  public readonly root = new THREE.Group();
  private readonly pool: MissileData[] = [];
  private readonly meshes: THREE.Group[] = [];
  private readonly activeBoxScratch: ActiveMissileBox[] = [];
  private cooldownTimer = 0;

  constructor(factory: MeshFactory) {
    for (let i = 0; i < GAME_CONSTANTS.MISSILE_POOL_SIZE; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: GAME_CONSTANTS.PLAYER_Y,
        z: 0,
        startZ: 0,
        mode: 'A',
      });
      const mesh = factory.createMissileMesh();
      mesh.visible = false;
      this.meshes.push(mesh);
      this.root.add(mesh);
    }
  }

  public tryFire(x: number, z: number, mode: MissileMode): boolean {
    if (this.cooldownTimer > 0) return false;

    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      if (!m.active) {
        m.active = true;
        m.x = x;
        m.y = GAME_CONSTANTS.PLAYER_Y - 0.08;
        m.z = z - 1.9;
        m.startZ = m.z;
        m.mode = mode;

        const mesh = this.meshes[i];
        mesh.position.set(m.x, m.y, m.z);
        mesh.rotation.z = 0;
        mesh.visible = true;

        this.cooldownTimer = GAME_CONSTANTS.MISSILE_COOLDOWN;
        return true;
      }
    }
    return false;
  }

  public update(dt: number, playerVx: number): void {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    }

    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      const mesh = this.meshes[i];
      if (!m.active) {
        if (mesh.visible) mesh.visible = false;
        continue;
      }

      stepMissilePosition(m, playerVx, dt);

      if (!m.active) {
        mesh.visible = false;
        continue;
      }

      mesh.position.set(m.x, m.y, m.z);
      // Slight visual roll in Mod B when being steered
      mesh.rotation.z = m.mode === 'B' ? -playerVx * 0.025 : 0;
    }
  }

  public getActiveBoxes(): readonly ActiveMissileBox[] {
    this.activeBoxScratch.length = 0;
    for (let i = 0; i < this.pool.length; i++) {
      const m = this.pool[i];
      if (!m.active) continue;
      this.activeBoxScratch.push({
        index: i,
        x: m.x,
        z: m.z,
        halfWidth: 0.36,
        halfLength: 0.85,
      });
    }
    return this.activeBoxScratch;
  }

  public getMissilePosition(index: number): { x: number; y: number; z: number } {
    const m = this.pool[index];
    return { x: m.x, y: m.y, z: m.z };
  }

  public deactivate(index: number): void {
    if (index < 0 || index >= this.pool.length) return;
    this.pool[index].active = false;
    this.meshes[index].visible = false;
  }

  public clearAll(): void {
    this.cooldownTimer = 0;
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.meshes[i].visible = false;
    }
  }
}
