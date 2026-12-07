import { describe, expect, it } from 'vitest';
import { createDemoSnapshot } from '../../data/demoGame';
import { GameChoreographer, type SoundCue } from '../choreographer';
import { PlaybackController } from '../playbackController';

describe('GameChoreographer & PlaybackController', () => {
  it('plays through every play in Demo #999000 without NaN coordinates or stuck states', () => {
    const snap = createDemoSnapshot();
    const cues: SoundCue[] = [];
    const ctrl = new PlaybackController(snap, {
      mode: 'replay',
      speed: 2,
      loopDemo: false,
      onSound: (c) => cues.push(c),
    });

    // Simulate ~90 seconds at 30fps steps (fast enough to finish all 53 demo plays at 2x)
    for (let frame = 0; frame < 3600; frame++) {
      ctrl.tick(1 / 30);
      const st = ctrl.choreographer.state;
      for (const p of st.players) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
        expect(Number.isFinite(p.z)).toBe(true);
      }
      expect(Number.isFinite(st.ball.x)).toBe(true);
      expect(Number.isFinite(st.ball.y)).toBe(true);
      expect(Number.isFinite(st.ball.z)).toBe(true);
    }

    const finalStatus = ctrl.getStatus();
    expect(finalStatus.playIndex).toBe(snap.plays.length - 1);
    expect(ctrl.choreographer.state.homeScore).toBe(snap.home.score);
    expect(ctrl.choreographer.state.awayScore).toBe(snap.away.score);
    expect(ctrl.choreographer.state.shotMarkers.length).toBeGreaterThan(20);
    expect(cues).toContain('swish');
    expect(cues).toContain('dunk');
    expect(cues).toContain('block');
    expect(cues).toContain('steal');
    expect(cues).toContain('buzzer');
  });

  it('reconstructs scores and shot markers cleanly when jumping/scrubbing', () => {
    const snap = createDemoSnapshot();
    const chor = new GameChoreographer(snap);
    const mid = Math.floor(snap.plays.length / 2);

    chor.jumpToPlay(mid);
    expect(chor.state.homeScore).toBe(snap.plays[mid].homeScore);
    expect(chor.state.awayScore).toBe(snap.plays[mid].awayScore);
    expect(chor.state.players).toHaveLength(10);

    chor.jumpToPlay(0);
    expect(chor.state.homeScore).toBe(snap.plays[0].homeScore);
  });

  it('fires star_alert chime when a watched favorite player checks in or scores', () => {
    const snap = createDemoSnapshot();
    const cues: SoundCue[] = [];
    const chor = new GameChoreographer(snap, (c) => cues.push(c));
    chor.setWatchlistChecker((pid) => pid === 'bos-6' || pid === 'bos-3');

    // Trigger Tatum (bos-3) scoring play (#1)
    chor.triggerPlay(1);
    for (let i = 0; i < 90; i++) chor.step(1 / 30);
    expect(cues).toContain('star_alert');

    // Trigger Pritchard (bos-6) substitution check-in
    cues.length = 0;
    const subIdx = snap.plays.findIndex((p) => p.kind === 'substitution' && p.actorId === 'bos-6');
    expect(subIdx).toBeGreaterThan(0);
    chor.triggerPlay(subIdx);
    expect(cues).toContain('star_alert');
  });
});
