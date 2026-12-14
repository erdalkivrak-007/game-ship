import * as THREE from 'three';
import {
  ATARI_PALETTE,
  GAME_CONSTANTS,
  RiverSliceData,
} from '../types/game';
import { MeshFactory } from './MeshFactory';

/**
 * Deterministic PRNG (Mulberry32) so river slices and checkpoints are
 * repeatable and mathematically verifiable across resets and unit tests.
 */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RiverBoundsAtZ {
  leftBank: number;
  rightBank: number;
  hasIsland: boolean;
  islandLeft: number;
  islandRight: number;
  isBridgeZone: boolean;
  section: number;
}

/**
 * Pure deterministic procedural river layout planner with strict mathematical
 * passability guarantees (zero Three.js/DOM dependencies so unit tests run in ms).
 */
export class RiverLayoutPlanner {
  private readonly slices = new Map<number, RiverSliceData>();
  private readonly rand: () => number;

  // Running state for sequential forward generation
  private maxGeneratedIndex = -1;
  private curCenter = 0;
  private targetCenter = 0;
  private curHalfWidth = 11.5;
  private targetHalfWidth = 11.5;
  private retargetCountdown = 12;

  private islandActive = false;
  private islandRemaining = 0;
  private islandCooldown = 22;
  private curIslandHalf = 0;
  private targetIslandHalf = 0;

  constructor(seed = 26001982) {
    this.rand = seededRandom(seed);
  }

  public ensureGeneratedUpTo(targetIndex: number): void {
    while (this.maxGeneratedIndex < targetIndex) {
      this.generateNextSlice();
    }
  }

  public getSlice(index: number): RiverSliceData {
    const clampedIdx = Math.max(0, index);
    this.ensureGeneratedUpTo(clampedIdx);
    return this.slices.get(clampedIdx)!;
  }

  private generateNextSlice(): RiverSliceData {
    const index = this.maxGeneratedIndex + 1;
    this.maxGeneratedIndex = index;

    const sliceLen = GAME_CONSTANTS.SLICE_LENGTH;
    const perSec = GAME_CONSTANTS.SLICES_PER_SECTION;
    const bridgeOffset = GAME_CONSTANTS.BRIDGE_SLICE_OFFSET;
    const section = Math.floor(index / perSec) + 1;
    const localIdx = index % perSec;

    const minHalfWidth = GAME_CONSTANTS.MIN_TOTAL_RIVER_WIDTH / 2; // >= 4.8 (width >= 9.6 >= 3.5 * 2.6)
    const minChan = GAME_CONSTANTS.MIN_ISLAND_CHANNEL_WIDTH; // >= 7.6 (>= 2.8 * 2.6)
    const maxDelta = GAME_CONSTANTS.MAX_DELTA_X_PER_SLICE;

    // Gradual section difficulty narrowing (still strictly obeying minHalfWidth)
    const sectionNarrow = Math.min(3.2, (section - 1) * 0.55);
    const maxAllowedHalfWidth = Math.max(10.5, 16.5 - sectionNarrow);

    const isSafeStart = index < 14;
    const isPostBridgeSafe = localIdx < 8;
    const isBridgeApproach = localIdx >= bridgeOffset - 10;
    const isBridgeThroat =
      localIdx >= bridgeOffset - 3 && localIdx <= bridgeOffset + 3;
    const isBridgeSlice = localIdx === bridgeOffset;

    if (isSafeStart) {
      // Wide, straight, welcoming opening corridor so the player survives first seconds safely
      this.targetCenter = 0;
      this.targetHalfWidth = 11.8;
      this.islandActive = false;
      this.curIslandHalf = 0;
      this.targetIslandHalf = 0;
    } else if (isBridgeApproach) {
      // Smoothly converge into centered bridge canyon throat
      this.targetCenter = 0;
      this.targetHalfWidth = Math.max(minHalfWidth + 0.65, 5.5); // 11.0 width (> 9.6)
      this.islandActive = false;
      this.islandRemaining = 0;
      this.targetIslandHalf = 0;
    } else if (isPostBridgeSafe) {
      // Open river cleanly right after the bridge checkpoint
      this.targetCenter = 0;
      this.targetHalfWidth = Math.max(minHalfWidth + 4.5, 11.2 - sectionNarrow * 0.4);
      this.islandActive = false;
      this.targetIslandHalf = 0;
      this.islandCooldown = Math.max(this.islandCooldown, 14);
    } else {
      // Normal meandering river segment
      this.retargetCountdown--;
      if (this.retargetCountdown <= 0) {
        this.retargetCountdown = 8 + Math.floor(this.rand() * 12);
        const maxCenterDrift = 11.0;
        this.targetCenter = (this.rand() * 2 - 1) * maxCenterDrift;
        const baseMin = this.islandActive
          ? minChan + 2.4
          : Math.max(minHalfWidth + 0.8, 7.6 - sectionNarrow * 0.4);
        this.targetHalfWidth =
          baseMin +
          this.rand() * Math.max(2.0, maxAllowedHalfWidth - baseMin);
      }

      // Island scheduling (only when enough room before bridge approach)
      if (!this.islandActive) {
        this.islandCooldown--;
        const roomBeforeBridge = bridgeOffset - 18 - localIdx;
        if (this.islandCooldown <= 0 && roomBeforeBridge >= 16) {
          this.islandActive = true;
          this.islandRemaining = Math.min(
            roomBeforeBridge - 4,
            12 + Math.floor(this.rand() * 12)
          );
          // Widen river first so BOTH channels independently satisfy >= 2.8 * playerWidth
          this.targetIslandHalf = 1.9 + this.rand() * 2.1;
          this.targetHalfWidth = Math.max(
            this.targetHalfWidth,
            minChan + this.targetIslandHalf + 1.0
          );
          this.targetCenter = Math.max(-5, Math.min(5, this.targetCenter));
        }
      } else {
        this.islandRemaining--;
        if (this.islandRemaining <= 0) {
          this.islandActive = false;
          this.targetIslandHalf = 0;
          this.islandCooldown = 16 + Math.floor(this.rand() * 16);
        } else {
          // Maintain sufficient width while island is active
          this.targetHalfWidth = Math.max(
            this.targetHalfWidth,
            minChan + this.targetIslandHalf + 0.8
          );
        }
      }
    }

    // Previous slice banks for strict maxDeltaX clamping
    const prevSlice =
      index > 0 ? this.slices.get(index - 1) : undefined;
    const prevLeft = prevSlice ? prevSlice.leftBank : -11.8;
    const prevRight = prevSlice ? prevSlice.rightBank : 11.8;

    // Move center and halfWidth smoothly toward target
    const desiredLeft = this.targetCenter - this.targetHalfWidth;
    const desiredRight = this.targetCenter + this.targetHalfWidth;

    let leftBank =
      prevLeft +
      Math.max(-maxDelta, Math.min(maxDelta, desiredLeft - prevLeft));
    let rightBank =
      prevRight +
      Math.max(-maxDelta, Math.min(maxDelta, desiredRight - prevRight));

    // Clamp inside outer world margin
    const maxBankAbs = 27.5;
    leftBank = Math.max(-maxBankAbs, leftBank);
    rightBank = Math.min(maxBankAbs, rightBank);

    // Hard guarantee #1: Total river width >= MIN_TOTAL_RIVER_WIDTH
    if (rightBank - leftBank < GAME_CONSTANTS.MIN_TOTAL_RIVER_WIDTH) {
      const mid = (leftBank + rightBank) / 2;
      const half = GAME_CONSTANTS.MIN_TOTAL_RIVER_WIDTH / 2;
      leftBank = mid - half;
      rightBank = mid + half;
    }

    this.curCenter = (leftBank + rightBank) / 2;
    this.curHalfWidth = (rightBank - leftBank) / 2;

    // Island sizing & Hard guarantee #2: Independent left & right channels >= MIN_ISLAND_CHANNEL_WIDTH
    let hasIsland = false;
    let islandLeft = this.curCenter;
    let islandRight = this.curCenter;

    const maxPermissibleIslandHalf = this.curHalfWidth - minChan;
    if (
      (this.islandActive || this.curIslandHalf > 0.1) &&
      maxPermissibleIslandHalf >= 0.8 &&
      !isBridgeApproach &&
      !isSafeStart
    ) {
      const desiredHalf = this.islandActive
        ? Math.min(this.targetIslandHalf, maxPermissibleIslandHalf)
        : 0;
      const step = Math.max(
        -maxDelta * 0.75,
        Math.min(maxDelta * 0.75, desiredHalf - this.curIslandHalf)
      );
      this.curIslandHalf = Math.max(
        0,
        Math.min(maxPermissibleIslandHalf, this.curIslandHalf + step)
      );

      if (this.curIslandHalf >= 0.65) {
        hasIsland = true;
        islandLeft = this.curCenter - this.curIslandHalf;
        islandRight = this.curCenter + this.curIslandHalf;

        // Re-verify both independent channel widths strictly
        const leftChannel = islandLeft - leftBank;
        const rightChannel = rightBank - islandRight;
        if (leftChannel < minChan || rightChannel < minChan) {
          hasIsland = false;
          this.curIslandHalf = 0;
          islandLeft = this.curCenter;
          islandRight = this.curCenter;
        }
      }
    } else {
      this.curIslandHalf = Math.max(0, this.curIslandHalf - maxDelta * 0.85);
    }

    const slice: RiverSliceData = {
      index,
      zStart: -index * sliceLen,
      zEnd: -(index + 1) * sliceLen,
      leftBank,
      rightBank,
      hasIsland,
      islandLeft,
      islandRight,
      isBridgeZone: isBridgeThroat,
      isBridgeSlice,
      section,
    };

    this.slices.set(index, slice);
    return slice;
  }

  /**
   * Returns interpolated river boundaries at an arbitrary world Z coordinate (z <= 0).
   */
  public getBoundsAtZ(z: number): RiverBoundsAtZ {
    const sliceLen = GAME_CONSTANTS.SLICE_LENGTH;
    const rawIdx = Math.max(0, -z / sliceLen);
    const idx0 = Math.floor(rawIdx);
    const t = rawIdx - idx0;

    const s0 = this.getSlice(idx0);
    const s1 = this.getSlice(idx0 + 1);

    const leftBank = s0.leftBank + (s1.leftBank - s0.leftBank) * t;
    const rightBank = s0.rightBank + (s1.rightBank - s0.rightBank) * t;

    let hasIsland = false;
    let islandLeft = (leftBank + rightBank) / 2;
    let islandRight = islandLeft;

    if (s0.hasIsland && s1.hasIsland) {
      hasIsland = true;
      islandLeft = s0.islandLeft + (s1.islandLeft - s0.islandLeft) * t;
      islandRight = s0.islandRight + (s1.islandRight - s0.islandRight) * t;
    } else if (s0.hasIsland && t < 0.5) {
      hasIsland = true;
      islandLeft = s0.islandLeft;
      islandRight = s0.islandRight;
    } else if (s1.hasIsland && t >= 0.5) {
      hasIsland = true;
      islandLeft = s1.islandLeft;
      islandRight = s1.islandRight;
    }

    return {
      leftBank,
      rightBank,
      hasIsland,
      islandLeft,
      islandRight,
      isBridgeZone: s0.isBridgeZone,
      section: s0.section,
    };
  }

  /**
   * Exact X-Z collision query required by game spec:
   * Returns true if an object centered at (x, z) with given halfWidth overlaps
   * the left bank, right bank, or central island.
   */
  public isPointInWall(x: number, z: number, halfWidth: number): boolean {
    const b = this.getBoundsAtZ(z);
    if (x - halfWidth <= b.leftBank || x + halfWidth >= b.rightBank) {
      return true;
    }
    if (b.hasIsland) {
      if (x + halfWidth >= b.islandLeft && x - halfWidth <= b.islandRight) {
        return true;
      }
    }
    return false;
  }

  /**
   * Computes a safe X center inside navigable water at Z (picks wider channel if island exists).
   */
  public getSafeCenterAtZ(z: number): number {
    const b = this.getBoundsAtZ(z);
    if (!b.hasIsland) {
      return (b.leftBank + b.rightBank) / 2;
    }
    const leftW = b.islandLeft - b.leftBank;
    const rightW = b.rightBank - b.islandRight;
    if (leftW >= rightW) {
      return (b.leftBank + b.islandLeft) / 2;
    }
    return (b.islandRight + b.rightBank) / 2;
  }
}

interface SliceVisual {
  index: number;
  group: THREE.Group;
}

/**
 * 3D Three.js Canyon River Renderer backed by RiverLayoutPlanner.
 * Streams canyon slices ahead of the player and recycles passed slices cleanly.
 */
export class RiverGenerator {
  public readonly planner: RiverLayoutPlanner;
  public readonly root = new THREE.Group();

  private readonly factory: MeshFactory;
  private readonly sliceVisuals = new Map<number, SliceVisual>();

  private readonly grassMat: THREE.MeshStandardMaterial;
  private readonly cliffMat: THREE.MeshStandardMaterial;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly unitBoxGeo: THREE.BoxGeometry;
  private readonly waterPlane: THREE.Mesh;

  private readonly visibleBehind = 8;
  private readonly visibleAhead = 56;
  private waterScroll = 0;

  constructor(factory: MeshFactory, seed = 26001982) {
    this.factory = factory;
    this.planner = new RiverLayoutPlanner(seed);

    this.unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: factory.getGrassTexture(),
      roughness: 0.88,
      metalness: 0.04,
    });

    this.cliffMat = new THREE.MeshStandardMaterial({
      color: ATARI_PALETTE.CLIFF_WALL,
      bumpMap: factory.getCliffBumpTexture(),
      bumpScale: 0.18,
      roughness: 0.92,
      metalness: 0.05,
    });

    this.waterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: factory.getWaterTexture(),
      roughness: 0.24,
      metalness: 0.22,
    });

    // Continuous river water bed following player Z
    const waterGeo = new THREE.PlaneGeometry(140, 320, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterPlane = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterPlane.position.set(0, 0, -90);
    this.waterPlane.receiveShadow = true;
    this.root.add(this.waterPlane);
  }

  public isPointInWall(x: number, z: number, halfWidth: number): boolean {
    return this.planner.isPointInWall(x, z, halfWidth);
  }

  public getBoundsAtZ(z: number): RiverBoundsAtZ {
    return this.planner.getBoundsAtZ(z);
  }

  public getSafeCenterAtZ(z: number): number {
    return this.planner.getSafeCenterAtZ(z);
  }

  public update(playerZ: number, dt: number): void {
    const sliceLen = GAME_CONSTANTS.SLICE_LENGTH;
    const playerSliceIdx = Math.floor(-playerZ / sliceLen);
    const minIdx = playerSliceIdx - this.visibleBehind;
    const maxIdx = Math.max(0, playerSliceIdx) + this.visibleAhead;

    // Keep water plane aligned under camera view & animate retro river ripples
    this.waterPlane.position.z = playerZ - 88;
    this.waterScroll += dt * 0.55;
    const wTex = this.factory.getWaterTexture();
    wTex.offset.y = -this.waterScroll;
    wTex.offset.x = Math.sin(this.waterScroll * 0.7) * 0.04;

    // Remove slices far behind the camera
    for (const [idx, visual] of this.sliceVisuals.entries()) {
      if (idx < minIdx || idx > maxIdx) {
        this.root.remove(visual.group);
        this.sliceVisuals.delete(idx);
      }
    }

    // Build any newly visible slices (including seamless behind-camera filler slices for idx < 0)
    for (let idx = minIdx; idx <= maxIdx; idx++) {
      if (!this.sliceVisuals.has(idx)) {
        const data =
          idx < 0
            ? this.createStartFillerSlice(idx)
            : this.planner.getSlice(idx);
        const visual = this.buildSliceVisual(data);
        this.sliceVisuals.set(idx, visual);
        this.root.add(visual.group);
      }
    }
  }

  private createStartFillerSlice(index: number): RiverSliceData {
    const sliceLen = GAME_CONSTANTS.SLICE_LENGTH;
    const first = this.planner.getSlice(0);
    return {
      index,
      zStart: -index * sliceLen,
      zEnd: -(index + 1) * sliceLen,
      leftBank: first.leftBank,
      rightBank: first.rightBank,
      hasIsland: false,
      islandLeft: 0,
      islandRight: 0,
      isBridgeZone: false,
      isBridgeSlice: false,
      section: 1,
    };
  }

  private buildSliceVisual(slice: RiverSliceData): SliceVisual {
    const group = new THREE.Group();
    const sliceLen = GAME_CONSTANTS.SLICE_LENGTH;
    const zMid = (slice.zStart + slice.zEnd) / 2;
    const outerHalf = GAME_CONSTANTS.WORLD_OUTER_HALF_WIDTH;
    const bankH = GAME_CONSTANTS.CANYON_BANK_HEIGHT;

    // Slight overlap (+0.12) in Z eliminates seams between adjacent slices
    const zDepth = sliceLen + 0.14;

    // --- Left Bank ---
    const leftWidth = Math.max(4, slice.leftBank - -outerHalf);
    const leftCenterX = -outerHalf + leftWidth / 2;

    const leftCliff = new THREE.Mesh(this.unitBoxGeo, this.cliffMat);
    leftCliff.scale.set(leftWidth, bankH - 0.5, zDepth);
    leftCliff.position.set(leftCenterX, (bankH - 0.5) / 2, zMid);
    leftCliff.receiveShadow = true;
    group.add(leftCliff);

    const leftGrass = new THREE.Mesh(this.unitBoxGeo, this.grassMat);
    leftGrass.scale.set(leftWidth + 0.35, 0.55, zDepth);
    leftGrass.position.set(leftCenterX + 0.12, bankH - 0.22, zMid);
    leftGrass.receiveShadow = true;
    group.add(leftGrass);

    // --- Right Bank ---
    const rightWidth = Math.max(4, outerHalf - slice.rightBank);
    const rightCenterX = slice.rightBank + rightWidth / 2;

    const rightCliff = new THREE.Mesh(this.unitBoxGeo, this.cliffMat);
    rightCliff.scale.set(rightWidth, bankH - 0.5, zDepth);
    rightCliff.position.set(rightCenterX, (bankH - 0.5) / 2, zMid);
    rightCliff.receiveShadow = true;
    group.add(rightCliff);

    const rightGrass = new THREE.Mesh(this.unitBoxGeo, this.grassMat);
    rightGrass.scale.set(rightWidth + 0.35, 0.55, zDepth);
    rightGrass.position.set(rightCenterX - 0.12, bankH - 0.22, zMid);
    rightGrass.receiveShadow = true;
    group.add(rightGrass);

    // --- Central Island (if present) ---
    if (slice.hasIsland) {
      const islW = Math.max(0.8, slice.islandRight - slice.islandLeft);
      const islX = (slice.islandLeft + slice.islandRight) / 2;

      const islCliff = new THREE.Mesh(this.unitBoxGeo, this.cliffMat);
      islCliff.scale.set(islW, bankH - 0.85, zDepth);
      islCliff.position.set(islX, (bankH - 0.85) / 2, zMid);
      islCliff.receiveShadow = true;
      group.add(islCliff);

      const islGrass = new THREE.Mesh(this.unitBoxGeo, this.grassMat);
      islGrass.scale.set(islW + 0.25, 0.5, zDepth);
      islGrass.position.set(islX, bankH - 0.62, zMid);
      islGrass.receiveShadow = true;
      group.add(islGrass);

      // Decorative pine tree on wide island slices
      if (islW > 2.4 && slice.index % 3 === 0) {
        const tree = this.factory.createPineTreeMesh();
        tree.position.set(islX, bankH - 0.37, zMid);
        const s = 0.72 + ((slice.index * 17) % 5) * 0.07;
        tree.scale.setScalar(s);
        group.add(tree);
      }
    }

    // --- Scenic Bank Trees & Retro Houses (skip exact bridge highway slice) ---
    if (!slice.isBridgeZone) {
      const hash = (slice.index * 2654435761) >>> 0;
      const bankTopY = bankH + 0.05;

      // Left side scenery
      if (hash % 3 === 0) {
        const tree = this.factory.createPineTreeMesh();
        const offset = 3.2 + (hash % 11) * 1.4;
        tree.position.set(slice.leftBank - offset, bankTopY, zMid);
        tree.scale.setScalar(0.85 + (hash % 4) * 0.12);
        group.add(tree);
      } else if (hash % 13 === 1) {
        const house = this.factory.createHouseMesh();
        house.position.set(slice.leftBank - 6.8, bankTopY, zMid);
        house.rotation.y = Math.PI * 0.12;
        group.add(house);
      }

      // Right side scenery
      if ((hash >> 4) % 3 === 1) {
        const tree = this.factory.createPineTreeMesh();
        const offset = 3.4 + ((hash >> 8) % 11) * 1.4;
        tree.position.set(slice.rightBank + offset, bankTopY, zMid);
        tree.scale.setScalar(0.85 + ((hash >> 12) % 4) * 0.12);
        group.add(tree);
      } else if ((hash >> 5) % 13 === 2) {
        const house = this.factory.createHouseMesh();
        house.position.set(slice.rightBank + 6.8, bankTopY, zMid);
        house.rotation.y = -Math.PI * 0.12;
        group.add(house);
      }
    }

    return { index: slice.index, group };
  }

  public clearVisuals(): void {
    for (const visual of this.sliceVisuals.values()) {
      this.root.remove(visual.group);
    }
    this.sliceVisuals.clear();
  }

  public dispose(): void {
    this.clearVisuals();
    this.unitBoxGeo.dispose();
    this.grassMat.dispose();
    this.cliffMat.dispose();
    this.waterMat.dispose();
    this.waterPlane.geometry.dispose();
  }
}
