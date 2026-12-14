package com.riverraid3d.android.game

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

/**
 * Pure procedural Android AudioTrack PCM synthesizer (zero external audio files).
 * Generates Atari-inspired missile fire, filtered noise explosions, climbing refuel chime,
 * low-fuel alarm, mode switch chirp, and the 15,000-point Patch fanfare.
 */
class RetroSoundEngine {
    private val sampleRate = 22050
    private val executor = Executors.newFixedThreadPool(3)
    @Volatile
    var muted: Boolean = false

    private var lastRefuelMs = 0L
    private var lastAlarmMs = 0L

    fun playMissileFire(mode: MissileMode) {
        if (muted) return
        val startFreq = if (mode == MissileMode.A) 920.0 else 1080.0
        val endFreq = if (mode == MissileMode.A) 220.0 else 310.0
        playToneSweep(startFreq, endFreq, 110, 0.24, square = true)
    }

    fun playExplosion(heavy: Boolean) {
        if (muted) return
        val durationMs = if (heavy) 680 else 280
        executor.execute {
            val count = (sampleRate * durationMs) / 1000
            val pcm = ShortArray(count)
            var lp = 0.0
            val alpha = if (heavy) 0.14 else 0.26
            for (i in 0 until count) {
                val t = i.toDouble() / count
                val env = exp(-t * (if (heavy) 3.2 else 5.0))
                val white = Random.nextDouble(-1.0, 1.0)
                lp += alpha * (white - lp)
                val sub = sin(2.0 * PI * (120.0 * (1.0 - t * 0.7)) * i / sampleRate)
                val mix = (lp * 0.75 + sub * 0.35) * env * (if (heavy) 0.65 else 0.45)
                pcm[i] = (mix.coerceIn(-1.0, 1.0) * Short.MAX_VALUE).toInt().toShort()
            }
            writePcm(pcm)
        }
    }

    fun playRefuelTick(fuelPercent: Float) {
        if (muted) return
        val now = System.currentTimeMillis()
        if (now - lastRefuelMs < 95L) return
        lastRefuelMs = now
        val freq = 340.0 + (fuelPercent.coerceIn(0f, 100f) / 100.0) * 660.0
        playToneSweep(freq, freq * 1.12, 75, 0.16, square = true)
    }

    fun playLowFuelAlarm() {
        if (muted) return
        val now = System.currentTimeMillis()
        if (now - lastAlarmMs < 540L) return
        lastAlarmMs = now
        playToneSweep(760.0, 540.0, 160, 0.22, square = true)
    }

    fun playModeSwitch(mode: MissileMode) {
        if (muted) return
        if (mode == MissileMode.A) {
            playToneSweep(520.0, 420.0, 100, 0.2, square = false)
        } else {
            playToneSweep(660.0, 880.0, 100, 0.2, square = false)
        }
    }

    fun playPatchFanfare() {
        if (muted) return
        val notes = doubleArrayOf(523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5)
        executor.execute {
            val noteSamples = (sampleRate * 110) / 1000
            val pcm = ShortArray(noteSamples * notes.size)
            var cursor = 0
            for (freq in notes) {
                for (i in 0 until noteSamples) {
                    val env = 1.0 - (i.toDouble() / noteSamples) * 0.45
                    val s = if (sin(2.0 * PI * freq * i / sampleRate) >= 0) 1.0 else -1.0
                    pcm[cursor++] = (s * env * 0.22 * Short.MAX_VALUE).toInt().toShort()
                }
            }
            writePcm(pcm)
        }
    }

    private fun playToneSweep(
        startFreq: Double,
        endFreq: Double,
        durationMs: Int,
        volume: Double,
        square: Boolean
    ) {
        executor.execute {
            val count = (sampleRate * durationMs) / 1000
            val pcm = ShortArray(count)
            var phase = 0.0
            for (i in 0 until count) {
                val t = i.toDouble() / count
                val freq = startFreq + (endFreq - startFreq) * t
                phase += 2.0 * PI * freq / sampleRate
                val raw = if (square) (if (sin(phase) >= 0) 1.0 else -1.0) else sin(phase)
                val env = (1.0 - t) * volume
                pcm[i] = ((raw * env).coerceIn(-1.0, 1.0) * Short.MAX_VALUE).toInt().toShort()
            }
            writePcm(pcm)
        }
    }

    private fun writePcm(pcm: ShortArray) {
        try {
            val minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            )
            val bufferBytes = maxOf(minBuf, pcm.size * 2)
            val track = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setBufferSizeInBytes(bufferBytes)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()

            track.write(pcm, 0, pcm.size)
            track.play()
            Thread.sleep((pcm.size * 1000L / sampleRate) + 30L)
            track.stop()
            track.release()
        } catch (_: Throwable) {
            // Safely ignore audio focus / shutdown interruptions
        }
    }

    fun release() {
        executor.shutdownNow()
    }
}
