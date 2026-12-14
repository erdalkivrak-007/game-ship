export type GameState =
  | 'START'
  | 'PLAYING'
  | 'PAUSED'
  | 'EXPLODING'
  | 'GAME_OVER';

export type MissileMode = 'A' | 'B';

export type EnemyType = 'TANKER' | 'HELICOPTER' | 'FUEL' | 'JET' | 'BRIDGE';

export interface HudState {
  gameState: GameState;
  score: number;
  highScore: number;
  lives: number;
  fuel: number; // 0..100
  isLowFuel: boolean;
  isRefueling: boolean;
  bridgeNumber: number;
  missileMode: MissileMode;
  muted: boolean;
  patchUnlocked: boolean;
  showPatchBanner: boolean;
  speedRatio: number; // 0 (slow), 0.5 (cruise), 1 (boost)
}

export interface InputState {
  moveX: number; // -1..1
  throttleY: number; // -1 (brake) .. 0 (cruise) .. 1 (boost)
  fire: boolean;
}

export interface TouchInputState {
  active: boolean;
  moveX: number; // -1..1
  throttleY: number; // -1..1
  fire: boolean;
}

export interface RiverSliceData {
  index: number;
  zStart: number; // closer to player (larger z, e.g., -4 * i)
  zEnd: number; // further ahead (smaller z, e.g., -4 * (i + 1))
  leftBank: number; // negative X boundary of river water
  rightBank: number; // positive X boundary of river water
  hasIsland: boolean;
  islandLeft: number; // left edge of central island
  islandRight: number; // right edge of central island
  isBridgeZone: boolean;
  isBridgeSlice: boolean;
  section: number;
}

export interface AABB2D {
  x: number;
  z: number;
  halfWidth: number;
  halfLength: number;
}

export interface EntityRecord {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  halfLength: number;
  vx: number;
  direction: 1 | -1;
  alive: boolean;
  triggered: boolean; // used for Enemy Jet flyby activation
  section: number;
  points: number;
  hitFlashTimer: number;
  bobPhase: number;
}

export const GAME_CONSTANTS = {
  // Player dimensions & forgiving hitbox (85% of visual size)
  PLAYER_VISUAL_WIDTH: 2.6,
  PLAYER_VISUAL_LENGTH: 2.9,
  PLAYER_HITBOX_SCALE: 0.85,
  PLAYER_Y: 1.35,

  // Mathematical passability guarantees
  // Min total river width >= 3.5 * PLAYER_VISUAL_WIDTH (9.1) -> use 9.6 for clean margin
  MIN_TOTAL_RIVER_WIDTH: 9.6,
  // Min independent channel width around islands >= 2.8 * PLAYER_VISUAL_WIDTH (7.28) -> use 7.6
  MIN_ISLAND_CHANNEL_WIDTH: 7.6,
  // Maximum consecutive slice edge drift to guarantee passable geometry
  MAX_DELTA_X_PER_SLICE: 1.35,
  // River slice dimensions
  SLICE_LENGTH: 4.0,
  SLICES_PER_SECTION: 88,
  BRIDGE_SLICE_OFFSET: 82,
  WORLD_OUTER_HALF_WIDTH: 72,
  CANYON_BANK_HEIGHT: 3.4,

  // Player physics
  LATERAL_MAX_SPEED: 19.5,
  LATERAL_ACCEL: 72.0,
  LATERAL_DAMPING: 7.4,
  SPEED_SLOW: 13.5,
  SPEED_CRUISE: 24.5,
  SPEED_FAST: 39.0,
  SPEED_DAMPING: 7.0,

  // Fuel
  FUEL_MAX: 100,
  FUEL_LOW_THRESHOLD: 25,
  FUEL_BURN_SLOW: 2.4,
  FUEL_BURN_CRUISE: 4.0,
  FUEL_BURN_FAST: 6.8,
  FUEL_REFILL_RATE: 36.0,

  // Missiles
  MISSILE_SPEED: 86.0,
  MISSILE_COOLDOWN: 0.2,
  MISSILE_MAX_RANGE: 95.0,
  MISSILE_POOL_SIZE: 6,
  MISSILE_GUIDED_FACTOR: 0.88,

  // Scoring & progression (Original Atari 2600 River Raid points)
  POINTS_TANKER: 30,
  POINTS_HELICOPTER: 60,
  POINTS_FUEL: 80,
  POINTS_JET: 100,
  POINTS_BRIDGE: 500,
  EXTRA_LIFE_INTERVAL: 10000,
  PATCH_SCORE_THRESHOLD: 15000,
  INITIAL_LIVES: 3,
  MAX_LIVES: 6,

  // Frame clamping & HUD throttling
  MAX_DELTA_TIME: 0.05,
  HUD_THROTTLE_MS: 66, // ~15 Hz for continuous values
} as const;

export const ATARI_PALETTE = {
  SKY: 0x7ac5f0,
  FOG: 0x7ac5f0,
  WATER: 0x2249c8,
  WATER_DEEP: 0x1a38a3,
  GRASS_TOP: 0x45a33b,
  GRASS_ALT: 0x3b9132,
  CLIFF_WALL: 0x7b5e36,
  CLIFF_EDGE: 0x2e7528,
  ROAD_ASPHALT: 0x40444a,
  ROAD_STRIPE: 0xf5d442,
  BRIDGE_STEEL: 0xd1a036,
  BRIDGE_PIER: 0x6b6f75,
  JET_WHITE: 0xf4f5f0,
  JET_YELLOW: 0xf7cf36,
  JET_RED: 0xd93829,
  JET_CANOPY: 0x16263b,
  TANKER_HULL: 0xc93b2b,
  TANKER_DECK: 0x204d78,
  TANKER_CABIN: 0xeaece8,
  HELI_BODY: 0x20689c,
  HELI_ACCENT: 0xf2c938,
  HELI_ROTOR: 0x1e2226,
  FUEL_RED: 0xdf3229,
  FUEL_WHITE: 0xf5f5f2,
  ENEMY_JET_MAIN: 0x27407a,
  ENEMY_JET_TRIM: 0xf26422,
  MISSILE_CORE: 0xffe44d,
  MISSILE_TIP: 0xff451a,
} as const;
