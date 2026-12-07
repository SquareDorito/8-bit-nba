import { describe, expect, it } from 'vitest';
import { createDemoSnapshot } from '../../data/demoGame';
import { computeFunStatsAtPlay } from '../funStats';

describe('funStats', () => {
  it('computes shooting splits, dunks, steals, blocks, lead changes, and hot players', () => {
    const snap = createDemoSnapshot();
    const stats = computeFunStatsAtPlay(snap, snap.plays.length - 1);

    expect(stats.away.fgm).toBeGreaterThan(10);
    expect(stats.home.fgm).toBeGreaterThan(10);
    expect(stats.away.fg3m).toBeGreaterThan(4);
    expect(stats.home.fg3m).toBeGreaterThan(4);
    expect(stats.away.dunks + stats.home.dunks).toBeGreaterThanOrEqual(6);
    expect(stats.away.alleyOops + stats.home.alleyOops).toBeGreaterThanOrEqual(2);
    expect(stats.away.blocks + stats.home.blocks).toBe(2);
    expect(stats.away.steals + stats.home.steals).toBe(2);
    expect(stats.leadChanges).toBeGreaterThan(0);
    expect(stats.ties).toBeGreaterThan(0);
    expect(stats.topScorers.length).toBeGreaterThan(0);
    expect(stats.topScorers[0].pts).toBeGreaterThan(5);

    // Quarter linescore sums cleanly to the final score
    expect(stats.quarters).toHaveLength(4);
    const awaySum = stats.quarters.reduce((acc, q) => acc + q.away, 0);
    const homeSum = stats.quarters.reduce((acc, q) => acc + q.home, 0);
    expect(awaySum).toBe(snap.away.score);
    expect(homeSum).toBe(snap.home.score);
    expect(stats.fouls.period).toBe(4);
  });

  it('returns clean empty stats before play 0', () => {
    const snap = createDemoSnapshot();
    const stats = computeFunStatsAtPlay(snap, -1);
    expect(stats.away.fga).toBe(0);
    expect(stats.home.fga).toBe(0);
    expect(stats.leadChanges).toBe(0);
    expect(stats.currentRun).toBeNull();
  });
});
