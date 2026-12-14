import React from 'react';
import { HudState } from '../types/game';
import { PWAInstallButton } from './PWAInstallButton';

interface GameOverlaysProps {
  hud: HudState;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

const RiverRaidLogo: React.FC = () => (
  <svg
    viewBox="0 0 640 164"
    className="w-[310px] sm:w-[480px] md:w-[560px] h-auto drop-shadow-[0_6px_0_rgba(12,18,32,0.85)]"
    role="img"
    aria-label="River Raid 3D"
  >
    {/* Classic Atari Activision-inspired horizontal speed stripes */}
    <rect x="44" y="18" width="552" height="6" fill="#ef4444" />
    <rect x="64" y="28" width="512" height="5" fill="#f97316" />
    <rect x="84" y="37" width="472" height="5" fill="#facc15" />

    {/* Emblem backing plaque */}
    <polygon
      points="46,48 594,48 614,88 594,128 46,128 26,88"
      fill="#151b2b"
      stroke="#facc15"
      strokeWidth="4"
    />

    {/* Left Delta Jet Crest */}
    <path
      d="M78 66 L86 80 L104 92 L104 97 L86 92 L85 104 L94 110 L78 106 L62 110 L71 104 L70 92 L52 97 L52 92 L70 80 Z"
      fill="#facc15"
      stroke="#0f172a"
      strokeWidth="2"
    />

    {/* Main Bold Retro Title */}
    <text
      x="342"
      y="102"
      textAnchor="middle"
      fill="#facc15"
      stroke="#b91c1c"
      strokeWidth="3"
      paintOrder="stroke fill"
      fontFamily="'Courier New', monospace"
      fontWeight="900"
      fontSize="54"
      letterSpacing="4"
    >
      RIVER RAID 3D
    </text>

    {/* Bottom subtitle ribbon for crisp contrast over bright daylight sky */}
    <rect x="148" y="136" width="344" height="24" rx="4" fill="#151b2b" stroke="#38bdf8" strokeWidth="2" />
    <text
      x="320"
      y="153"
      textAnchor="middle"
      fill="#f8fafc"
      fontFamily="'Courier New', monospace"
      fontWeight="800"
      fontSize="13"
      letterSpacing="4"
    >
      ATARI 2600 LOW-POLY EDITION
    </text>
  </svg>
);

const RaidersPatchIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
    <polygon
      points="24,3 43,12 43,32 24,45 5,32 5,12"
      fill="#1e3a8a"
      stroke="#facc15"
      strokeWidth="3"
    />
    <path
      d="M24 10 L27.5 19 L37 25 L37 28 L27.5 25.5 L27 33 L31 36 L24 34 L17 36 L21 33 L20.5 25.5 L11 28 L11 25 L20.5 19 Z"
      fill="#facc15"
    />
  </svg>
);

export const GameOverlays: React.FC<GameOverlaysProps> = ({
  hud,
  onStart,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      {/* Non-blocking 15,000 pts Activision River Raiders Patch Banner */}
      {hud.showPatchBanner && (
        <div
          role="status"
          aria-live="polite"
          data-testid="patch-achievement-banner"
          className="animate-patch-banner fixed top-4 left-1/2 z-50 pointer-events-none flex items-center gap-3 px-4 py-2.5 rounded border-2 border-[#facc15] bg-[#141a2b]/95 shadow-[0_6px_0_rgba(0,0,0,0.55)] max-w-[92vw]"
        >
          <RaidersPatchIcon />
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] font-bold tracking-widest uppercase text-[#38bdf8]">
              15.000 PUAN BAŞARIMI
            </span>
            <span className="text-sm sm:text-base font-black text-[#facc15]">
              Activision River Raiders Patch Kazanıldı!
            </span>
          </div>
        </div>
      )}

      {/* START / TITLE SCREEN */}
      {hud.gameState === 'START' && (
        <div className="absolute inset-0 flex flex-col items-center justify-between py-6 sm:py-10 px-4">
          {/* Upper Calm Sky Space: Bespoke SVG Title Emblem + Start CTA */}
          <div className="flex flex-col items-center gap-4 sm:gap-5 pointer-events-auto">
            <RiverRaidLogo />

            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className="px-10 py-3.5 rounded bg-[#facc15] hover:bg-[#fde047] active:translate-y-0.5 text-[#111827] font-black text-lg sm:text-xl tracking-widest uppercase border-4 border-[#111827] shadow-[0_5px_0_#991b1b] cursor-pointer transition-transform"
              >
                BAŞLA
              </button>

              <PWAInstallButton />

              {hud.highScore > 0 && (
                <div className="px-3 py-1 rounded bg-[#141926]/90 border border-[#facc15]/50 text-xs font-bold tracking-widest text-[#facc15] tabular-nums">
                  EN YÜKSEK SKOR: {hud.highScore}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Safe Margin: Flat, Borderless Control Hint Line + Point Key */}
          <div className="flex flex-col items-center gap-1.5 text-center bg-[#0f172a]/85 px-4 py-2.5 rounded border border-white/15">
            <p className="text-[11px] sm:text-xs font-bold tracking-wide text-[#f8fafc]">
              OK / WASD: Yön &amp; Hız · SPACE: Ateş · M: Mod A/B · P / ESC: Duraklat
            </p>
            <p className="text-[10px] sm:text-[11px] font-semibold tracking-wide text-[#cbd5e1]">
              Tanker 30 · Helikopter 60 · Yakıt 80 · Jet 100 · Köprü 500 · 15.000: Patch
            </p>
          </div>
        </div>
      )}

      {/* PAUSED MODAL */}
      {hud.gameState === 'PAUSED' && (
        <div className="absolute inset-0 bg-[#0b101d]/70 flex items-center justify-center p-4 pointer-events-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-modal-title"
            className="w-full max-w-sm rounded border-4 border-[#9ca3af] bg-[#1a1d24] p-6 shadow-[0_8px_0_rgba(0,0,0,0.6)] flex flex-col items-center gap-4 text-center"
          >
            <h2
              id="pause-modal-title"
              className="text-2xl font-black tracking-widest text-[#facc15] uppercase"
            >
              DURAKLATILDI
            </h2>

            <div className="w-full grid grid-cols-3 gap-2 bg-[#111319] p-3 rounded border border-[#373d4a]">
              <div className="flex flex-col">
                <span className="text-[10px] text-[#94a3b8] font-bold">SKOR</span>
                <span className="tabular-nums text-base font-black text-[#facc15]">
                  {hud.score}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-[#94a3b8] font-bold">KÖPRÜ</span>
                <span className="tabular-nums text-base font-black text-white">
                  {hud.bridgeNumber}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-[#94a3b8] font-bold">MOD</span>
                <span className="text-base font-black text-[#60a5fa]">
                  {hud.missileMode}
                </span>
              </div>
            </div>

            <div className="w-full flex flex-col gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResume();
                }}
                className="w-full py-2.5 rounded bg-[#facc15] hover:bg-[#fde047] text-[#111827] font-black tracking-wider uppercase border-2 border-[#111827] cursor-pointer"
              >
                DEVAM ET
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="w-full py-2.5 rounded bg-[#2d3340] hover:bg-[#3b4354] text-white font-bold tracking-wider uppercase border-2 border-[#4b5563] cursor-pointer"
              >
                YENİDEN BAŞLA
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnTitle();
                }}
                className="w-full py-2 rounded bg-transparent hover:bg-white/10 text-[#cbd5e1] text-sm font-bold tracking-wider uppercase border border-[#4b5563] cursor-pointer"
              >
                ANA MENÜ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.gameState === 'GAME_OVER' && (
        <div className="absolute inset-0 bg-[#0b101d]/75 flex items-center justify-center p-4 pointer-events-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="gameover-modal-title"
            className="w-full max-w-md rounded border-4 border-[#ef4444] bg-[#1a1d24] p-6 shadow-[0_8px_0_rgba(0,0,0,0.65)] flex flex-col items-center gap-4 text-center"
          >
            <h2
              id="gameover-modal-title"
              className="text-3xl font-black tracking-widest text-[#f87171] uppercase"
            >
              OYUN BİTTİ
            </h2>

            {hud.patchUnlocked && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded bg-[#1e3a8a]/50 border border-[#facc15] text-xs font-black text-[#facc15]">
                <RaidersPatchIcon />
                <span>Activision River Raiders Patch Kazanıldı!</span>
              </div>
            )}

            <div className="w-full grid grid-cols-3 gap-2.5 bg-[#111319] p-3.5 rounded border border-[#373d4a]">
              <div className="flex flex-col">
                <span className="text-[10px] text-[#94a3b8] font-bold uppercase">
                  FİNAL SKOR
                </span>
                <span className="tabular-nums text-lg font-black text-[#facc15]">
                  {hud.score}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-[#94a3b8] font-bold uppercase">
                  EN YÜKSEK
                </span>
                <span className="tabular-nums text-lg font-black text-[#4ade80]">
                  {hud.highScore}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-[#94a3b8] font-bold uppercase">
                  KÖPRÜ
                </span>
                <span className="tabular-nums text-lg font-black text-white">
                  {hud.bridgeNumber}
                </span>
              </div>
            </div>

            <div className="w-full flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="flex-1 py-3 rounded bg-[#facc15] hover:bg-[#fde047] text-[#111827] font-black tracking-wider uppercase border-2 border-[#111827] cursor-pointer"
              >
                YENİDEN OYNA
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnTitle();
                }}
                className="sm:w-36 py-3 rounded bg-[#2d3340] hover:bg-[#3b4354] text-white font-bold tracking-wider uppercase border-2 border-[#4b5563] cursor-pointer"
              >
                ANA MENÜ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
