import React, { useEffect, useRef } from 'react';
import { GameEngine } from '../game/GameEngine';
import { HudState } from '../types/game';

interface GameCanvasProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
  onHudUpdate: (hud: HudState) => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = React.memo(
  ({ engineRef, onHudUpdate }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const hudCallbackRef = useRef(onHudUpdate);

    useEffect(() => {
      hudCallbackRef.current = onHudUpdate;
    }, [onHudUpdate]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const engine = new GameEngine(container, (hud) => {
        hudCallbackRef.current(hud);
      });
      engineRef.current = engine;

      const handleResize = () => {
        if (!container) return;
        engine.resize(container.clientWidth, container.clientHeight);
      };

      const resizeObserver = new ResizeObserver(() => {
        handleResize();
      });
      resizeObserver.observe(container);
      window.addEventListener('resize', handleResize);
      window.addEventListener('orientationchange', handleResize);

      return () => {
        resizeObserver.disconnect();
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('orientationchange', handleResize);
        engine.dispose();
        if (engineRef.current === engine) {
          engineRef.current = null;
        }
      };
    }, [engineRef]);

    return (
      <div
        ref={containerRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 w-full h-full overflow-hidden touch-none"
      />
    );
  }
);

GameCanvas.displayName = 'GameCanvas';
