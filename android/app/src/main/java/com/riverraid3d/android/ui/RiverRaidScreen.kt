package com.riverraid3d.android.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt
import com.riverraid3d.android.game.EnemyType
import com.riverraid3d.android.game.GameConstants
import com.riverraid3d.android.game.GameEntity
import com.riverraid3d.android.game.GameState
import com.riverraid3d.android.game.HudState
import com.riverraid3d.android.game.MissileMode
import com.riverraid3d.android.game.RiverRaidEngine
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

private val SkyBlue = Color(0xFF7AC5F0)
private val RiverBlue = Color(0xFF2249C8)
private val GrassGreen = Color(0xFF45A33B)
private val CliffBrown = Color(0xFF7B5E36)
private val AtariYellow = Color(0xFFFACC15)
private val AtariRed = Color(0xFFDC2626)
private val AtariDark = Color(0xFF151B2B)
private val HudConsole = Color(0xFF1A1C21)

@Composable
fun RiverRaidScreen(engine: RiverRaidEngine) {
    var frameTick by remember { mutableLongStateOf(0L) }
    var hud by remember { mutableStateOf(engine.getHudState()) }
    var knobOffset by remember { mutableStateOf(Offset.Zero) }
    var padActive by remember { mutableStateOf(false) }

    // 60 FPS Choreographer-synced game loop
    LaunchedEffect(engine) {
        var lastNanos = 0L
        var lastHudSync = 0L
        while (true) {
            withFrameNanos { now ->
                if (lastNanos != 0L) {
                    val dt = (now - lastNanos) / 1_000_000_000f
                    engine.step(dt)
                }
                lastNanos = now
                frameTick = now
                if (now - lastHudSync > 50_000_000L || engine.gameState != hud.gameState) {
                    lastHudSync = now
                    hud = engine.getHudState()
                }
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(SkyBlue)
    ) {
        // 1. Perspective 3D Canyon & Arcade Playfield Canvas
        Canvas(modifier = Modifier.fillMaxSize()) {
            // Observe frameTick to redraw at 60Hz
            val _tick = frameTick
            drawRiverRaidScene(engine)
        }

        // 2. Multi-Touch Controls Layer (Isolated PointerIds for simultaneous Steer + Fire)
        if (hud.gameState == GameState.PLAYING) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(bottom = 66.dp)
                    .pointerInput(engine) {
                        var steerId: PointerId? = null
                        var steerOrigin = Offset.Zero
                        var fireId: PointerId? = null
                        val maxRadius = 115f

                        awaitPointerEventScope {
                            while (true) {
                                val event = awaitPointerEvent()
                                val w = size.width.toFloat()
                                val h = size.height.toFloat()

                                for (change in event.changes) {
                                    val pos = change.position
                                    val id = change.id

                                    if (change.pressed && !change.previousPressed) {
                                        if (pos.x < w * 0.55f && steerId == null) {
                                            steerId = id
                                            steerOrigin = pos
                                            padActive = true
                                            knobOffset = Offset.Zero
                                            engine.touchInput.steerActive = true
                                            change.consume()
                                        } else if (pos.x >= w * 0.55f && pos.y > h * 0.45f && fireId == null) {
                                            fireId = id
                                            engine.touchInput.fireHeld = true
                                            engine.queueFire()
                                            change.consume()
                                        }
                                    } else if (change.pressed) {
                                        if (id == steerId) {
                                            val dx = pos.x - steerOrigin.x
                                            val dy = pos.y - steerOrigin.y
                                            val dist = hypot(dx, dy)
                                            val clamped = min(dist, maxRadius)
                                            val angle = atan2(dy, dx)
                                            val cx = if (dist > 0.01f) cos(angle) * clamped else 0f
                                            val cy = if (dist > 0.01f) sin(angle) * clamped else 0f
                                            knobOffset = Offset(cx, cy)
                                            engine.touchInput.moveX =
                                                if (kotlin.math.abs(cx) < 10f) 0f else cx / maxRadius
                                            engine.touchInput.throttleY =
                                                if (kotlin.math.abs(cy) < 14f) 0f else -cy / maxRadius
                                            change.consume()
                                        }
                                    } else {
                                        if (id == steerId) {
                                            steerId = null
                                            padActive = false
                                            knobOffset = Offset.Zero
                                            engine.touchInput.steerActive = false
                                            engine.touchInput.moveX = 0f
                                            engine.touchInput.throttleY = 0f
                                            change.consume()
                                        }
                                        if (id == fireId) {
                                            fireId = null
                                            engine.touchInput.fireHeld = false
                                            change.consume()
                                        }
                                    }
                                }
                            }
                        }
                    }
            ) {
                // Visual Left Virtual Control Pad
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(start = 16.dp, bottom = 14.dp)
                        .size(116.dp)
                        .clip(CircleShape)
                        .background(Color(0x73101828))
                        .border(2.dp, if (padActive) AtariYellow else Color(0x66FFFFFF), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        "GAZ",
                        color = AtariYellow,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Black,
                        modifier = Modifier.align(Alignment.TopCenter).padding(top = 6.dp)
                    )
                    Text(
                        "FREN",
                        color = Color(0xFF93C5FD),
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Black,
                        modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 6.dp)
                    )
                    Box(
                        modifier = Modifier
                            .offset { IntOffset((knobOffset.x * 0.45f).roundToInt(), (knobOffset.y * 0.45f).roundToInt()) }
                            .size(42.dp)
                            .clip(CircleShape)
                            .background(Color(0xCCFACC15))
                            .border(2.dp, AtariDark, CircleShape)
                    )
                }

                // Right Controls: MOD A/B Toggle + Large ATEŞ Button
                Column(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(end = 16.dp, bottom = 14.dp),
                    horizontalAlignment = Alignment.End,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(
                                if (hud.missileMode == MissileMode.A) Color(0xD91E3A5F) else Color(0xD97C2D12)
                            )
                            .border(
                                2.dp,
                                if (hud.missileMode == MissileMode.A) Color(0xFF60A5FA) else Color(0xFFFB923C),
                                RoundedCornerShape(6.dp)
                            )
                            .clickable {
                                engine.toggleMissileMode()
                                hud = engine.getHudState()
                            }
                            .padding(horizontal = 12.dp, vertical = 7.dp)
                    ) {
                        Text(
                            text = "MOD ${hud.missileMode.name}",
                            color = Color.White,
                            fontWeight = FontWeight.Black,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace
                        )
                    }

                    Box(
                        modifier = Modifier
                            .size(86.dp)
                            .clip(CircleShape)
                            .background(Color(0xD9DC2626))
                            .border(4.dp, Color(0xFFFDE047), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(
                                "ATEŞ",
                                color = Color.White,
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(
                                "FÜZE",
                                color = Color(0xFFFEF08A),
                                fontWeight = FontWeight.Bold,
                                fontSize = 10.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }
        }

        // 3. Classic Atari 2600 Bottom Status Bar
        if (hud.gameState == GameState.PLAYING ||
            hud.gameState == GameState.PAUSED ||
            hud.gameState == GameState.EXPLODING
        ) {
            AtariBottomHud(
                hud = hud,
                modifier = Modifier.align(Alignment.BottomCenter),
                onToggleMode = {
                    engine.toggleMissileMode()
                    hud = engine.getHudState()
                },
                onToggleMute = {
                    engine.toggleMute()
                    hud = engine.getHudState()
                },
                onTogglePause = {
                    engine.togglePause()
                    hud = engine.getHudState()
                }
            )
        }

        // 4. Non-blocking 15,000pt Activision Patch Banner
        if (hud.showPatchBanner) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 18.dp, start = 16.dp, end = 16.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(Color(0xF0141A2B))
                    .border(2.dp, AtariYellow, RoundedCornerShape(6.dp))
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        "15.000 PUAN BAŞARIMI",
                        color = Color(0xFF38BDF8),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                    Text(
                        "Activision River Raiders Patch Kazanıldı!",
                        color = AtariYellow,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Black,
                        fontFamily = FontFamily.Monospace,
                        textAlign = TextAlign.Center
                    )
                }
            }
        }

        // 5. Start / Pause / Game Over Overlays
        when (hud.gameState) {
            GameState.START -> StartOverlay(
                highScore = hud.highScore,
                onStart = {
                    engine.startGame()
                    hud = engine.getHudState()
                }
            )
            GameState.PAUSED -> PauseOverlay(
                hud = hud,
                onResume = {
                    engine.togglePause()
                    hud = engine.getHudState()
                },
                onRestart = {
                    engine.startGame()
                    hud = engine.getHudState()
                },
                onMenu = {
                    engine.returnToTitle()
                    hud = engine.getHudState()
                }
            )
            GameState.GAME_OVER -> GameOverOverlay(
                hud = hud,
                onRestart = {
                    engine.startGame()
                    hud = engine.getHudState()
                },
                onMenu = {
                    engine.returnToTitle()
                    hud = engine.getHudState()
                }
            )
            else -> Unit
        }
    }
}

@Composable
private fun AtariBottomHud(
    hud: HudState,
    modifier: Modifier,
    onToggleMode: () -> Unit,
    onToggleMute: () -> Unit,
    onTogglePause: () -> Unit
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(HudConsole)
            .border(2.dp, Color(0xFF9CA3AF))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        // Score & Bridge
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column {
                Text("SKOR", color = Color(0xFF9AA3B2), fontSize = 9.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                Text(
                    hud.score.toString().padStart(6, '0'),
                    color = AtariYellow,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Black,
                    fontFamily = FontFamily.Monospace
                )
            }
            Spacer(Modifier.width(10.dp))
            Column {
                Text("KPR", color = Color(0xFF9AA3B2), fontSize = 9.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                Text("${hud.bridgeNumber}", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
            }
        }

        // E — 1/2 — F Moving Needle Fuel Gauge
        Column(
            modifier = Modifier.weight(1f).padding(horizontal = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("E", color = if (hud.isLowFuel) Color(0xFFF87171) else AtariYellow, fontSize = 10.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
                Text(
                    when {
                        hud.isRefueling -> "DOLUYOR"
                        hud.isLowFuel -> "KRİTİK!"
                        else -> "1/2"
                    },
                    color = when {
                        hud.isRefueling -> Color(0xFF5EEAD4)
                        hud.isLowFuel -> Color(0xFFFCA5A5)
                        else -> Color(0xFFCBD5E1)
                    },
                    fontSize = 9.sp,
                    fontWeight = FontWeight.Black,
                    fontFamily = FontFamily.Monospace
                )
                Text("F", color = AtariYellow, fontSize = 10.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(16.dp)
                    .background(if (hud.isLowFuel && !hud.isRefueling) Color(0xFF7F1D1D) else Color(0xFF2C3039))
                    .border(1.5.dp, if (hud.isLowFuel) Color(0xFFEF4444) else Color(0xFF9CA3AF))
            ) {
                val frac = (hud.fuel / 100f).coerceIn(0f, 1f)
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .fillMaxWidth(frac)
                        .background(if (hud.isRefueling) Color(0x662DD4BF) else Color(0x44FACC15))
                )
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .fillMaxWidth(frac)
                ) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.CenterEnd)
                            .width(4.dp)
                            .fillMaxHeight()
                            .background(AtariYellow)
                    )
                }
            }
        }

        // Lives, Mode, Mute, Pause
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("✈${hud.lives}", color = AtariYellow, fontSize = 13.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(4.dp))
                    .background(if (hud.missileMode == MissileMode.A) Color(0xFF26344D) else Color(0xFF4D2618))
                    .border(1.5.dp, if (hud.missileMode == MissileMode.A) Color(0xFF60A5FA) else Color(0xFFFB923C), RoundedCornerShape(4.dp))
                    .clickable(onClick = onToggleMode)
                    .padding(horizontal = 6.dp, vertical = 4.dp)
            ) {
                Text("M${hud.missileMode.name}", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(4.dp))
                    .background(Color(0xFF282C36))
                    .border(1.5.dp, Color(0xFF4B5263), RoundedCornerShape(4.dp))
                    .clickable(onClick = onToggleMute)
                    .padding(horizontal = 6.dp, vertical = 4.dp)
            ) {
                Text(if (hud.muted) "🔇" else "🔊", fontSize = 11.sp)
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(4.dp))
                    .background(Color(0xFF282C36))
                    .border(1.5.dp, Color(0xFF4B5263), RoundedCornerShape(4.dp))
                    .clickable(onClick = onTogglePause)
                    .padding(horizontal = 7.dp, vertical = 4.dp)
            ) {
                Text(if (hud.gameState == GameState.PAUSED) "▶" else "⏸", color = Color.White, fontSize = 11.sp)
            }
        }
    }
}

@Composable
private fun StartOverlay(highScore: Int, onStart: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(
            modifier = Modifier.padding(top = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(AtariDark)
                    .border(3.dp, AtariYellow, RoundedCornerShape(8.dp))
                    .padding(horizontal = 24.dp, vertical = 14.dp)
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        "RIVER RAID 3D",
                        color = AtariYellow,
                        fontSize = 30.sp,
                        fontWeight = FontWeight.Black,
                        fontFamily = FontFamily.Monospace
                    )
                    Text(
                        "ANDROID LOW-POLY EDITION",
                        color = Color(0xFF38BDF8),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }

            Spacer(Modifier.height(22.dp))

            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(AtariYellow)
                    .border(3.dp, AtariDark, RoundedCornerShape(6.dp))
                    .clickable(onClick = onStart)
                    .padding(horizontal = 42.dp, vertical = 14.dp)
            ) {
                Text(
                    "BAŞLA",
                    color = AtariDark,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black,
                    fontFamily = FontFamily.Monospace
                )
            }

            if (highScore > 0) {
                Spacer(Modifier.height(12.dp))
                Text(
                    "EN YÜKSEK SKOR: $highScore",
                    color = AtariYellow,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier
                        .clip(RoundedCornerShape(4.dp))
                        .background(Color(0xD9141926))
                        .padding(horizontal = 12.dp, vertical = 4.dp)
                )
            }
        }

        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(6.dp))
                .background(Color(0xD90F172A))
                .padding(horizontal = 14.dp, vertical = 10.dp)
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    "SOL PARMAK: Yön & Gaz/Fren · SAĞ: Ateş & Mod A/B",
                    color = Color.White,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    textAlign = TextAlign.Center
                )
                Text(
                    "Tanker 30 · Helikopter 60 · Yakıt 80 · Jet 100 · Köprü 500",
                    color = Color(0xFFCBD5E1),
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

@Composable
private fun PauseOverlay(
    hud: HudState,
    onResume: () -> Unit,
    onRestart: () -> Unit,
    onMenu: () -> Unit
) {
    Box(
        modifier = Modifier.fillMaxSize().background(Color(0xB30B101D)),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .width(290.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(HudConsole)
                .border(3.dp, Color(0xFF9CA3AF), RoundedCornerShape(8.dp))
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("DURAKLATILDI", color = AtariYellow, fontSize = 22.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
            Text("SKOR: ${hud.score} · KÖPRÜ: ${hud.bridgeNumber} · MOD ${hud.missileMode.name}", color = Color.White, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
            OverlayActionButton("DEVAM ET", AtariYellow, AtariDark, onResume)
            OverlayActionButton("YENİDEN BAŞLA", Color(0xFF2D3340), Color.White, onRestart)
            OverlayActionButton("ANA MENÜ", Color.Transparent, Color(0xFFCBD5E1), onMenu)
        }
    }
}

@Composable
private fun GameOverOverlay(
    hud: HudState,
    onRestart: () -> Unit,
    onMenu: () -> Unit
) {
    Box(
        modifier = Modifier.fillMaxSize().background(Color(0xBF0B101D)),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .width(310.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(HudConsole)
                .border(3.dp, AtariRed, RoundedCornerShape(8.dp))
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("OYUN BİTTİ", color = Color(0xFFF87171), fontSize = 26.sp, fontWeight = FontWeight.Black, fontFamily = FontFamily.Monospace)
            if (hud.patchUnlocked) {
                Text("★ Activision River Raiders Patch Kazanıldı!", color = AtariYellow, fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            }
            Text("FİNAL SKOR: ${hud.score} · EN YÜKSEK: ${hud.highScore}", color = AtariYellow, fontSize = 13.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
            Text("ULAŞILAN KÖPRÜ: ${hud.bridgeNumber}", color = Color.White, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
            OverlayActionButton("YENİDEN OYNA", AtariYellow, AtariDark, onRestart)
            OverlayActionButton("ANA MENÜ", Color(0xFF2D3340), Color.White, onMenu)
        }
    }
}

@Composable
private fun OverlayActionButton(
    label: String,
    bg: Color,
    fg: Color,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(6.dp))
            .background(bg)
            .border(2.dp, Color(0xFF4B5563), RoundedCornerShape(6.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 11.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(label, color = fg, fontWeight = FontWeight.Black, fontSize = 14.sp, fontFamily = FontFamily.Monospace)
    }
}

/**
 * 3D Perspective Camera Projection Renderer for Android Jetpack Compose Canvas.
 * Renders the 3D canyon banks, central islands, bridges, vehicles, player jet, and particles.
 */
private fun DrawScope.drawRiverRaidScene(engine: RiverRaidEngine) {
    val w = size.width
    val h = size.height
    val horizonY = h * 0.24f

    // Shake offset from trauma^2
    val shake = engine.shakeTrauma * engine.shakeTrauma
    val shakeX = if (shake > 0.001f) (Random.nextFloat() * 2f - 1f) * 18f * shake else 0f
    val shakeY = if (shake > 0.001f) (Random.nextFloat() * 2f - 1f) * 12f * shake else 0f

    val camX = engine.playerX * 0.36f
    val camZ = engine.playerZ + 17f
    val camY = 17.5f
    val fovScale = (min(w, h) * (1.28f - engine.speedRatio * 0.08f))

    fun project(wx: Float, wy: Float, wz: Float): Triple<Float, Float, Float>? {
        val dz = camZ - wz
        if (dz <= 1.2f) return null
        val scale = fovScale / dz
        val sx = w * 0.5f + (wx - camX) * scale + shakeX
        val sy = horizonY + (camY - wy) * scale * 0.72f + shakeY
        return Triple(sx, sy, scale)
    }

    // 1. Sky + Water Horizon Base
    drawRect(SkyBlue, Offset.Zero, Size(w, horizonY + 4f))
    drawRect(RiverBlue, Offset(0f, horizonY), Size(w, h - horizonY))

    // 2. Painter's Algorithm: Far-to-Near River Canyon Slices
    val playerSlice = floor(-engine.playerZ / GameConstants.SLICE_LENGTH).toInt()
    val startSlice = playerSlice + 42
    val endSlice = max(-4, playerSlice - 4)

    for (idx in startSlice downTo endSlice) {
        val sNear = if (idx < 0) engine.river.getSlice(0) else engine.river.getSlice(idx)
        val sFar = if (idx + 1 < 0) engine.river.getSlice(0) else engine.river.getSlice(idx + 1)

        val zNear = -idx * GameConstants.SLICE_LENGTH
        val zFar = -(idx + 1) * GameConstants.SLICE_LENGTH

        val pLeftNear = project(sNear.leftBank, 0f, zNear) ?: continue
        val pRightNear = project(sNear.rightBank, 0f, zNear) ?: continue
        val pLeftFar = project(sFar.leftBank, 0f, zFar) ?: continue
        val pRightFar = project(sFar.rightBank, 0f, zFar) ?: continue

        val bankH = 3.2f
        val pLeftTopNear = project(sNear.leftBank, bankH, zNear) ?: continue
        val pRightTopNear = project(sNear.rightBank, bankH, zNear) ?: continue
        val pLeftTopFar = project(sFar.leftBank, bankH, zFar) ?: continue
        val pRightTopFar = project(sFar.rightBank, bankH, zFar) ?: continue

        // Left Grass Plateau
        drawQuad(
            Color(if (idx % 2 == 0) 0xFF45A33B else 0xFF3E9735),
            Offset(-40f, pLeftTopFar.second),
            Offset(pLeftTopFar.first, pLeftTopFar.second),
            Offset(pLeftTopNear.first, pLeftTopNear.second),
            Offset(-40f, pLeftTopNear.second)
        )
        // Left Canyon Cliff Face
        drawQuad(
            CliffBrown,
            Offset(pLeftTopFar.first, pLeftTopFar.second),
            Offset(pLeftFar.first, pLeftFar.second),
            Offset(pLeftNear.first, pLeftNear.second),
            Offset(pLeftTopNear.first, pLeftTopNear.second)
        )

        // Right Grass Plateau
        drawQuad(
            Color(if (idx % 2 == 0) 0xFF45A33B else 0xFF3E9735),
            Offset(pRightTopFar.first, pRightTopFar.second),
            Offset(w + 40f, pRightTopFar.second),
            Offset(w + 40f, pRightTopNear.second),
            Offset(pRightTopNear.first, pRightTopNear.second)
        )
        // Right Canyon Cliff Face
        drawQuad(
            CliffBrown,
            Offset(pRightFar.first, pRightFar.second),
            Offset(pRightTopFar.first, pRightTopFar.second),
            Offset(pRightTopNear.first, pRightTopNear.second),
            Offset(pRightNear.first, pRightNear.second)
        )

        // Animated River Ripple Shimmer
        if (idx % 2 == 0) {
            val rippleX = sNear.leftBank + ((idx * 37 % 100) / 100f) * (sNear.rightBank - sNear.leftBank)
            val rp = project(rippleX, 0.05f, zNear)
            if (rp != null) {
                drawRect(
                    color = Color(0x4D93C5FD),
                    topLeft = Offset(rp.first - rp.third * 1.4f, rp.second),
                    size = Size(rp.third * 2.8f, max(2f, rp.third * 0.22f))
                )
            }
        }

        // Central 3D Island
        if (sNear.hasIsland && sFar.hasIsland) {
            val ilN = project(sNear.islandLeft, 2.5f, zNear)
            val irN = project(sNear.islandRight, 2.5f, zNear)
            val ilF = project(sFar.islandLeft, 2.5f, zFar)
            val irF = project(sFar.islandRight, 2.5f, zFar)
            if (ilN != null && irN != null && ilF != null && irF != null) {
                drawQuad(
                    GrassGreen,
                    Offset(ilF.first, ilF.second),
                    Offset(irF.first, irF.second),
                    Offset(irN.first, irN.second),
                    Offset(ilN.first, ilN.second)
                )
            }
        }
    }

    // 3. Draw Entities (sorted far-to-near)
    val sortedEntities = engine.entities.filter { it.alive }.sortedBy { it.z }
    for (e in sortedEntities) {
        val p = project(e.x, 0.8f, e.z) ?: continue
        drawEntity(e, p.first, p.second, p.third, engine.animTime)
    }

    // 4. Draw Active Missiles
    for (m in engine.missiles) {
        if (!m.active) continue
        val p = project(m.x, 1.3f, m.z) ?: continue
        val mw = max(4f, p.third * 0.35f)
        val mh = max(10f, p.third * 1.25f)
        drawRect(AtariYellow, Offset(p.first - mw * 0.5f, p.second - mh * 0.5f), Size(mw, mh))
        drawRect(AtariRed, Offset(p.first - mw * 0.5f, p.second - mh * 0.7f), Size(mw, mh * 0.35f))
    }

    // 5. Draw Player Fighter Jet with Bank/Roll & Afterburner
    val showJet = engine.playerAlive &&
        (engine.invulnerableTimer <= 0f || (engine.animTime * 18f).toInt() % 2 == 0)
    if (showJet) {
        val jp = project(engine.playerX, 1.35f, engine.playerZ)
        if (jp != null) {
            drawPlayerJet(jp.first, jp.second, jp.third, engine.bankAngle, engine.speedRatio, engine.animTime)
        }
    }

    // 6. Draw 3D Explosion Particles
    for (pt in engine.particles) {
        if (!pt.active) continue
        val p = project(pt.x, pt.y, pt.z) ?: continue
        val t = (1f - pt.age / pt.maxAge).coerceIn(0f, 1f)
        val r = max(2f, p.third * pt.size * t)
        drawRect(Color(pt.colorArgb), Offset(p.first - r * 0.5f, p.second - r * 0.5f), Size(r, r))
    }
}

private fun DrawScope.drawQuad(color: Color, p1: Offset, p2: Offset, p3: Offset, p4: Offset) {
    val path = Path().apply {
        moveTo(p1.x, p1.y)
        lineTo(p2.x, p2.y)
        lineTo(p3.x, p3.y)
        lineTo(p4.x, p4.y)
        close()
    }
    drawPath(path, color)
}

private fun DrawScope.drawEntity(e: GameEntity, sx: Float, sy: Float, s: Float, time: Float) {
    when (e.type) {
        EnemyType.TANKER -> {
            val w = s * 4.2f
            val h = s * 1.3f
            drawRect(Color(0xFFC93B2B), Offset(sx - w * 0.5f, sy - h * 0.4f), Size(w, h * 0.8f))
            drawRect(Color(0xFF204D78), Offset(sx - w * 0.4f, sy - h * 0.65f), Size(w * 0.8f, h * 0.35f))
            drawRect(Color(0xFFEAECE8), Offset(sx - w * 0.15f, sy - h * 1.15f), Size(w * 0.32f, h * 0.6f))
        }
        EnemyType.HELICOPTER -> {
            val w = s * 2.8f
            val h = s * 1.1f
            drawRect(Color(0xFF20689C), Offset(sx - w * 0.45f, sy - h * 0.5f), Size(w * 0.9f, h))
            drawRect(AtariYellow, Offset(sx - w * 0.45f, sy - h * 0.1f), Size(w * 0.9f, h * 0.25f))
            val rotorSpan = w * (0.4f + 0.6f * kotlin.math.abs(sin(time * 24f)))
            drawLine(Color(0xFF1E2226), Offset(sx - rotorSpan * 0.6f, sy - h * 0.75f), Offset(sx + rotorSpan * 0.6f, sy - h * 0.75f), strokeWidth = max(2f, s * 0.15f))
        }
        EnemyType.FUEL -> {
            val w = s * 2.2f
            val h = s * 3.1f
            drawRect(Color(0xFF3B4454), Offset(sx - w * 0.58f, sy - h * 0.2f), Size(w * 1.16f, h * 0.4f))
            // Classic Red-White striped FUEL tower
            val bandH = h * 0.24f
            for (b in 0..3) {
                val c = if (b % 2 == 0) Color(0xFFDF3229) else Color(0xFFF8FAFC)
                drawRect(c, Offset(sx - w * 0.46f, sy - h + b * bandH), Size(w * 0.92f, bandH))
            }
        }
        EnemyType.JET -> {
            val w = s * 2.8f
            val h = s * 1.0f
            drawRect(Color(0xFF27407A), Offset(sx - w * 0.5f, sy - h * 0.35f), Size(w, h * 0.7f))
            drawRect(Color(0xFFF26422), Offset(sx - w * 0.12f, sy - h * 0.85f), Size(w * 0.26f, h * 1.7f))
        }
        EnemyType.BRIDGE -> {
            val span = s * (e.halfWidth * 2f)
            val deckH = max(8f, s * 1.6f)
            drawRect(Color(0xFF40444A), Offset(sx - span * 0.5f, sy - deckH * 0.5f), Size(span, deckH))
            drawRect(Color(0xFFD1A036), Offset(sx - span * 0.5f, sy - deckH * 1.2f), Size(span, max(3f, s * 0.28f)))
            drawRect(AtariRed, Offset(sx - span * 0.22f, sy - deckH * 0.5f), Size(span * 0.44f, deckH))
        }
    }
}

private fun DrawScope.drawPlayerJet(
    sx: Float,
    sy: Float,
    s: Float,
    bankAngle: Float,
    speedRatio: Float,
    time: Float
) {
    rotate(degrees = (bankAngle * 38f), pivot = Offset(sx, sy)) {
        val w = s * 2.8f
        val h = s * 3.1f

        // Afterburner flame
        val flameLen = h * (0.28f + speedRatio * 0.28f) * (0.85f + 0.15f * sin(time * 36f))
        val flamePath = Path().apply {
            moveTo(sx - w * 0.1f, sy + h * 0.42f)
            lineTo(sx + w * 0.1f, sy + h * 0.42f)
            lineTo(sx, sy + h * 0.42f + flameLen)
            close()
        }
        drawPath(flamePath, Color(0xFFFFB72B))

        // Delta Wings + White Fuselage
        val body = Path().apply {
            moveTo(sx, sy - h * 0.55f)
            lineTo(sx + w * 0.16f, sy - h * 0.1f)
            lineTo(sx + w * 0.52f, sy + h * 0.22f)
            lineTo(sx + w * 0.5f, sy + h * 0.36f)
            lineTo(sx + w * 0.15f, sy + h * 0.25f)
            lineTo(sx + w * 0.22f, sy + h * 0.45f)
            lineTo(sx - w * 0.22f, sy + h * 0.45f)
            lineTo(sx - w * 0.15f, sy + h * 0.25f)
            lineTo(sx - w * 0.5f, sy + h * 0.36f)
            lineTo(sx - w * 0.52f, sy + h * 0.22f)
            lineTo(sx - w * 0.16f, sy - h * 0.1f)
            close()
        }
        drawPath(body, Color(0xFFF4F5F0))

        // Yellow Nose Cone
        val nose = Path().apply {
            moveTo(sx, sy - h * 0.55f)
            lineTo(sx + w * 0.14f, sy - h * 0.18f)
            lineTo(sx - w * 0.14f, sy - h * 0.18f)
            close()
        }
        drawPath(nose, AtariYellow)

        // Wingtip Red Pods & Dark Canopy
        drawRect(AtariRed, Offset(sx - w * 0.52f, sy + h * 0.18f), Size(w * 0.08f, h * 0.18f))
        drawRect(AtariRed, Offset(sx + w * 0.44f, sy + h * 0.18f), Size(w * 0.08f, h * 0.18f))
        drawRect(Color(0xFF16263B), Offset(sx - w * 0.08f, sy - h * 0.15f), Size(w * 0.16f, h * 0.3f))
    }
}
