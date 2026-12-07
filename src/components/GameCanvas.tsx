import { useEffect, useRef } from 'react';
import type { GameFeedSnapshot } from '../data/types';
import type { PlaybackController } from '../engine/playbackController';
import { DISPLAY_H, DISPLAY_W, renderGameFrame } from '../renderer/courtRenderer';

interface GameCanvasProps {
  snapshot: GameFeedSnapshot;
  controller: PlaybackController;
  showShotChart: boolean;
  scanlines: boolean;
  isLive: boolean;
  watchedPlayerIds?: Set<string>;
  targetFps?: number;
  onFrameSync?: (playIndex: number, awayScore: number, homeScore: number) => void;
}

export function GameCanvas({
  snapshot,
  controller,
  showShotChart,
  scanlines,
  isLive,
  watchedPlayerIds,
  targetFps = 30,
  onFrameSync,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const optsRef = useRef({ showShotChart, isLive, snapshot, watchedPlayerIds, targetFps, onFrameSync });
  optsRef.current = { showShotChart, isLive, snapshot, watchedPlayerIds, targetFps, onFrameSync };

  // Trigger an immediate redraw if toggled while paused
  const dirtyRef = useRef(true);
  dirtyRef.current = true;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;
    let lastReportedPlay = -999;
    let tabHidden = document.hidden;

    const onVisibility = () => {
      tabHidden = document.hidden;
      if (!tabHidden) {
        lastDraw = 0;
        dirtyRef.current = true;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (tabHidden) return;

      const frameMs = 1000 / Math.max(10, optsRef.current.targetFps);
      const elapsedMs = lastDraw === 0 ? frameMs : now - lastDraw;
      if (elapsedMs < frameMs - 1 && !dirtyRef.current) return;

      const status = controller.getStatus();
      // Skip redundant redraws when paused and nothing changed
      if (!status.playing && !dirtyRef.current) return;

      lastDraw = now;
      dirtyRef.current = false;

      const dt = Math.min(0.08, Math.max(0.001, elapsedMs / 1000));
      controller.tick(dt);

      const {
        showShotChart: sc,
        isLive: live,
        snapshot: snap,
        watchedPlayerIds: watched,
        onFrameSync: sync,
      } = optsRef.current;
      renderGameFrame(ctx, snap, controller.choreographer.state, {
        showShotChart: sc,
        isLive: live,
        watchedPlayerIds: watched,
      });

      const idx = controller.choreographer.getCurrentPlayIndex();
      if (idx !== lastReportedPlay) {
        lastReportedPlay = idx;
        sync?.(
          idx,
          controller.choreographer.state.awayScore,
          controller.choreographer.state.homeScore
        );
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [controller]);

  return (
    <div className={`crt-screen ${scanlines ? 'crt-scanlines' : ''}`}>
      <canvas
        ref={canvasRef}
        width={DISPLAY_W}
        height={DISPLAY_H}
        className="pixel-canvas"
        aria-label={`8-bit broadcast of ${snapshot.away.name} at ${snapshot.home.name}`}
      />
      {scanlines && <div className="crt-vignette" aria-hidden="true" />}
    </div>
  );
}
