import { describe, expect, it } from 'vitest';
import { createDemoSnapshot } from '../demoGame';
import { computeLineupsAtPlay } from '../lineupTracker';

describe('lineupTracker', () => {
  it('seeds 5 starters per team and applies substitutions deterministically', () => {
    const snap = createDemoSnapshot();

    const startLineups = computeLineupsAtPlay(snap, 0);
    expect(startLineups.away).toHaveLength(5);
    expect(startLineups.home).toHaveLength(5);
    expect(startLineups.home.some((p) => p.id === 'bos-1')).toBe(true);
    expect(startLineups.home.some((p) => p.id === 'bos-6')).toBe(false);

    // Find the first BOS substitution (Pritchard bos-6 enters for White bos-1)
    const subIdx = snap.plays.findIndex(
      (p) => p.kind === 'substitution' && p.actorId === 'bos-6'
    );
    expect(subIdx).toBeGreaterThan(0);

    const afterSub = computeLineupsAtPlay(snap, subIdx);
    expect(afterSub.home.some((p) => p.id === 'bos-6')).toBe(true);
    expect(afterSub.home.some((p) => p.id === 'bos-1')).toBe(false);

    // Scrubbing back before sub restores starter cleanly
    const rewound = computeLineupsAtPlay(snap, subIdx - 1);
    expect(rewound.home.some((p) => p.id === 'bos-1')).toBe(true);
    expect(rewound.home.some((p) => p.id === 'bos-6')).toBe(false);
  });
});
