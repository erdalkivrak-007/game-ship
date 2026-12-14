package com.riverraid3d.android.game

enum class GameState {
    START,
    PLAYING,
    PAUSED,
    EXPLODING,
    GAME_OVER
}

enum class MissileMode {
    A, // Straight forward
    B  // Guided laterally with player velocity
}

enum class EnemyType(val points: Int, val halfWidth: Float, val halfLength: Float) {
    TANKER(30, 2.25f, 0.85f),
    HELICOPTER(60, 1.55f, 0.95f),
    FUEL(80, 1.25f, 1.75f),
    JET(100, 1.45f, 1.35f),
    BRIDGE(500, 5.8f, 2.35f)
}

data class HudState(
    val gameState: GameState = GameState.START,
    val score: Int = 0,
    val highScore: Int = 0,
    val lives: Int = GameConstants.INITIAL_LIVES,
    val fuel: Int = GameConstants.FUEL_MAX.toInt(),
    val isLowFuel: Boolean = false,
    val isRefueling: Boolean = false,
    val bridgeNumber: Int = 1,
    val missileMode: MissileMode = MissileMode.A,
    val muted: Boolean = false,
    val patchUnlocked: Boolean = false,
    val showPatchBanner: Boolean = false
)

data class RiverSlice(
    val index: Int,
    val zStart: Float,
    val zEnd: Float,
    val leftBank: Float,
    val rightBank: Float,
    val hasIsland: Boolean,
    val islandLeft: Float,
    val islandRight: Float,
    val isBridgeZone: Boolean,
    val isBridgeSlice: Boolean,
    val section: Int
)

data class RiverBounds(
    val leftBank: Float,
    val rightBank: Float,
    val hasIsland: Boolean,
    val islandLeft: Float,
    val islandRight: Float,
    val isBridgeZone: Boolean,
    val section: Int
)

data class GameEntity(
    val id: Int,
    val type: EnemyType,
    var x: Float,
    var z: Float,
    var halfWidth: Float,
    var halfLength: Float,
    var vx: Float,
    var direction: Int,
    var alive: Boolean = true,
    var triggered: Boolean = false,
    val section: Int = 1,
    var animPhase: Float = 0f
)

data class Missile(
    var active: Boolean = false,
    var x: Float = 0f,
    var z: Float = 0f,
    var startZ: Float = 0f,
    var mode: MissileMode = MissileMode.A
)

data class ExplosionParticle(
    var active: Boolean = false,
    var x: Float = 0f,
    var y: Float = 0f,
    var z: Float = 0f,
    var vx: Float = 0f,
    var vy: Float = 0f,
    var vz: Float = 0f,
    var size: Float = 0.5f,
    var colorArgb: Long = 0xFFFFE44DL,
    var age: Float = 0f,
    var maxAge: Float = 0.5f
)

data class TouchControlState(
    var steerActive: Boolean = false,
    var moveX: Float = 0f,
    var throttleY: Float = 0f,
    var fireHeld: Boolean = false
)

object GameConstants {
    const val PLAYER_VISUAL_WIDTH = 2.6f
    const val PLAYER_VISUAL_LENGTH = 2.9f
    const val PLAYER_HITBOX_SCALE = 0.85f

    // Passability invariants
    const val MIN_TOTAL_RIVER_WIDTH = 9.6f      // >= 3.5 * PLAYER_VISUAL_WIDTH
    const val MIN_ISLAND_CHANNEL_WIDTH = 7.6f   // >= 2.8 * PLAYER_VISUAL_WIDTH
    const val MAX_DELTA_X_PER_SLICE = 1.35f

    const val SLICE_LENGTH = 4.0f
    const val SLICES_PER_SECTION = 88
    const val BRIDGE_SLICE_OFFSET = 82

    // Player physics
    const val LATERAL_MAX_SPEED = 19.5f
    const val LATERAL_ACCEL = 72.0f
    const val LATERAL_DAMPING = 7.4f
    const val SPEED_SLOW = 13.5f
    const val SPEED_CRUISE = 24.5f
    const val SPEED_FAST = 39.0f
    const val SPEED_DAMPING = 7.0f

    // Fuel
    const val FUEL_MAX = 100f
    const val FUEL_LOW_THRESHOLD = 25f
    const val FUEL_BURN_SLOW = 2.4f
    const val FUEL_BURN_CRUISE = 4.0f
    const val FUEL_BURN_FAST = 6.8f
    const val FUEL_REFILL_RATE = 36.0f

    // Missiles
    const val MISSILE_SPEED = 86.0f
    const val MISSILE_COOLDOWN = 0.2f
    const val MISSILE_MAX_RANGE = 95.0f
    const val MISSILE_GUIDED_FACTOR = 0.88f

    // Scoring & Progression
    const val INITIAL_LIVES = 3
    const val MAX_LIVES = 6
    const val EXTRA_LIFE_INTERVAL = 10000
    const val PATCH_SCORE_THRESHOLD = 15000
    const val MAX_DELTA_TIME = 0.05f
}
