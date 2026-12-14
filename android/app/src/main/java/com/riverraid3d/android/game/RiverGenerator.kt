package com.riverraid3d.android.game

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.random.Random

/**
 * Deterministic procedural canyon river generator with strict passability guarantees:
 * - Total navigable river width >= 3.5 * playerWidth
 * - Independent left & right channels around islands >= 2.8 * playerWidth
 * - Adjacent slice drift clamped by maxDeltaX to prevent impassable ledges
 */
class RiverGenerator(seed: Int = 26001982) {
    private val rng = Random(seed)
    private val slices = HashMap<Int, RiverSlice>()

    private var maxGeneratedIndex = -1
    private var curCenter = 0f
    private var targetCenter = 0f
    private var curHalfWidth = 11.5f
    private var targetHalfWidth = 11.5f
    private var retargetCountdown = 12

    private var islandActive = false
    private var islandRemaining = 0
    private var islandCooldown = 22
    private var curIslandHalf = 0f
    private var targetIslandHalf = 0f

    fun getSlice(index: Int): RiverSlice {
        val clamped = max(0, index)
        while (maxGeneratedIndex < clamped) {
            generateNextSlice()
        }
        return slices[clamped]!!
    }

    private fun generateNextSlice(): RiverSlice {
        val index = ++maxGeneratedIndex
        val sliceLen = GameConstants.SLICE_LENGTH
        val perSec = GameConstants.SLICES_PER_SECTION
        val bridgeOffset = GameConstants.BRIDGE_SLICE_OFFSET
        val section = (index / perSec) + 1
        val localIdx = index % perSec

        val minHalf = GameConstants.MIN_TOTAL_RIVER_WIDTH / 2f
        val minChan = GameConstants.MIN_ISLAND_CHANNEL_WIDTH
        val maxDelta = GameConstants.MAX_DELTA_X_PER_SLICE

        val sectionNarrow = min(3.2f, (section - 1) * 0.55f)
        val maxAllowedHalf = max(10.5f, 16.5f - sectionNarrow)

        val isSafeStart = index < 14
        val isPostBridgeSafe = localIdx < 8
        val isBridgeApproach = localIdx >= bridgeOffset - 10
        val isBridgeThroat = localIdx in (bridgeOffset - 3)..(bridgeOffset + 3)
        val isBridgeSlice = localIdx == bridgeOffset

        when {
            isSafeStart -> {
                targetCenter = 0f
                targetHalfWidth = 11.8f
                islandActive = false
                curIslandHalf = 0f
                targetIslandHalf = 0f
            }
            isBridgeApproach -> {
                targetCenter = 0f
                targetHalfWidth = max(minHalf + 0.65f, 5.5f)
                islandActive = false
                islandRemaining = 0
                targetIslandHalf = 0f
            }
            isPostBridgeSafe -> {
                targetCenter = 0f
                targetHalfWidth = max(minHalf + 4.5f, 11.2f - sectionNarrow * 0.4f)
                islandActive = false
                targetIslandHalf = 0f
                islandCooldown = max(islandCooldown, 14)
            }
            else -> {
                retargetCountdown--
                if (retargetCountdown <= 0) {
                    retargetCountdown = 8 + rng.nextInt(12)
                    targetCenter = (rng.nextFloat() * 2f - 1f) * 11.0f
                    val baseMin = if (islandActive) {
                        minChan + 2.4f
                    } else {
                        max(minHalf + 0.8f, 7.6f - sectionNarrow * 0.4f)
                    }
                    targetHalfWidth = baseMin + rng.nextFloat() * max(2.0f, maxAllowedHalf - baseMin)
                }

                if (!islandActive) {
                    islandCooldown--
                    val roomBeforeBridge = bridgeOffset - 18 - localIdx
                    if (islandCooldown <= 0 && roomBeforeBridge >= 16) {
                        islandActive = true
                        islandRemaining = min(roomBeforeBridge - 4, 12 + rng.nextInt(12))
                        targetIslandHalf = 1.9f + rng.nextFloat() * 2.1f
                        targetHalfWidth = max(targetHalfWidth, minChan + targetIslandHalf + 1.0f)
                        targetCenter = targetCenter.coerceIn(-5f, 5f)
                    }
                } else {
                    islandRemaining--
                    if (islandRemaining <= 0) {
                        islandActive = false
                        targetIslandHalf = 0f
                        islandCooldown = 16 + rng.nextInt(16)
                    } else {
                        targetHalfWidth = max(targetHalfWidth, minChan + targetIslandHalf + 0.8f)
                    }
                }
            }
        }

        val prev = if (index > 0) slices[index - 1] else null
        val prevLeft = prev?.leftBank ?: -11.8f
        val prevRight = prev?.rightBank ?: 11.8f

        val desiredLeft = targetCenter - targetHalfWidth
        val desiredRight = targetCenter + targetHalfWidth

        var leftBank = (prevLeft + (desiredLeft - prevLeft).coerceIn(-maxDelta, maxDelta))
            .coerceAtLeast(-27.5f)
        var rightBank = (prevRight + (desiredRight - prevRight).coerceIn(-maxDelta, maxDelta))
            .coerceAtMost(27.5f)

        // Guarantee #1: Total river width >= 3.5 * playerWidth
        if (rightBank - leftBank < GameConstants.MIN_TOTAL_RIVER_WIDTH) {
            val mid = (leftBank + rightBank) * 0.5f
            leftBank = mid - minHalf
            rightBank = mid + minHalf
        }

        curCenter = (leftBank + rightBank) * 0.5f
        curHalfWidth = (rightBank - leftBank) * 0.5f

        // Guarantee #2: Independent left & right island channels >= 2.8 * playerWidth
        var hasIsland = false
        var islandLeft = curCenter
        var islandRight = curCenter

        val maxPermissibleIslandHalf = curHalfWidth - minChan
        if ((islandActive || curIslandHalf > 0.1f) &&
            maxPermissibleIslandHalf >= 0.8f &&
            !isBridgeApproach &&
            !isSafeStart
        ) {
            val desiredHalf = if (islandActive) min(targetIslandHalf, maxPermissibleIslandHalf) else 0f
            val step = (desiredHalf - curIslandHalf).coerceIn(-maxDelta * 0.75f, maxDelta * 0.75f)
            curIslandHalf = (curIslandHalf + step).coerceIn(0f, maxPermissibleIslandHalf)

            if (curIslandHalf >= 0.65f) {
                hasIsland = true
                islandLeft = curCenter - curIslandHalf
                islandRight = curCenter + curIslandHalf
                if (islandLeft - leftBank < minChan || rightBank - islandRight < minChan) {
                    hasIsland = false
                    curIslandHalf = 0f
                    islandLeft = curCenter
                    islandRight = curCenter
                }
            }
        } else {
            curIslandHalf = max(0f, curIslandHalf - maxDelta * 0.85f)
        }

        val slice = RiverSlice(
            index = index,
            zStart = -index * sliceLen,
            zEnd = -(index + 1) * sliceLen,
            leftBank = leftBank,
            rightBank = rightBank,
            hasIsland = hasIsland,
            islandLeft = islandLeft,
            islandRight = islandRight,
            isBridgeZone = isBridgeThroat,
            isBridgeSlice = isBridgeSlice,
            section = section
        )
        slices[index] = slice
        return slice
    }

    fun getBoundsAtZ(z: Float): RiverBounds {
        val rawIdx = max(0f, -z / GameConstants.SLICE_LENGTH)
        val idx0 = floor(rawIdx).toInt()
        val t = rawIdx - idx0

        val s0 = getSlice(idx0)
        val s1 = getSlice(idx0 + 1)

        val leftBank = s0.leftBank + (s1.leftBank - s0.leftBank) * t
        val rightBank = s0.rightBank + (s1.rightBank - s0.rightBank) * t

        var hasIsland = false
        var islandLeft = (leftBank + rightBank) * 0.5f
        var islandRight = islandLeft

        if (s0.hasIsland && s1.hasIsland) {
            hasIsland = true
            islandLeft = s0.islandLeft + (s1.islandLeft - s0.islandLeft) * t
            islandRight = s0.islandRight + (s1.islandRight - s0.islandRight) * t
        } else if (s0.hasIsland && t < 0.5f) {
            hasIsland = true
            islandLeft = s0.islandLeft
            islandRight = s0.islandRight
        } else if (s1.hasIsland && t >= 0.5f) {
            hasIsland = true
            islandLeft = s1.islandLeft
            islandRight = s1.islandRight
        }

        return RiverBounds(
            leftBank = leftBank,
            rightBank = rightBank,
            hasIsland = hasIsland,
            islandLeft = islandLeft,
            islandRight = islandRight,
            isBridgeZone = s0.isBridgeZone,
            section = s0.section
        )
    }

    fun isPointInWall(x: Float, z: Float, halfWidth: Float): Boolean {
        val b = getBoundsAtZ(z)
        if (x - halfWidth <= b.leftBank || x + halfWidth >= b.rightBank) return true
        if (b.hasIsland && x + halfWidth >= b.islandLeft && x - halfWidth <= b.islandRight) {
            return true
        }
        return false
    }

    fun getSafeCenterAtZ(z: Float): Float {
        val b = getBoundsAtZ(z)
        if (!b.hasIsland) return (b.leftBank + b.rightBank) * 0.5f
        val leftW = b.islandLeft - b.leftBank
        val rightW = b.rightBank - b.islandRight
        return if (leftW >= rightW) {
            (b.leftBank + b.islandLeft) * 0.5f
        } else {
            (b.islandRight + b.rightBank) * 0.5f
        }
    }
}
