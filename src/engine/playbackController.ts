import type { GameFeedSnapshot } from '../data/types';
import { GameChoreographer, type SoundCue } from './choreographer';

export type PlaybackMode = 'live' | 'replay';

export interface PlaybackStatus {
  mode: PlaybackMode;
  playing: boolean;
  speed: number;
  playIndex: number;
  totalPlays: number;
  queuedCount: number;
  loopDemo: boolean;
}

export class PlaybackController {
  public readonly choreographer: GameChoreographer;
  private snapshot: GameFeedSnapshot;
  private mode: PlaybackMode;
  private playing = true;
  private speed = 1;
  private loopDemo: boolean;
  private idleDelay = 0;

  constructor(
    snapshot: GameFeedSnapshot,
    options?: {
      mode?: PlaybackMode;
      speed?: number;
      loopDemo?: boolean;
      onSound?: (cue: SoundCue) => void;
    }
  ) {
    this.snapshot = snapshot;
    this.mode = options?.mode ?? (snapshot.phase === 'in' && !snapshot.isDemo ? 'live' : 'replay');
    this.speed = options?.speed ?? 1;
    this.loopDemo = options?.loopDemo ?? snapshot.isDemo;
    this.choreographer = new GameChoreographer(snapshot, options?.onSound);

    if (this.mode === 'live' && snapshot.plays.length > 0) {
      // Start 2 plays behind live tip so user sees immediate motion right when joining
      const startIdx = Math.max(0, snapshot.plays.length - 3);
      this.choreographer.jumpToPlay(startIdx - 1);
      this.choreographer.triggerPlay(startIdx);
    } else if (snapshot.plays.length > 0) {
      this.choreographer.jumpToPlay(-1);
      this.choreographer.triggerPlay(0);
    }
  }

  public getStatus(): PlaybackStatus {
    const idx = this.choreographer.getCurrentPlayIndex();
    const total = this.snapshot.plays.length;
    return {
      mode: this.mode,
      playing: this.playing,
      speed: this.speed,
      playIndex: idx,
      totalPlays: total,
      queuedCount: Math.max(0, total - 1 - idx),
      loopDemo: this.loopDemo,
    };
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
  }

  public setSpeed(speed: number): void {
    this.speed = Math.max(0.5, Math.min(4, speed));
  }

  public setMode(mode: PlaybackMode): void {
    this.mode = mode;
    if (mode === 'live' && this.snapshot.plays.length > 0) {
      const target = Math.max(0, this.snapshot.plays.length - 2);
      this.choreographer.jumpToPlay(target - 1);
      this.choreographer.triggerPlay(target);
      this.playing = true;
    }
  }

  public updateSnapshot(next: GameFeedSnapshot): void {
    const prevCount = this.snapshot.plays.length;
    const prevPhase = this.snapshot.phase;
    this.snapshot = next;
    this.choreographer.updateSnapshot(next);

    // Automatically switch into Live Mode the instant a watched pregame game tips off
    if (prevPhase === 'pre' && next.phase === 'in' && !next.isDemo) {
      this.mode = 'live';
      this.playing = true;
    }

    // If we joined pre-game and first plays just arrived, kick off play 0
    if (prevCount === 0 && next.plays.length > 0 && this.playing) {
      this.choreographer.triggerPlay(0);
    }
  }

  public scrubTo(playIndex: number): void {
    const clamped = Math.max(0, Math.min(playIndex, this.snapshot.plays.length - 1));
    if (this.snapshot.plays.length === 0) return;
    this.choreographer.jumpToPlay(clamped - 1);
    this.choreographer.triggerPlay(clamped);
  }

  public stepNext(): void {
    const nextIdx = this.choreographer.getCurrentPlayIndex() + 1;
    if (nextIdx < this.snapshot.plays.length) {
      this.choreographer.triggerPlay(nextIdx);
    }
  }

  public stepPrev(): void {
    const prevIdx = Math.max(0, this.choreographer.getCurrentPlayIndex() - 1);
    this.scrubTo(prevIdx);
  }

  /**
   * Called every animation frame (`dt` in wall-clock seconds).
   */
  public tick(dt: number): void {
    if (!this.playing) return;

    const status = this.getStatus();
    // In live mode, smoothly speed up slightly if multiple plays arrived in one ESPN poll burst
    const liveCatchup =
      this.mode === 'live' && status.queuedCount >= 3 ? Math.min(2.2, 1 + status.queuedCount * 0.22) : 1;

    const effectiveSpeed = this.mode === 'live' ? liveCatchup : this.speed;
    this.choreographer.step(dt * effectiveSpeed);

    if (!this.choreographer.isBusy()) {
      const nextIdx = this.choreographer.getCurrentPlayIndex() + 1;
      if (nextIdx < this.snapshot.plays.length) {
        this.idleDelay += dt * effectiveSpeed;
        if (this.idleDelay >= 0.22) {
          this.idleDelay = 0;
          this.choreographer.triggerPlay(nextIdx);
        }
      } else if (this.loopDemo && this.snapshot.plays.length > 0) {
        this.idleDelay += dt;
        if (this.idleDelay >= 2.2) {
          this.idleDelay = 0;
          this.choreographer.jumpToPlay(-1);
          this.choreographer.triggerPlay(0);
        }
      }
    } else {
      this.idleDelay = 0;
    }
  }
}
