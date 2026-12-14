import test from 'node:test';
import assert from 'node:assert/strict';
import { EntityRecord, GAME_CONSTANTS } from '../types/game';
import {
  CollisionSystem,
  checkAABBOverlap,
  getPlayerHitbox,
} from './CollisionSystem';
import { MissileData, stepMissilePosition } from './MissileSystem';
import { PlayerKinematics, stepPlayerKinematics } from './PlayerJet';
import { RiverLayoutPlanner } from './RiverGenerator';

test('RiverLayoutPlanner guarantees passability across 600 slices (width, islands, maxDeltaX, bridges)', () => {
  const planner = new RiverLayoutPlanner(26001982);
  const minTotal = 3.5 * GAME_CONSTANTS.PLAYER_VISUAL_WIDTH;
  const minChannel = 2.8 * GAME_CONSTANTS.PLAYER_VISUAL_WIDTH;
  const maxDelta = GAME_CONSTANTS.MAX_DELTA_X_PER_SLICE + 1e-6;

  let islandCount = 0;
  let bridgeCount = 0;
  let prevLeft = planner.getSlice(0).leftBank;
  let prevRight = planner.getSlice(0).rightBank;

  for (let i = 0; i < 600; i++) {
    const s = planner.getSlice(i);
    const totalWidth = s.rightBank - s.leftBank;

    assert.ok(
      totalWidth >= minTotal,
      `Slice ${i} total width ${totalWidth.toFixed(2)} < 3.5x player width (${minTotal.toFixed(2)})`
    );

    if (i > 0) {
      assert.ok(
        Math.abs(s.leftBank - prevLeft) <= maxDelta + 0.01,
        `Slice ${i} leftBank jumped by ${Math.abs(s.leftBank - prevLeft).toFixed(2)}`
      );
      assert.ok(
        Math.abs(s.rightBank - prevRight) <= maxDelta + 0.01,
        `Slice ${i} rightBank jumped by ${Math.abs(s.rightBank - prevRight).toFixed(2)}`
      );
    }

    if (s.hasIsland) {
      islandCount++;
      const leftChan = s.islandLeft - s.leftBank;
      const rightChan = s.rightBank - s.islandRight;
      assert.ok(
        leftChan >= minChannel,
        `Slice ${i} left island channel ${leftChan.toFixed(2)} < 2.8x player width (${minChannel.toFixed(2)})`
      );
      assert.ok(
        rightChan >= minChannel,
        `Slice ${i} right island channel ${rightChan.toFixed(2)} < 2.8x player width (${minChannel.toFixed(2)})`
      );
    }

    if (s.isBridgeSlice) {
      bridgeCount++;
      assert.equal(s.hasIsland, false, 'Bridge slice must not contain an island');
    }

    prevLeft = s.leftBank;
    prevRight = s.rightBank;
  }

  // Ensure features actually generated so checks are non-vacuous
  assert.ok(islandCount > 20, `Expected procedural islands to form, got ${islandCount}`);
  assert.ok(bridgeCount >= 6, `Expected >= 6 section bridges, got ${bridgeCount}`);

  // Opening spawn corridor (slices 0..10) must be wide and safe at x = 0
  for (let i = 0; i < 10; i++) {
    const z = -i * GAME_CONSTANTS.SLICE_LENGTH - 2;
    assert.equal(
      planner.isPointInWall(0, z, GAME_CONSTANTS.PLAYER_VISUAL_WIDTH / 2),
      false,
      `Spawn center at z=${z} must be navigable`
    );
  }
});

test('RiverLayoutPlanner isPointInWall accurately detects banks, open water, and islands', () => {
  const planner = new RiverLayoutPlanner(26001982);
  // Find a slice with an island
  let islandSliceIndex = -1;
  for (let i = 0; i < 300; i++) {
    if (planner.getSlice(i).hasIsland) {
      islandSliceIndex = i;
      break;
    }
  }
  assert.ok(islandSliceIndex >= 0, 'Should find at least one island slice');

  const slice = planner.getSlice(islandSliceIndex);
  const zMid = (slice.zStart + slice.zEnd) / 2;
  const hw = 1.0;

  // Center of island should collide
  const islCenter = (slice.islandLeft + slice.islandRight) / 2;
  assert.equal(planner.isPointInWall(islCenter, zMid, hw), true);

  // Center of left and right channels should be clear
  const leftChanMid = (slice.leftBank + slice.islandLeft) / 2;
  const rightChanMid = (slice.islandRight + slice.rightBank) / 2;
  assert.equal(planner.isPointInWall(leftChanMid, zMid, hw), false);
  assert.equal(planner.isPointInWall(rightChanMid, zMid, hw), false);

  // Beyond outer banks should collide
  assert.equal(planner.isPointInWall(slice.leftBank - 1, zMid, hw), true);
  assert.equal(planner.isPointInWall(slice.rightBank + 1, zMid, hw), true);
});

test('CollisionSystem enforces 85% forgiving player hitbox, refuel overlap, and missile hits', () => {
  const hitbox = getPlayerHitbox(0, -10);
  assert.ok(
    Math.abs(
      hitbox.halfWidth -
        (GAME_CONSTANTS.PLAYER_VISUAL_WIDTH * 0.85) / 2
    ) < 1e-6
  );

  assert.equal(
    checkAABBOverlap(
      { x: 0, z: 0, halfWidth: 1, halfLength: 1 },
      { x: 1.5, z: 0, halfWidth: 1, halfLength: 1 }
    ),
    true
  );
  assert.equal(
    checkAABBOverlap(
      { x: 0, z: 0, halfWidth: 1, halfLength: 1 },
      { x: 2.5, z: 0, halfWidth: 1, halfLength: 1 }
    ),
    false
  );

  const planner = new RiverLayoutPlanner(26001982);
  const collisions = new CollisionSystem();

  const fuelEntity: EntityRecord = {
    id: 1,
    type: 'FUEL',
    x: 0,
    y: 0,
    z: -12,
    halfWidth: 1.25,
    halfLength: 1.75,
    vx: 0,
    direction: 1,
    alive: true,
    triggered: false,
    section: 1,
    points: GAME_CONSTANTS.POINTS_FUEL,
    hitFlashTimer: 0,
    bobPhase: 0,
  };

  // Flying over fuel depot refuels without crashing player
  const pCol = collisions.checkPlayerCollisions(0, -12, planner, [fuelEntity]);
  assert.equal(pCol.crashedWall, false);
  assert.equal(pCol.crashedEntity, null);
  assert.equal(pCol.refuelingDepot?.id, 1);

  // Shooting fuel depot with a missile hits it for 80 points
  const mHits = collisions.checkMissileCollisions(
    [{ index: 0, x: 0.2, z: -12.1, halfWidth: 0.36, halfLength: 0.85 }],
    planner,
    [fuelEntity]
  );
  assert.equal(mHits.length, 1);
  assert.equal(mHits[0].entity?.id, 1);
  assert.equal(mHits[0].entity?.points, 80);
});

test('PlayerJet kinematics preserve lateral momentum (inertia), bank roll, and throttle speed', () => {
  let k: PlayerKinematics = {
    x: 0,
    z: -6,
    vx: 0,
    forwardSpeed: GAME_CONSTANTS.SPEED_CRUISE,
    bankAngle: 0,
    pitchAngle: 0,
    speedRatio: 0.5,
  };

  // Steer right + boost for 0.3s
  for (let i = 0; i < 18; i++) {
    k = stepPlayerKinematics(k, { moveX: 1, throttleY: 1 }, 1 / 60);
  }
  assert.ok(k.vx > 8, `Expected positive vx when steering right, got ${k.vx}`);
  assert.ok(k.bankAngle < -0.1, `Expected negative Z bank roll when moving right, got ${k.bankAngle}`);
  assert.ok(
    k.forwardSpeed > GAME_CONSTANTS.SPEED_CRUISE + 4,
    'Throttle up should increase forward speed'
  );

  // Release steering: player should glide with inertia (not snap instantly to vx=0)
  const vxBeforeRelease = k.vx;
  k = stepPlayerKinematics(k, { moveX: 0, throttleY: 0 }, 1 / 60);
  assert.ok(
    k.vx > 0 && k.vx < vxBeforeRelease,
    `Expected smooth momentum decay after release, got ${k.vx} vs ${vxBeforeRelease}`
  );
});

test('MissileSystem Mod A flies straight while Mod B tracks player lateral velocity', () => {
  const mA: MissileData = {
    active: true,
    x: 0,
    y: 1.3,
    z: -10,
    startZ: -10,
    mode: 'A',
  };
  const mB: MissileData = {
    active: true,
    x: 0,
    y: 1.3,
    z: -10,
    startZ: -10,
    mode: 'B',
  };

  stepMissilePosition(mA, 15, 0.1);
  stepMissilePosition(mB, 15, 0.1);

  assert.equal(mA.x, 0, 'Mod A missile must maintain straight X axis');
  assert.ok(mB.x > 1.0, `Mod B missile must steer laterally with player Vx, got ${mB.x}`);
  assert.ok(mA.z < -10 && mB.z < -10, 'Both missile modes advance along -Z');
});

test('Android PWA PNG icons exist with valid PNG signatures and compliant resolutions', async () => {
  const fs = await import('node:fs');
  const expected: Array<[string, number, number]> = [
    ['public/pwa-192x192.png', 192, 192],
    ['public/pwa-512x512.png', 512, 512],
    ['public/pwa-maskable-512x512.png', 512, 512],
    ['public/apple-touch-icon.png', 180, 180],
  ];

  for (const [filePath, expW, expH] of expected) {
    const buf = fs.readFileSync(filePath);
    assert.equal(buf[0], 137, `${filePath} must have PNG header`);
    assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG');
    assert.equal(buf.readUInt32BE(16), expW, `${filePath} width must be ${expW}`);
    assert.equal(buf.readUInt32BE(20), expH, `${filePath} height must be ${expH}`);
  }
});

test('triggerAndroidHaptic respects enabled flag and handles headless Node safely', async () => {
  const { triggerAndroidHaptic } = await import('../utils/androidHaptics');
  assert.equal(triggerAndroidHaptic('fire', false), false);
  assert.equal(triggerAndroidHaptic('bridge', true), false);
});
