package com.riverraid3d.android.game

import android.content.Context
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sign
import kotlin.math.sin
import kotlin.random.Random

/**
 * Full 60 FPS River Raid 3D Android game simulation engine.
 * Implements lateral inertia, bank roll, speed throttle, Mod A/B missiles,
 * Tanker/Helicopter/Fuel/Jet/Bridge AI, checkpoints, and 15,000pt Patch achievement.
 */
class RiverRaidEngine(
    context: Context,
    private val onHaptic: (durationMs: Long) -> Unit
) {
    private val prefs = context.getSharedPreferences("river_raid_3d", Context.MODE_PRIVATE)
    val sound = RetroSoundEngine()
    val river = RiverGenerator(26001982)

    var gameState: GameState = GameState.START
        private set
    var score: Int = 0
        private set
    var highScore: Int = prefs.getInt("high_score", 0)
        private set
    var lives: Int = GameConstants.INITIAL_LIVES
        private set
    var fuel: Float = GameConstants.FUEL_MAX
        private set
    var bridgeNumber: Int = 1
        private set
    var missileMode: MissileMode = MissileMode.A
        private set
    var patchUnlocked: Boolean = false
        private set
    var patchBannerTimer: Float = 0f
        private set
    var isRefueling: Boolean = false
        private set

    // Player kinematics
    var playerX: Float = 0f
        private set
    var playerZ: Float = -6f
        private set
    var playerVx: Float = 0f
        private set
    var forwardSpeed: Float = GameConstants.SPEED_CRUISE
        private set
    var bankAngle: Float = 0f
        private set
    var speedRatio: Float = 0.5f
        private set
    var playerAlive: Boolean = true
        private set
    var invulnerableTimer: Float = 0f
        private set

    // Camera juice & timers
    var shakeTrauma: Float = 0f
        private set
    var waterScroll: Float = 0f
        private set
    var animTime: Float = 0f
        private set

    private var checkpointZ: Float = -6f
    private var nextExtraLifeScore: Int = GameConstants.EXTRA_LIFE_INTERVAL
    private var missileCooldown: Float = 0f
    private var explodeTimer: Float = 0f
    private var hitstopTimer: Float = 0f
    private var maxSpawnedSlice: Int = 10
    private var slicesSinceLastFuel: Int = 0
    private var nextEntityId: Int = 1

    val touchInput = TouchControlState()
    private var fireQueued = false

    val entities = ArrayList<GameEntity>(64)
    val missiles = Array(6) { Missile() }
    val particles = Array(140) { ExplosionParticle() }
    private var particleCursor = 0

    init {
        resetEntitiesFrom(playerZ)
        updateEntities(0f)
    }

    fun startGame() {
        score = 0
        lives = GameConstants.INITIAL_LIVES
        fuel = GameConstants.FUEL_MAX
        bridgeNumber = 1
        checkpointZ = -6f
        nextExtraLifeScore = GameConstants.EXTRA_LIFE_INTERVAL
        patchUnlocked = false
        patchBannerTimer = 0f
        isRefueling = false
        hitstopTimer = 0f
        shakeTrauma = 0f
        explodeTimer = 0f
        fireQueued = false
        clearMissiles()
        clearParticles()

        playerX = 0f
        playerZ = checkpointZ
        playerVx = 0f
        forwardSpeed = GameConstants.SPEED_CRUISE
        bankAngle = 0f
        speedRatio = 0.5f
        playerAlive = true
        invulnerableTimer = 0f

        resetEntitiesFrom(checkpointZ)
        updateEntities(0f)
        gameState = GameState.PLAYING
    }

    fun togglePause() {
        gameState = when (gameState) {
            GameState.PLAYING -> GameState.PAUSED
            GameState.PAUSED -> GameState.PLAYING
            else -> gameState
        }
    }

    fun pauseIfPlaying() {
        if (gameState == GameState.PLAYING) {
            gameState = GameState.PAUSED
        }
    }

    fun returnToTitle() {
        gameState = GameState.START
    }

    fun toggleMissileMode() {
        missileMode = if (missileMode == MissileMode.A) MissileMode.B else MissileMode.A
        sound.playModeSwitch(missileMode)
        vibrate(15L)
    }

    fun toggleMute() {
        sound.muted = !sound.muted
    }

    fun queueFire() {
        fireQueued = true
    }

    fun step(rawDt: Float) {
        val dt = rawDt.coerceIn(0.001f, GameConstants.MAX_DELTA_TIME)
        animTime += dt
        if (shakeTrauma > 0f) shakeTrauma = max(0f, shakeTrauma - dt * 1.85f)
        if (patchBannerTimer > 0f) patchBannerTimer = max(0f, patchBannerTimer - dt)

        when (gameState) {
            GameState.START -> {
                val safeX = river.getSafeCenterAtZ(playerZ - 12f)
                val steer = ((safeX - playerX) * 0.25f).coerceIn(-0.5f, 0.5f)
                stepPlayerKinematics(steer, -0.15f, dt)
                if (playerZ < -240f) {
                    playerX = 0f
                    playerZ = -6f
                    resetEntitiesFrom(-6f)
                }
                waterScroll += dt * 0.55f
                updateEntities(dt)
                updateParticles(dt)
            }
            GameState.PAUSED, GameState.GAME_OVER -> {
                updateParticles(dt * 0.35f)
            }
            GameState.EXPLODING -> {
                updateParticles(dt)
                explodeTimer -= dt
                if (explodeTimer <= 0f) {
                    handlePostExplosion()
                }
            }
            GameState.PLAYING -> {
                if (hitstopTimer > 0f) {
                    hitstopTimer = max(0f, hitstopTimer - dt)
                    updateParticles(dt)
                    return
                }
                stepPlaying(dt)
            }
        }
    }

    private fun stepPlaying(dt: Float) {
        if (invulnerableTimer > 0f) invulnerableTimer = max(0f, invulnerableTimer - dt)

        val moveX = if (touchInput.steerActive) touchInput.moveX else 0f
        val throttleY = if (touchInput.steerActive) touchInput.throttleY else 0f
        stepPlayerKinematics(moveX, throttleY, dt)
        waterScroll += dt * (0.45f + speedRatio * 0.55f)

        // Firing
        if (missileCooldown > 0f) missileCooldown = max(0f, missileCooldown - dt)
        val wantFire = touchInput.fireHeld || fireQueued
        fireQueued = false
        if (wantFire && missileCooldown <= 0f) {
            fireMissile()
        }

        // Update missiles & check missile collisions
        updateMissiles(dt)
        updateEntities(dt)
        checkMissileHits()

        // Player wall, enemy & fuel depot checks
        val pHalfW = (GameConstants.PLAYER_VISUAL_WIDTH * GameConstants.PLAYER_HITBOX_SCALE) * 0.5f
        val pHalfL = (GameConstants.PLAYER_VISUAL_LENGTH * GameConstants.PLAYER_HITBOX_SCALE) * 0.5f

        val hitWall = river.isPointInWall(playerX, playerZ, pHalfW)
        var hitEnemy: GameEntity? = null
        isRefueling = false

        for (i in entities.indices) {
            val e = entities[i]
            if (!e.alive || abs(e.z - playerZ) > 10f) continue
            val overlapX = abs(playerX - e.x) < (pHalfW + e.halfWidth)
            val overlapZ = abs(playerZ - e.z) < (pHalfL + e.halfLength)
            if (e.type == EnemyType.FUEL) {
                val refuelX = abs(playerX - e.x) < (GameConstants.PLAYER_VISUAL_WIDTH * 0.52f + e.halfWidth)
                val refuelZ = abs(playerZ - e.z) < (GameConstants.PLAYER_VISUAL_LENGTH * 0.55f + e.halfLength)
                if (refuelX && refuelZ) {
                    isRefueling = true
                }
            } else if (overlapX && overlapZ) {
                hitEnemy = e
                break
            }
        }

        if (isRefueling) {
            fuel = min(GameConstants.FUEL_MAX, fuel + GameConstants.FUEL_REFILL_RATE * dt)
            sound.playRefuelTick(fuel)
        } else {
            val burnRate = if (speedRatio >= 0.5f) {
                val t = (speedRatio - 0.5f) * 2f
                GameConstants.FUEL_BURN_CRUISE + t * (GameConstants.FUEL_BURN_FAST - GameConstants.FUEL_BURN_CRUISE)
            } else {
                val t = speedRatio * 2f
                GameConstants.FUEL_BURN_SLOW + t * (GameConstants.FUEL_BURN_CRUISE - GameConstants.FUEL_BURN_SLOW)
            }
            fuel = max(0f, fuel - burnRate * dt)
        }

        if (fuel <= GameConstants.FUEL_LOW_THRESHOLD && !isRefueling && fuel > 0f) {
            sound.playLowFuelAlarm()
        }

        if (hitWall || (hitEnemy != null && invulnerableTimer <= 0f) || fuel <= 0f) {
            if (hitEnemy != null && hitEnemy.type != EnemyType.BRIDGE) {
                hitEnemy.alive = false
            }
            triggerPlayerDeath()
            return
        }

        updateParticles(dt)
    }

    private fun stepPlayerKinematics(rawMoveX: Float, rawThrottleY: Float, dt: Float) {
        val moveX = rawMoveX.coerceIn(-1f, 1f)
        val throttleY = rawThrottleY.coerceIn(-1f, 1f)

        if (abs(moveX) > 0.02f) {
            playerVx += moveX * GameConstants.LATERAL_ACCEL * dt
            val maxSpd = GameConstants.LATERAL_MAX_SPEED * abs(moveX)
            if (abs(playerVx) > maxSpd && sign(playerVx) == sign(moveX)) {
                val decay = 1f - exp(-10f * dt)
                playerVx += (sign(moveX) * maxSpd - playerVx) * decay
            }
        } else {
            playerVx *= exp(-GameConstants.LATERAL_DAMPING * dt)
            if (abs(playerVx) < 0.05f) playerVx = 0f
        }
        playerVx = playerVx.coerceIn(-GameConstants.LATERAL_MAX_SPEED, GameConstants.LATERAL_MAX_SPEED)

        val targetSpeed = if (throttleY >= 0f) {
            GameConstants.SPEED_CRUISE + throttleY * (GameConstants.SPEED_FAST - GameConstants.SPEED_CRUISE)
        } else {
            GameConstants.SPEED_CRUISE + throttleY * (GameConstants.SPEED_CRUISE - GameConstants.SPEED_SLOW)
        }
        forwardSpeed += (targetSpeed - forwardSpeed) * (1f - exp(-GameConstants.SPEED_DAMPING * dt))

        playerX += playerVx * dt
        playerZ -= forwardSpeed * dt

        val targetBank = (-playerVx * 0.032f).coerceIn(-0.56f, 0.56f)
        bankAngle += (targetBank - bankAngle) * (1f - exp(-13f * dt))
        speedRatio = ((forwardSpeed - GameConstants.SPEED_SLOW) /
            (GameConstants.SPEED_FAST - GameConstants.SPEED_SLOW)).coerceIn(0f, 1f)
    }

    private fun fireMissile() {
        for (m in missiles) {
            if (!m.active) {
                m.active = true
                m.x = playerX
                m.z = playerZ - 1.9f
                m.startZ = m.z
                m.mode = missileMode
                missileCooldown = GameConstants.MISSILE_COOLDOWN
                sound.playMissileFire(missileMode)
                vibrate(12L)
                return
            }
        }
    }

    private fun updateMissiles(dt: Float) {
        for (m in missiles) {
            if (!m.active) continue
            m.z -= GameConstants.MISSILE_SPEED * dt
            if (m.mode == MissileMode.B) {
                m.x += playerVx * GameConstants.MISSILE_GUIDED_FACTOR * dt
            }
            if (m.startZ - m.z >= GameConstants.MISSILE_MAX_RANGE) {
                m.active = false
            }
        }
    }

    private fun checkMissileHits() {
        for (m in missiles) {
            if (!m.active) continue
            var hit = false
            for (i in entities.indices) {
                val e = entities[i]
                if (!e.alive || abs(e.z - m.z) > 8f) continue
                if (abs(m.x - e.x) < (0.36f + e.halfWidth + 0.25f) &&
                    abs(m.z - e.z) < (0.85f + e.halfLength + 0.3f)
                ) {
                    e.alive = false
                    m.active = false
                    hit = true
                    onEntityDestroyed(e)
                    break
                }
            }
            if (!hit && river.isPointInWall(m.x, m.z, 0.36f)) {
                m.active = false
                burstParticles(m.x, m.z, 6, 8f, longArrayOf(0xFFFFE44DL, 0xFF9CA3AFL))
            }
        }
    }

    private fun onEntityDestroyed(e: GameEntity) {
        addScore(e.type.points)
        if (e.type == EnemyType.BRIDGE) {
            burstParticles(e.x, e.z, 34, 17f, longArrayOf(0xFFFFE44DL, 0xFFFF6A1AL, 0xFFD93829L, 0xFF525866L))
            sound.playExplosion(heavy = true)
            vibrate(90L)
            shakeTrauma = min(1f, shakeTrauma + 0.88f)
            hitstopTimer = 0.065f
            bridgeNumber += 1
            checkpointZ = e.z - 16f
        } else {
            burstParticles(e.x, e.z, 18, 12f, longArrayOf(0xFFFFE44DL, 0xFFFF7B1CL, 0xFFE63222L))
            sound.playExplosion(heavy = e.type == EnemyType.FUEL)
            vibrate(25L)
            shakeTrauma = min(1f, shakeTrauma + 0.3f)
            hitstopTimer = 0.028f
        }
    }

    private fun addScore(points: Int) {
        score += points
        if (score > highScore) {
            highScore = score
            prefs.edit().putInt("high_score", highScore).apply()
        }
        while (score >= nextExtraLifeScore) {
            nextExtraLifeScore += GameConstants.EXTRA_LIFE_INTERVAL
            if (lives < GameConstants.MAX_LIVES) lives += 1
        }
        if (!patchUnlocked && score >= GameConstants.PATCH_SCORE_THRESHOLD) {
            patchUnlocked = true
            patchBannerTimer = 6.5f
            sound.playPatchFanfare()
            vibrate(65L)
        }
    }

    private fun triggerPlayerDeath() {
        playerAlive = false
        clearMissiles()
        burstParticles(playerX, playerZ, 30, 15f, longArrayOf(0xFFFFE44DL, 0xFFFF5C1AL, 0xFFD92B2BL, 0xFFF4F5F0L))
        sound.playExplosion(heavy = true)
        vibrate(120L)
        shakeTrauma = 0.95f
        lives = max(0, lives - 1)
        isRefueling = false
        explodeTimer = 1.15f
        gameState = GameState.EXPLODING
    }

    private fun handlePostExplosion() {
        if (lives <= 0) {
            gameState = GameState.GAME_OVER
            return
        }
        playerX = river.getSafeCenterAtZ(checkpointZ)
        playerZ = checkpointZ
        playerVx = 0f
        forwardSpeed = GameConstants.SPEED_CRUISE
        bankAngle = 0f
        fuel = GameConstants.FUEL_MAX
        playerAlive = true
        invulnerableTimer = 1.6f
        clearMissiles()
        resetEntitiesFrom(checkpointZ)
        updateEntities(0f)
        gameState = GameState.PLAYING
    }

    private fun resetEntitiesFrom(startZ: Float) {
        entities.clear()
        val startSlice = max(0, floor(-startZ / GameConstants.SLICE_LENGTH).toInt())
        maxSpawnedSlice = startSlice + 11
        slicesSinceLastFuel = 0
    }

    private fun updateEntities(dt: Float) {
        val playerSlice = max(0, floor(-playerZ / GameConstants.SLICE_LENGTH).toInt())
        val horizon = playerSlice + 48
        while (maxSpawnedSlice < horizon) {
            maxSpawnedSlice++
            spawnForSlice(maxSpawnedSlice)
        }

        val cullZ = playerZ + 24f
        var i = entities.size - 1
        while (i >= 0) {
            val e = entities[i]
            if (e.z > cullZ) {
                entities.removeAt(i)
                i--
                continue
            }
            if (e.alive) {
                e.animPhase += dt * 3.5f
                when (e.type) {
                    EnemyType.TANKER, EnemyType.HELICOPTER -> {
                        val nx = e.x + e.vx * dt
                        if (river.isPointInWall(nx, e.z, e.halfWidth + 0.85f)) {
                            e.direction = -e.direction
                            e.vx = abs(e.vx) * e.direction
                        } else {
                            e.x = nx
                        }
                    }
                    EnemyType.JET -> {
                        val distAhead = playerZ - e.z
                        if (!e.triggered && distAhead < 72f && distAhead > -5f) {
                            e.triggered = true
                        }
                        if (e.triggered) {
                            e.x += e.vx * dt
                            if (abs(e.x) > 46f) e.alive = false
                        }
                    }
                    else -> Unit
                }
            }
            i--
        }
    }

    private fun spawnForSlice(sliceIndex: Int) {
        val slice = river.getSlice(sliceIndex)
        val zMid = (slice.zStart + slice.zEnd) * 0.5f

        if (slice.isBridgeSlice) {
            val spanW = slice.rightBank - slice.leftBank
            val centerX = (slice.leftBank + slice.rightBank) * 0.5f
            entities.add(
                GameEntity(
                    id = nextEntityId++,
                    type = EnemyType.BRIDGE,
                    x = centerX,
                    z = zMid,
                    halfWidth = spanW * 0.5f + 0.4f,
                    halfLength = EnemyType.BRIDGE.halfLength,
                    vx = 0f,
                    direction = 1,
                    section = slice.section
                )
            )
            slicesSinceLastFuel = 0
            return
        }

        val localIdx = sliceIndex % GameConstants.SLICES_PER_SECTION
        if (slice.isBridgeZone || localIdx < 5 || localIdx > GameConstants.BRIDGE_SLICE_OFFSET - 6) {
            return
        }

        slicesSinceLastFuel++
        val r1 = hashFloat(sliceIndex * 13 + 7)
        val r2 = hashFloat(sliceIndex * 29 + 19)
        val r3 = hashFloat(sliceIndex * 47 + 31)

        var chanMin = slice.leftBank
        var chanMax = slice.rightBank
        if (slice.hasIsland) {
            if (r2 > 0.5f) {
                chanMin = slice.islandRight
                chanMax = slice.rightBank
            } else {
                chanMin = slice.leftBank
                chanMax = slice.islandLeft
            }
        }
        val chanW = chanMax - chanMin
        if (chanW < 5.0f) return

        val fuelCadence = min(22, 14 + (slice.section * 0.8f).toInt())
        if (slicesSinceLastFuel >= fuelCadence || (slicesSinceLastFuel >= 10 && r1 < 0.09f)) {
            val fx = chanMin + 2.0f + r3 * max(0.5f, chanW - 4.0f)
            entities.add(
                GameEntity(
                    id = nextEntityId++,
                    type = EnemyType.FUEL,
                    x = fx,
                    z = zMid,
                    halfWidth = EnemyType.FUEL.halfWidth,
                    halfLength = EnemyType.FUEL.halfLength,
                    vx = 0f,
                    direction = 1,
                    section = slice.section
                )
            )
            slicesSinceLastFuel = 0
            return
        }

        val spawnChance = min(0.36f, 0.14f + (slice.section - 1) * 0.032f)
        if (sliceIndex % 2 != 0 || r1 > spawnChance) return

        val jetChance = if (slice.section == 1) 0.06f else min(0.24f, 0.12f + slice.section * 0.025f)
        val heliChance = min(0.56f, 0.36f + slice.section * 0.04f)
        val dir = if (r3 > 0.5f) 1 else -1

        when {
            r2 < jetChance -> {
                val startX = if (dir == 1) -34f else 34f
                val spd = (18.5f + min(8f, slice.section * 1.15f)) * dir
                entities.add(
                    GameEntity(
                        id = nextEntityId++,
                        type = EnemyType.JET,
                        x = startX,
                        z = zMid,
                        halfWidth = EnemyType.JET.halfWidth,
                        halfLength = EnemyType.JET.halfLength,
                        vx = spd,
                        direction = dir,
                        section = slice.section
                    )
                )
            }
            r2 < jetChance + heliChance -> {
                val x = chanMin + 2.5f + r3 * max(0.4f, chanW - 5.0f)
                val spd = (6.8f + min(5.2f, slice.section * 0.7f)) * dir
                entities.add(
                    GameEntity(
                        id = nextEntityId++,
                        type = EnemyType.HELICOPTER,
                        x = x,
                        z = zMid,
                        halfWidth = EnemyType.HELICOPTER.halfWidth,
                        halfLength = EnemyType.HELICOPTER.halfLength,
                        vx = spd,
                        direction = dir,
                        section = slice.section
                    )
                )
            }
            else -> {
                val x = chanMin + 2.5f + r3 * max(0.4f, chanW - 5.0f)
                val spd = (3.8f + min(3.5f, slice.section * 0.5f)) * dir
                entities.add(
                    GameEntity(
                        id = nextEntityId++,
                        type = EnemyType.TANKER,
                        x = x,
                        z = zMid,
                        halfWidth = EnemyType.TANKER.halfWidth,
                        halfLength = EnemyType.TANKER.halfLength,
                        vx = spd,
                        direction = dir,
                        section = slice.section
                    )
                )
            }
        }
    }

    private fun burstParticles(x: Float, z: Float, count: Int, speed: Float, palette: LongArray) {
        for (i in 0 until count) {
            val p = particles[particleCursor]
            particleCursor = (particleCursor + 1) % particles.size
            val angle = Random.nextFloat() * (Math.PI * 2.0).toFloat()
            val spd = speed * (0.45f + Random.nextFloat() * 0.85f)
            p.active = true
            p.x = x + (Random.nextFloat() - 0.5f) * 0.8f
            p.y = 1.2f
            p.z = z + (Random.nextFloat() - 0.5f) * 0.8f
            p.vx = cos(angle) * spd
            p.vy = (0.35f + Random.nextFloat() * 0.8f) * spd
            p.vz = sin(angle) * spd
            p.size = 0.45f + Random.nextFloat() * 0.9f
            p.colorArgb = palette[i % palette.size]
            p.age = 0f
            p.maxAge = 0.35f + Random.nextFloat() * 0.45f
        }
    }

    private fun updateParticles(dt: Float) {
        for (p in particles) {
            if (!p.active) continue
            p.age += dt
            if (p.age >= p.maxAge) {
                p.active = false
                continue
            }
            p.vy -= 18f * dt
            p.x += p.vx * dt
            p.y = max(0f, p.y + p.vy * dt)
            p.z += p.vz * dt
        }
    }

    private fun clearMissiles() {
        missileCooldown = 0f
        for (m in missiles) m.active = false
    }

    private fun clearParticles() {
        for (p in particles) p.active = false
    }

    private fun vibrate(ms: Long) {
        if (!sound.muted) onHaptic(ms)
    }

    private fun hashFloat(seed: Int): Float {
        var x = seed * 374761393
        x = (x xor (x ushr 13)) * 1274126177
        return ((x xor (x ushr 16)).toUInt().toFloat()) / 4294967296f
    }

    fun getHudState(): HudState = HudState(
        gameState = gameState,
        score = score,
        highScore = highScore,
        lives = lives,
        fuel = fuel.toInt().coerceIn(0, 100),
        isLowFuel = fuel <= GameConstants.FUEL_LOW_THRESHOLD,
        isRefueling = isRefueling,
        bridgeNumber = bridgeNumber,
        missileMode = missileMode,
        muted = sound.muted,
        patchUnlocked = patchUnlocked,
        showPatchBanner = patchBannerTimer > 0f
    )

    fun dispose() {
        sound.release()
    }
}
