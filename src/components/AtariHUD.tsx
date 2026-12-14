import React from 'react';
import {
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudState } from '../types/game';

interface AtariHUDProps {
  hud: HudState;
  showTouchControls: boolean;
  isFullscreen?: boolean;
  fullscreenSupported?: boolean;
  onToggleMode: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleTouchControls: () => void;
  onToggleFullscreen?: () => void;
}

const JetLifeIcon: React.FC<{ filled: boolean }> = ({ filled }) => (
  <svg
    viewBox="0 0 24 24"
    className="w-4 h-4 sm:w-5 sm:h-5 shrink-0"
    aria-hidden="true"
  >
    <path
      d="M12 2 L14.5 8.5 L22 14 L22 16.5 L14.5 14 L14 19 L17.5 21.5 L17.5 23 L12 21.2 L6.5 23 L6.5 21.5 L10 19 L9.5 14 L2 16.5 L2 14 L9.5 8.5 Z"
      fill={filled ? '#facc15' : '#2c3038'}
      stroke={filled ? '#111318' : '#4a505c'}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export const AtariHUD: React.FC<AtariHUDProps> = ({
  hud,
  showTouchControls,
  isFullscreen = false,
  fullscreenSupported = false,
  onToggleMode,
  onToggleMute,
  onTogglePause,
  onToggleTouchControls,
  onToggleFullscreen,
}) => {
  const fuelPct = Math.max(0, Math.min(100, hud.fuel));
  const isPlayingOrPaused =
    hud.gameState === 'PLAYING' ||
    hud.gameState === 'PAUSED' ||
    hud.gameState === 'EXPLODING';

  if (!isPlayingOrPaused) {
    return null;
  }

  return (
    <footer
      aria-label="Oyun Durum Çubuğu"
      className="fixed bottom-0 left-0 right-0 z-30 pointer-events-auto bg-[#7c818c] border-t-4 border-[#1b1d22] shadow-[0_-4px_0_rgba(0,0,0,0.45)]"
    >
      {/* Classic Atari 2600 black inner console band */}
      <div className="mx-auto max-w-6xl px-2 py-1.5 sm:px-4 sm:py-2 flex items-center justify-between gap-1.5 sm:gap-4 bg-[#1a1c21] border-t-2 border-[#aeb4c0]">
        {/* Left Cluster: Score & Bridge Section */}
        <div className="flex items-center gap-2 sm:gap-5 shrink-0">
          <div className="flex flex-col leading-none">
            <span className="text-[8px] sm:text-[10px] font-bold tracking-widest text-[#9aa3b2] uppercase">
              SKOR
            </span>
            <span
              data-testid="hud-score"
              className="tabular-nums text-sm sm:text-2xl font-black tracking-wide sm:tracking-wider text-[#facc15]"
            >
              {hud.score.toString().padStart(6, '0')}
            </span>
          </div>

          <div className="flex flex-col leading-none border-l border-[#373c47] pl-2 sm:pl-4">
            <span className="text-[8px] sm:text-[10px] font-bold tracking-widest text-[#9aa3b2] uppercase whitespace-nowrap">
              <span className="sm:hidden">KPR</span>
              <span className="hidden sm:inline">KÖPRÜ</span>
            </span>
            <span
              data-testid="hud-bridge"
              className="tabular-nums text-sm sm:text-xl font-black text-[#e5e7eb]"
            >
              {hud.bridgeNumber}
            </span>
          </div>
        </div>

        {/* Center Cluster: Classic Atari E —— 1/2 —— F Fuel Gauge */}
        <div className="flex-1 min-w-[78px] max-w-[140px] sm:max-w-[290px] flex flex-col items-center gap-0.5">
          <div className="w-full flex items-center justify-between text-[9px] sm:text-xs font-black tracking-wider px-0.5 whitespace-nowrap">
            <span className={hud.isLowFuel ? 'text-[#f87171]' : 'text-[#facc15]'}>
              E
            </span>
            <span
              className={`text-[8px] sm:text-[10px] uppercase tracking-wider whitespace-nowrap ${
                hud.isRefueling
                  ? 'text-[#5eead4]'
                  : hud.isLowFuel
                    ? 'text-[#fca5a5]'
                    : 'text-[#cbd5e1]'
              }`}
            >
              {hud.isRefueling ? (
                <>
                  <span className="sm:hidden">DOLUYOR</span>
                  <span className="hidden sm:inline">YAKIT DOLUYOR</span>
                </>
              ) : hud.isLowFuel ? (
                <>
                  <span className="sm:hidden">KRİTİK!</span>
                  <span className="hidden sm:inline">KRİTİK YAKIT!</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">1/2</span>
                  <span className="hidden sm:inline">YAKIT 1/2</span>
                </>
              )}
            </span>
            <span className="text-[#facc15]">F</span>
          </div>

          <div
            data-testid="hud-fuel-gauge"
            aria-label={`Yakıt seviyesi yüzde ${fuelPct}`}
            className={`relative w-full h-4 sm:h-6 rounded-sm border-2 overflow-hidden ${
              hud.isLowFuel && !hud.isRefueling
                ? 'animate-fuel-blink border-[#ef4444]'
                : hud.isRefueling
                  ? 'bg-[#10383a] border-[#2dd4bf]'
                  : 'bg-[#2c3039] border-[#9ca3af]'
            }`}
          >
            {/* Tick marks mimicking Atari 2600 River Raid dial */}
            <div className="absolute inset-0 flex justify-between items-end px-1.5 sm:px-2 pb-0.5 pointer-events-none">
              <span className="w-0.5 h-2 sm:h-2.5 bg-[#e5e7eb]/70" />
              <span className="w-0.5 h-1 sm:h-1.5 bg-[#e5e7eb]/40" />
              <span className="w-0.5 h-2.5 sm:h-3 bg-[#facc15]/85" />
              <span className="w-0.5 h-1 sm:h-1.5 bg-[#e5e7eb]/40" />
              <span className="w-0.5 h-2 sm:h-2.5 bg-[#e5e7eb]/70" />
            </div>

            {/* Subtle filled progress tint */}
            <div
              className="absolute inset-y-0 left-0 transition-none"
              style={{
                width: `${fuelPct}%`,
                backgroundColor: hud.isRefueling
                  ? 'rgba(45, 212, 191, 0.35)'
                  : hud.isLowFuel
                    ? 'rgba(239, 68, 68, 0.45)'
                    : 'rgba(250, 204, 21, 0.25)',
              }}
            />

            {/* Iconic Atari Vertical Moving Fuel Needle */}
            <div
              className="absolute top-0 bottom-0 w-1.5 sm:w-2 -ml-1 bg-[#facc15] border-x border-[#111318] shadow-[0_0_4px_rgba(250,204,21,0.9)]"
              style={{ left: `${fuelPct}%` }}
            />
          </div>
        </div>

        {/* Right Cluster: Lives, Missile Mode A/B, Utility Buttons */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          {/* Lives Icons */}
          <div
            data-testid="hud-lives"
            aria-label={`Kalan can: ${hud.lives}`}
            className="hidden md:flex items-center gap-0.5 bg-[#252932] px-2 py-1 rounded border border-[#3e4452]"
          >
            {Array.from({ length: Math.max(3, hud.lives) }).map((_, i) => (
              <JetLifeIcon key={i} filled={i < hud.lives} />
            ))}
          </div>

          {/* Compact mobile life count */}
          <div className="flex md:hidden items-center gap-0.5 bg-[#252932] px-1.5 py-1 rounded border border-[#3e4452]">
            <JetLifeIcon filled={hud.lives > 0} />
            <span className="tabular-nums text-[11px] font-black text-[#facc15]">
              {hud.lives}
            </span>
          </div>

          {/* Missile Mode A/B Toggle Button */}
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-missile-mode"
            aria-label={`Füze Modu: ${hud.missileMode === 'A' ? 'Mod A Düz' : 'Mod B Güdümlü'}. Değiştirmek için tıklayın`}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMode();
            }}
            className={`px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded border-2 text-[10px] sm:text-xs font-black tracking-wider uppercase whitespace-nowrap cursor-pointer transition-colors ${
              hud.missileMode === 'A'
                ? 'bg-[#26344d] border-[#60a5fa] text-[#dbeafe] hover:bg-[#314568]'
                : 'bg-[#4d2618] border-[#fb923c] text-[#ffedd5] hover:bg-[#66311f]'
            }`}
          >
            <span>MOD {hud.missileMode}</span>
            <span className="hidden lg:inline ml-1 text-[10px] opacity-85">
              {hud.missileMode === 'A' ? '(DÜZ)' : '(GÜDÜM)'}
            </span>
          </button>

          {/* Touch Controls Toggle */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={
              showTouchControls
                ? 'Dokunmatik kontrolleri gizle'
                : 'Dokunmatik kontrolleri göster'
            }
            aria-pressed={showTouchControls}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTouchControls();
            }}
            className={`p-1 sm:p-2 rounded border-2 cursor-pointer transition-colors ${
              showTouchControls
                ? 'bg-[#1f3b2c] border-[#4ade80] text-[#bbf7d0]'
                : 'bg-[#282c36] border-[#4b5263] text-[#cbd5e1] hover:bg-[#353b48]'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Fullscreen Toggle (Desktop & Android Chrome) */}
          {fullscreenSupported && onToggleFullscreen && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
              aria-pressed={isFullscreen}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              className="hidden sm:inline-flex p-1 sm:p-2 rounded border-2 bg-[#282c36] border-[#4b5263] text-[#cbd5e1] hover:bg-[#353b48] cursor-pointer transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38bdf8]" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
          )}

          {/* Mute Toggle */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Sesi aç' : 'Sesi kapat'}
            aria-pressed={hud.muted}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="p-1 sm:p-2 rounded border-2 bg-[#282c36] border-[#4b5263] text-[#e5e7eb] hover:bg-[#353b48] cursor-pointer transition-colors"
          >
            {hud.muted ? (
              <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f87171]" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#facc15]" />
            )}
          </button>

          {/* Pause / Resume Toggle */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.gameState === 'PAUSED' ? 'Devam et' : 'Duraklat'}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="p-1 sm:p-2 rounded border-2 bg-[#282c36] border-[#4b5263] text-[#e5e7eb] hover:bg-[#353b48] cursor-pointer transition-colors"
          >
            {hud.gameState === 'PAUSED' ? (
              <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#4ade80]" />
            ) : (
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e5e7eb]" />
            )}
          </button>
        </div>
      </div>
    </footer>
  );
};
