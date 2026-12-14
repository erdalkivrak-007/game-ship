import { useCallback, useEffect, useRef, useState } from 'react';
import { AtariHUD } from './components/AtariHUD';
import { GameCanvas } from './components/GameCanvas';
import { GameOverlays } from './components/GameOverlays';
import { MobileControls } from './components/MobileControls';
import { OfflineIndicator } from './components/PWAInstallButton';
import { GameEngine } from './game/GameEngine';
import { useFullscreen, useWakeLock } from './hooks/usePWAInstall';
import { GAME_CONSTANTS, HudState } from './types/game';

const INITIAL_HUD: HudState = {
  gameState: 'START',
  score: 0,
  highScore: 0,
  lives: GAME_CONSTANTS.INITIAL_LIVES,
  fuel: GAME_CONSTANTS.FUEL_MAX,
  isLowFuel: false,
  isRefueling: false,
  bridgeNumber: 1,
  missileMode: 'A',
  muted: false,
  patchUnlocked: false,
  showPatchBanner: false,
  speedRatio: 0.5,
};

function detectTouchOrCompactScreen(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touchPoints = navigator.maxTouchPoints > 0;
  return coarsePointer || touchPoints || window.innerWidth <= 900;
}

export default function App() {
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() =>
    detectTouchOrCompactScreen()
  );
  const userToggledTouchRef = useRef(false);
  const { isFullscreen, isSupported: fullscreenSupported, toggleFullscreen } =
    useFullscreen();

  // Keep Android phone screen awake while actively flying
  useWakeLock(hud.gameState === 'PLAYING');

  // Automatically enable touch controls when resizing down to mobile viewport unless user explicitly toggled
  useEffect(() => {
    const onResize = () => {
      if (!userToggledTouchRef.current) {
        setShowTouchControls(detectTouchOrCompactScreen());
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Android Back button / gesture pauses active gameplay instead of abruptly exiting the app
  useEffect(() => {
    if (hud.gameState !== 'PLAYING') return;

    try {
      window.history.pushState({ riverRaidPlaying: true }, '');
    } catch {
      return;
    }

    const handlePopState = () => {
      engineRef.current?.togglePause();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [hud.gameState]);

  const handleHudUpdate = useCallback((next: HudState) => {
    setHud(next);
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMode = useCallback(() => {
    engineRef.current?.toggleMissileMode();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleToggleTouchControls = useCallback(() => {
    userToggledTouchRef.current = true;
    setShowTouchControls((prev) => !prev);
  }, []);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden select-none touch-none bg-[#7ac5f0]">
      <OfflineIndicator />

      <GameCanvas engineRef={engineRef} onHudUpdate={handleHudUpdate} />

      <MobileControls
        engineRef={engineRef}
        visible={showTouchControls}
        gameState={hud.gameState}
        missileMode={hud.missileMode}
        onToggleMode={handleToggleMode}
      />

      <AtariHUD
        hud={hud}
        showTouchControls={showTouchControls}
        isFullscreen={isFullscreen}
        fullscreenSupported={fullscreenSupported}
        onToggleMode={handleToggleMode}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onToggleTouchControls={handleToggleTouchControls}
        onToggleFullscreen={toggleFullscreen}
      />

      <GameOverlays
        hud={hud}
        onStart={handleStart}
        onResume={handleResume}
        onRestart={handleRestart}
        onReturnTitle={handleReturnTitle}
      />
    </main>
  );
}
