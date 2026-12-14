import React, { useRef } from 'react';
import { GameEngine } from '../game/GameEngine';
import { GameState, MissileMode } from '../types/game';

interface MobileControlsProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
  visible: boolean;
  gameState: GameState;
  missileMode: MissileMode;
  onToggleMode: () => void;
}

const PAD_MAX_RADIUS = 46;

/**
 * Multi-touch mobile overlay (`pointerId` isolated per control).
 * Routes touch vectors directly to GameEngine without passing through React state.
 */
export const MobileControls: React.FC<MobileControlsProps> = ({
  engineRef,
  visible,
  gameState,
  missileMode,
  onToggleMode,
}) => {
  const steerPointerIdRef = useRef<number | null>(null);
  const steerOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const firePointerIdRef = useRef<number | null>(null);

  const knobRef = useRef<HTMLDivElement | null>(null);
  const padRingRef = useRef<HTMLDivElement | null>(null);
  const fireBtnRef = useRef<HTMLButtonElement | null>(null);

  if (!visible || gameState !== 'PLAYING') {
    return null;
  }

  const updateKnobVisual = (dx: number, dy: number, active: boolean) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      knobRef.current.style.opacity = active ? '0.95' : '0.68';
    }
    if (padRingRef.current) {
      padRingRef.current.style.borderColor = active
        ? 'rgba(250, 204, 21, 0.85)'
        : 'rgba(255, 255, 255, 0.35)';
    }
  };

  const handleSteerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== null) return;
    e.preventDefault();
    steerPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const rect = e.currentTarget.getBoundingClientRect();
    // Anchor origin near center of virtual pad if tapped on ring, or floating at finger point
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const distToCenter = Math.hypot(e.clientX - cx, e.clientY - cy);
    if (distToCenter < 54) {
      steerOriginRef.current = { x: cx, y: cy };
    } else {
      steerOriginRef.current = { x: e.clientX, y: e.clientY };
    }

    const dx = e.clientX - steerOriginRef.current.x;
    const dy = e.clientY - steerOriginRef.current.y;
    applySteerDelta(dx, dy);
  };

  const handleSteerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - steerOriginRef.current.x;
    const dy = e.clientY - steerOriginRef.current.y;
    applySteerDelta(dx, dy);
  };

  const applySteerDelta = (rawDx: number, rawDy: number) => {
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, PAD_MAX_RADIUS);
    const angle = Math.atan2(rawDy, rawDx);
    const dx = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
    const dy = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;

    // Normalize with slight deadzone
    const normX = Math.abs(dx) < 5 ? 0 : dx / PAD_MAX_RADIUS;
    // Dragging UP (negative dy) accelerates (+throttleY); dragging DOWN brakes (-throttleY)
    const normY = Math.abs(dy) < 8 ? 0 : -dy / PAD_MAX_RADIUS;

    updateKnobVisual(dx, dy, true);
    engineRef.current?.setTouchInput({
      active: true,
      moveX: normX,
      throttleY: normY,
    });
  };

  const handleSteerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    steerPointerIdRef.current = null;
    updateKnobVisual(0, 0, false);
    engineRef.current?.setTouchInput({
      active: false,
      moveX: 0,
      throttleY: 0,
    });
  };

  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== null) return;
    e.preventDefault();
    firePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (fireBtnRef.current) {
      fireBtnRef.current.style.transform = 'scale(0.93)';
    }
    engineRef.current?.setTouchInput({ fire: true });
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    firePointerIdRef.current = null;
    if (fireBtnRef.current) {
      fireBtnRef.current.style.transform = 'scale(1)';
    }
    engineRef.current?.setTouchInput({ fire: false });
  };

  return (
    <div
      data-testid="mobile-controls"
      className="fixed inset-x-0 bottom-[58px] sm:bottom-[68px] z-20 pointer-events-none flex items-end justify-between px-2.5 pb-2.5 sm:px-6 sm:pb-4 touch-none"
    >
      {/* Left Half: Floating/Draggable Virtual Control Pad (X steer + Y gas/brake) */}
      <div
        role="application"
        aria-label="Sanal yön ve hız kontrol alanı"
        onPointerDown={handleSteerDown}
        onPointerMove={handleSteerMove}
        onPointerUp={handleSteerUp}
        onPointerCancel={handleSteerUp}
        className="pointer-events-auto relative w-32 h-32 sm:w-44 sm:h-44 flex items-center justify-center touch-none select-none"
      >
        <div
          ref={padRingRef}
          className="relative w-28 h-28 sm:w-36 sm:h-36 rounded-full border-2 border-white/35 bg-[#101828]/45 flex items-center justify-center shadow-[0_0_0_2px_rgba(0,0,0,0.35)]"
        >
          {/* Directional axis markers */}
          <span className="absolute top-1.5 text-[8px] sm:text-[9px] font-black tracking-wider text-[#facc15]/85">
            GAZ
          </span>
          <span className="absolute bottom-1.5 text-[8px] sm:text-[9px] font-black tracking-wider text-[#93c5fd]/85">
            FREN
          </span>
          <span className="absolute left-1.5 text-[11px] font-black text-white/60">
            ◀
          </span>
          <span className="absolute right-1.5 text-[11px] font-black text-white/60">
            ▶
          </span>

          {/* Draggable Knob */}
          <div
            ref={knobRef}
            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#facc15]/80 border-2 border-[#111318] shadow-md pointer-events-none will-change-transform"
          />
        </div>
      </div>

      {/* Right Side: Compact MOD A/B Toggle + Large ATEŞ Button */}
      <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none select-none">
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Füze Modunu Değiştir, şu an Mod ${missileMode}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.blur();
            onToggleMode();
          }}
          className={`px-2.5 py-1.5 rounded-md border-2 text-[11px] font-black tracking-wider uppercase whitespace-nowrap touch-none ${
            missileMode === 'A'
              ? 'bg-[#1e3a5f]/85 border-[#60a5fa] text-white'
              : 'bg-[#7c2d12]/85 border-[#fb923c] text-[#ffedd5]'
          }`}
        >
          MOD {missileMode}
        </button>

        <button
          ref={fireBtnRef}
          type="button"
          tabIndex={-1}
          aria-label="Ateş et"
          onPointerDown={handleFireDown}
          onPointerUp={handleFireUp}
          onPointerCancel={handleFireUp}
          className="w-20 h-20 sm:w-28 sm:h-28 rounded-full border-4 border-[#fde047] bg-[#dc2626]/85 text-white font-black text-sm sm:text-lg tracking-widest shadow-[0_4px_0_#7f1d1d] flex flex-col items-center justify-center touch-none select-none"
        >
          <span>ATEŞ</span>
          <span className="text-[9px] sm:text-[10px] font-bold text-[#fef08a] opacity-90">
            FÜZE
          </span>
        </button>
      </div>
    </div>
  );
};
