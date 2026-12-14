import * as THREE from 'three';
import {
  EnemyType,
  EntityRecord,
  GAME_CONSTANTS,
} from '../types/game';
import { MeshFactory } from './MeshFactory';
import { RiverGenerator } from './RiverGenerator';

interface ManagedEntity {
  record: EntityRecord;
  mesh: THREE.Group;
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  destructibleSpan?: THREE.Group;
  originalMaterials?: Map<THREE.Mesh, THREE.Color>;
}

function hashFloat(seed: number): number {
  let x = (seed * 374761393) | 0;
  x = ((x ^ (x >> 13)) * 1274126177) | 0;
  return ((x ^ (x >> 16)) >>> 0) / 4294967296;
}

export class EntityManager {
  public readonly root = new THREE.Group();

  private readonly factory: MeshFactory;
  private readonly river: RiverGenerator;
  private readonly entities: ManagedEntity[] = [];
  private readonly recordsCache: EntityRecord[] = [];

  private nextEntityId = 1;
  private maxSpawnedSlice = 10;
  private slicesSinceLastFuel = 0;

  constructor(factory: MeshFactory, river: RiverGenerator) {
    this.factory = factory;
    this.river = river;
  }

  public resetFromZ(startZ: number): void {
    for (const ent of this.entities) {
      this.root.remove(ent.mesh);
    }
    this.entities.length = 0;
    this.recordsCache.length = 0;

    const startSlice = Math.max(
      0,
      Math.floor(-startZ / GAME_CONSTANTS.SLICE_LENGTH)
    );
    // Keep a safe clear buffer of 12 slices (48 units) immediately ahead of spawn/checkpoint
    this.maxSpawnedSlice = startSlice + 11;
    this.slicesSinceLastFuel = 0;
  }

  public getEntityRecords(): readonly EntityRecord[] {
    this.recordsCache.length = 0;
    for (let i = 0; i < this.entities.length; i++) {
      this.recordsCache.push(this.entities[i].record);
    }
    return this.recordsCache;
  }

  public update(
    playerZ: number,
    dt: number,
    onJetFlyby?: () => void
  ): void {
    const sliceLen = GAME_CONSTANTS.SLICE_LENGTH;
    const playerSlice = Math.max(0, Math.floor(-playerZ / sliceLen));
    const spawnHorizonSlice = playerSlice + 48;

    while (this.maxSpawnedSlice < spawnHorizonSlice) {
      this.maxSpawnedSlice++;
      this.spawnForSlice(this.maxSpawnedSlice);
    }

    const cullBehindZ = playerZ + 28;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const ent = this.entities[i];
      const rec = ent.record;

      // Remove entities far behind player
      if (rec.z > cullBehindZ) {
        this.root.remove(ent.mesh);
        this.entities.splice(i, 1);
        continue;
      }

      if (!rec.alive) continue;

      rec.bobPhase += dt * 3.2;

      // Patrol & Movement AI per archetype
      if (rec.type === 'TANKER' || rec.type === 'HELICOPTER') {
        const nextX = rec.x + rec.vx * dt;
        const margin = rec.halfWidth + 0.85;
        if (this.river.isPointInWall(nextX, rec.z, margin)) {
          rec.direction = rec.direction === 1 ? -1 : 1;
          rec.vx = Math.abs(rec.vx) * rec.direction;
        } else {
          rec.x = nextX;
        }

        ent.mesh.position.x = rec.x;
        ent.mesh.position.y =
          rec.type === 'TANKER'
            ? Math.sin(rec.bobPhase) * 0.05
            : Math.sin(rec.bobPhase * 1.3) * 0.14;
        ent.mesh.rotation.y = rec.direction === 1 ? 0 : Math.PI;

        if (rec.type === 'HELICOPTER') {
          if (ent.mainRotor) ent.mainRotor.rotation.y += dt * 24;
          if (ent.tailRotor) ent.tailRotor.rotation.z += dt * 30;
        }
      } else if (rec.type === 'FUEL') {
        ent.mesh.position.y = Math.sin(rec.bobPhase * 0.9) * 0.06;
      } else if (rec.type === 'JET') {
        // Trigger fast horizontal flyby across canyon when player nears
        const distAhead = playerZ - rec.z;
        if (!rec.triggered && distAhead < 72 && distAhead > -5) {
          rec.triggered = true;
          onJetFlyby?.();
        }
        if (rec.triggered) {
          rec.x += rec.vx * dt;
          ent.mesh.position.x = rec.x;
          ent.mesh.rotation.y = rec.direction === 1 ? 0 : Math.PI;
          if (Math.abs(rec.x) > 46) {
            rec.alive = false;
            ent.mesh.visible = false;
          }
        }
      }
    }
  }

  public destroyEntity(entityId: number): EntityRecord | null {
    for (let i = 0; i < this.entities.length; i++) {
      const ent = this.entities[i];
      if (ent.record.id !== entityId || !ent.record.alive) continue;

      ent.record.alive = false;
      if (ent.record.type === 'BRIDGE' && ent.destructibleSpan) {
        // Blow away center span while leaving bank highway abutments intact
        ent.destructibleSpan.visible = false;
      } else {
        ent.mesh.visible = false;
      }
      return ent.record;
    }
    return null;
  }

  private spawnForSlice(sliceIndex: number): void {
    const slice = this.river.planner.getSlice(sliceIndex);
    const zMid = (slice.zStart + slice.zEnd) / 2;

    // 1. Always spawn Bridge at exact section end slice
    if (slice.isBridgeSlice) {
      const spanWidth = slice.rightBank - slice.leftBank;
      const centerX = (slice.leftBank + slice.rightBank) / 2;
      const built = this.factory.createBridgeMesh(spanWidth);
      built.root.position.set(centerX, 0, zMid);
      this.root.add(built.root);

      this.entities.push({
        record: {
          id: this.nextEntityId++,
          type: 'BRIDGE',
          x: centerX,
          y: 2.0,
          z: zMid,
          halfWidth: spanWidth / 2 + 0.4,
          halfLength: 2.35,
          vx: 0,
          direction: 1,
          alive: true,
          triggered: false,
          section: slice.section,
          points: GAME_CONSTANTS.POINTS_BRIDGE,
          hitFlashTimer: 0,
          bobPhase: 0,
        },
        mesh: built.root,
        destructibleSpan: built.destructibleSpan,
      });
      this.slicesSinceLastFuel = 0;
      return;
    }

    // Keep bridge throat clear of overlapping ships/depots
    const localIdx = sliceIndex % GAME_CONSTANTS.SLICES_PER_SECTION;
    if (
      slice.isBridgeZone ||
      localIdx < 5 ||
      localIdx > GAME_CONSTANTS.BRIDGE_SLICE_OFFSET - 6
    ) {
      return;
    }

    this.slicesSinceLastFuel++;

    const r1 = hashFloat(sliceIndex * 13 + 7);
    const r2 = hashFloat(sliceIndex * 29 + 19);
    const r3 = hashFloat(sliceIndex * 47 + 31);

    // Pick channel (left or right if island exists)
    let chanMin = slice.leftBank;
    let chanMax = slice.rightBank;
    if (slice.hasIsland) {
      if (r2 > 0.5) {
        chanMin = slice.islandRight;
        chanMax = slice.rightBank;
      } else {
        chanMin = slice.leftBank;
        chanMax = slice.islandLeft;
      }
    }

    const chanWidth = chanMax - chanMin;
    if (chanWidth < 5.0) return;

    // 2. Guaranteed fair Fuel Depot cadence (every 15–21 slices)
    const fuelCadence = Math.min(22, 14 + Math.floor(slice.section * 0.8));
    if (
      this.slicesSinceLastFuel >= fuelCadence ||
      (this.slicesSinceLastFuel >= 10 && r1 < 0.09)
    ) {
      const margin = 2.0;
      const fx =
        chanMin +
        margin +
        r3 * Math.max(0.5, chanWidth - margin * 2);
      this.spawnEntity('FUEL', fx, zMid, slice.section, 0, 1);
      this.slicesSinceLastFuel = 0;
      return;
    }

    // 3. Enemy density scales smoothly with section number
    const spawnChance = Math.min(0.36, 0.14 + (slice.section - 1) * 0.032);
    // Avoid crowding consecutive slices
    if (sliceIndex % 2 !== 0 || r1 > spawnChance) {
      return;
    }

    // 4. Choose archetype by section & roll
    const jetChance = slice.section === 1 ? 0.06 : Math.min(0.24, 0.12 + slice.section * 0.025);
    const heliChance = Math.min(0.56, 0.36 + slice.section * 0.04);

    if (r2 < jetChance) {
      const dir: 1 | -1 = r3 > 0.5 ? 1 : -1;
      const startX = dir === 1 ? -34 : 34;
      const jetSpeed = (18.5 + Math.min(8, slice.section * 1.15)) * dir;
      this.spawnEntity('JET', startX, zMid, slice.section, jetSpeed, dir);
      return;
    }

    const dir: 1 | -1 = r3 > 0.5 ? 1 : -1;
    const margin = 2.5;
    const spawnX =
      chanMin + margin + r3 * Math.max(0.4, chanWidth - margin * 2);

    if (r2 < jetChance + heliChance) {
      const heliSpeed = (6.8 + Math.min(5.2, slice.section * 0.7)) * dir;
      this.spawnEntity('HELICOPTER', spawnX, zMid, slice.section, heliSpeed, dir);
    } else {
      const tankerSpeed = (3.8 + Math.min(3.5, slice.section * 0.5)) * dir;
      this.spawnEntity('TANKER', spawnX, zMid, slice.section, tankerSpeed, dir);
    }
  }

  private spawnEntity(
    type: Exclude<EnemyType, 'BRIDGE'>,
    x: number,
    z: number,
    section: number,
    vx: number,
    direction: 1 | -1
  ): void {
    let mesh: THREE.Group;
    let mainRotor: THREE.Object3D | undefined;
    let tailRotor: THREE.Object3D | undefined;
    let halfWidth = 1.6;
    let halfLength = 1.2;
    let points: number = GAME_CONSTANTS.POINTS_TANKER;
    let y = 0;

    if (type === 'TANKER') {
      mesh = this.factory.createTankerMesh();
      halfWidth = 2.25;
      halfLength = 0.85;
      points = GAME_CONSTANTS.POINTS_TANKER;
    } else if (type === 'HELICOPTER') {
      const built = this.factory.createHelicopterMesh();
      mesh = built.group;
      mainRotor = built.mainRotor;
      tailRotor = built.tailRotor;
      halfWidth = 1.55;
      halfLength = 0.95;
      points = GAME_CONSTANTS.POINTS_HELICOPTER;
      y = 0.1;
    } else if (type === 'FUEL') {
      mesh = this.factory.createFuelDepotMesh();
      halfWidth = 1.25;
      halfLength = 1.75;
      points = GAME_CONSTANTS.POINTS_FUEL;
    } else {
      mesh = this.factory.createEnemyJetMesh();
      halfWidth = 1.45;
      halfLength = 1.35;
      points = GAME_CONSTANTS.POINTS_JET;
      y = 0.15;
    }

    mesh.position.set(x, y, z);
    mesh.rotation.y = direction === 1 ? 0 : Math.PI;
    this.root.add(mesh);

    this.entities.push({
      record: {
        id: this.nextEntityId++,
        type,
        x,
        y,
        z,
        halfWidth,
        halfLength,
        vx,
        direction,
        alive: true,
        triggered: false,
        section,
        points,
        hitFlashTimer: 0,
        bobPhase: x * 0.4,
      },
      mesh,
      mainRotor,
      tailRotor,
    });
  }

  public dispose(): void {
    for (const ent of this.entities) {
      this.root.remove(ent.mesh);
    }
    this.entities.length = 0;
    this.recordsCache.length = 0;
  }
}
