export interface WatchlistEntry {
  id: string;
  name: string;
  jersey?: string;
  teamAbbr?: string;
}

const STORAGE_KEY = 'hoopbit_watchlist_v1';

export function normalizePlayerKey(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function loadWatchlist(): WatchlistEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is WatchlistEntry =>
        Boolean(x) && typeof x.id === 'string' && typeof x.name === 'string'
    );
  } catch {
    return [];
  }
}

export function saveWatchlist(entries: WatchlistEntry[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function isPlayerWatched(
  watchlist: WatchlistEntry[],
  playerId: string,
  playerName?: string
): boolean {
  const norm = playerName ? normalizePlayerKey(playerName) : '';
  return watchlist.some(
    (w) => w.id === playerId || (norm.length > 2 && normalizePlayerKey(w.name) === norm)
  );
}

export function toggleWatchlistPlayer(
  watchlist: WatchlistEntry[],
  player: WatchlistEntry
): WatchlistEntry[] {
  const exists = isPlayerWatched(watchlist, player.id, player.name);
  const next = exists
    ? watchlist.filter(
        (w) =>
          w.id !== player.id &&
          normalizePlayerKey(w.name) !== normalizePlayerKey(player.name)
      )
    : [...watchlist, player];
  saveWatchlist(next);
  return next;
}
