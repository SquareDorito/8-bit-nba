import { describe, expect, it } from 'vitest';
import { isPlayerWatched, toggleWatchlistPlayer, type WatchlistEntry } from '../watchlist';

describe('watchlist', () => {
  it('toggles players and matches by ID or normalized name across games', () => {
    let list: WatchlistEntry[] = [];
    list = toggleWatchlistPlayer(list, { id: 'lal-1', name: 'Luka Doncic', jersey: '77', teamAbbr: 'LAL' });
    expect(list).toHaveLength(1);
    expect(isPlayerWatched(list, 'lal-1')).toBe(true);
    expect(isPlayerWatched(list, 'espn-9999', 'Luka Doncic')).toBe(true);
    expect(isPlayerWatched(list, 'bos-3', 'Jayson Tatum')).toBe(false);

    // Toggling again removes player cleanly
    list = toggleWatchlistPlayer(list, { id: 'espn-9999', name: 'Luka Doncic' });
    expect(list).toHaveLength(0);
  });
});
