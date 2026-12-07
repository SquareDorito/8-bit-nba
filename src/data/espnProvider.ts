import type {
  CourtPoint,
  GameFeedSnapshot,
  GamePhase,
  GameSummaryCard,
  NormalizedPlay,
  PlayKind,
  RosterPlayer,
  TeamMeta,
  WinProbPoint,
} from './types';

const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';

function shouldUseEdgeProxy(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((import.meta as unknown as { env?: { PROD?: boolean } })?.env?.PROD)
  );
}

async function fetchJsonWithEdgeFallback(proxyUrl: string, directUrl: string): Promise<unknown> {
  if (shouldUseEdgeProxy()) {
    try {
      const proxyRes = await fetch(proxyUrl);
      if (proxyRes.ok) {
        return await proxyRes.json();
      }
    } catch {
      // Fall through to direct ESPN fetch if proxy is unavailable (e.g. local vite preview)
    }
  }
  const directRes = await fetch(directUrl);
  if (!directRes.ok) {
    throw new Error(`ESPN request failed (${directRes.status})`);
  }
  return await directRes.json();
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const scoreboardCache = new Map<string, CacheEntry<GameSummaryCard[]>>();
const scoreboardInFlight = new Map<string, Promise<GameSummaryCard[]>>();
const snapshotCache = new Map<string, CacheEntry<GameFeedSnapshot>>();
const snapshotInFlight = new Map<string, Promise<GameFeedSnapshot>>();

export function clearFeedCache(): void {
  scoreboardCache.clear();
  scoreboardInFlight.clear();
  snapshotCache.clear();
  snapshotInFlight.clear();
}

export function formatDateParam(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function normalizeHex(raw?: string, fallback = '#2563eb'): string {
  if (!raw) return fallback;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return `#${cleaned.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      '#' +
      cleaned
        .split('')
        .map((c) => c + c)
        .join('')
        .toLowerCase()
    );
  }
  return fallback;
}

function hexLuminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function colorDistance(hexA: string, hexB: string): number {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const dr = ((a >> 16) & 255) - ((b >> 16) & 255);
  const dg = ((a >> 8) & 255) - ((b >> 8) & 255);
  const db = (a & 255) - (b & 255);
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Ensures the two teams' 8-bit jersey primary colors never visually clash on court.
 */
export function resolveTeamColors(
  away: TeamMeta,
  home: TeamMeta
): { awayColor: string; awayAlt: string; homeColor: string; homeAlt: string } {
  let awayColor = normalizeHex(away.color, '#e11d48');
  const awayAlt = normalizeHex(away.altColor, '#f8fafc');
  let homeColor = normalizeHex(home.color, '#2563eb');
  let homeAlt = normalizeHex(home.altColor, '#f8fafc');

  // Avoid near-black primary blending into dark court outline
  if (hexLuminance(awayColor) < 0.08 && hexLuminance(awayAlt) > 0.15) {
    awayColor = awayAlt;
  }
  if (hexLuminance(homeColor) < 0.08 && hexLuminance(homeAlt) > 0.15) {
    homeColor = homeAlt;
  }

  // If the two primaries are too similar, shift home to its alternate or classic home white
  if (colorDistance(awayColor, homeColor) < 75) {
    if (colorDistance(awayColor, homeAlt) >= 90 && hexLuminance(homeAlt) > 0.12) {
      const tmp = homeColor;
      homeColor = homeAlt;
      homeAlt = tmp;
    } else {
      homeColor = '#f1f5f9';
      homeAlt = normalizeHex(home.color, '#1d4ed8');
    }
  }

  return { awayColor, awayAlt, homeColor, homeAlt };
}

export function parseClockToSeconds(clock: string): number {
  if (!clock) return 0;
  const trimmed = clock.trim();
  if (trimmed.includes(':')) {
    const [mStr, sStr] = trimmed.split(':');
    const mins = parseFloat(mStr) || 0;
    const secs = parseFloat(sStr) || 0;
    return mins * 60 + secs;
  }
  return parseFloat(trimmed) || 0;
}

export function isValidHalfCourtCoord(coord?: { x?: number; y?: number } | null): coord is CourtPoint {
  if (!coord || typeof coord.x !== 'number' || typeof coord.y !== 'number') return false;
  if (!Number.isFinite(coord.x) || !Number.isFinite(coord.y)) return false;
  // ESPN uses ~ -214748340 as a sentinel for non-spatial plays
  return coord.x >= -5 && coord.x <= 55 && coord.y >= -10 && coord.y <= 90;
}

/**
 * Determines which basket a team attacks in a given period.
 * Convention: Home attacks Left in Q1–Q2, Right in Q3+; Away attacks opposite.
 */
export function getAttackingSide(isHome: boolean, period: number): 'left' | 'right' {
  const firstHalf = period <= 2;
  if (isHome) return firstHalf ? 'left' : 'right';
  return firstHalf ? 'right' : 'left';
}

/**
 * Maps ESPN half-court coordinates (x: 0..50 sideline-to-sideline with rim at 25;
 * y: distance from rim toward midcourt, rim at 0, baseline ~ -4, midcourt ~ 41.75)
 * into NBA full-court feet (x: 0..94 left-to-right, y: 0..50 top-to-bottom).
 */
export function mapHalfCourtToFullCourt(
  half: CourtPoint,
  attackingSide: 'left' | 'right'
): CourtPoint {
  const clampedX = Math.max(0.5, Math.min(49.5, half.x));
  const clampedY = Math.max(-4, Math.min(84, half.y));

  if (attackingSide === 'left') {
    return {
      x: Math.max(1.5, Math.min(92.5, 5.25 + clampedY)),
      y: Math.max(1.5, Math.min(48.5, 50 - clampedX)),
    };
  }
  return {
    x: Math.max(1.5, Math.min(92.5, 88.75 - clampedY)),
    y: Math.max(1.5, Math.min(48.5, clampedX)),
  };
}

export function classifyPlayKind(raw: {
  typeText: string;
  text: string;
  shootingPlay: boolean;
  scoringPlay: boolean;
  scoreValue: number;
}): PlayKind {
  const typeL = raw.typeText.toLowerCase();
  const textL = raw.text.toLowerCase();

  if (typeL.includes('jumpball') || textL.includes(' vs. ')) return 'jumpball';
  if (typeL.includes('substitution') || textL.includes('enters the game')) return 'substitution';
  if (typeL.includes('timeout')) return 'timeout';
  if (typeL.includes('end period') || typeL.includes('end game') || textL.startsWith('end of ')) {
    return 'period_end';
  }
  if (typeL.includes('free throw') || textL.includes('free throw')) return 'free_throw';
  if (textL.includes('blocks ')) return 'block';
  if (textL.includes('steals)')) return 'steal';
  if (typeL.includes('turnover') || textL.includes('turnover')) return 'turnover';
  if (typeL.includes('offensive rebound') || textL.includes('offensive rebound')) return 'rebound_off';
  if (typeL.includes('defensive rebound') || textL.includes('defensive rebound') || typeL.includes('rebound')) {
    return 'rebound_def';
  }
  if (typeL.includes('foul') || textL.includes('foul')) return 'foul';
  if (typeL.includes('alley oop') || textL.includes('alley oop')) return 'alley_oop';
  if (typeL.includes('dunk') || textL.includes('dunk')) return 'dunk';
  if (typeL.includes('layup') || textL.includes('layup') || typeL.includes('tip shot')) return 'layup';

  if (raw.shootingPlay || raw.scoringPlay) {
    if (raw.scoreValue === 3 || textL.includes('three point')) return 'shot_3';
    return 'shot_2';
  }

  return 'other';
}

function synthesizeCoord(kind: PlayKind, attackingSide: 'left' | 'right'): CourtPoint | undefined {
  if (kind === 'jumpball') return { x: 47, y: 25 };
  if (kind === 'free_throw') {
    return attackingSide === 'left' ? { x: 19, y: 25 } : { x: 75, y: 25 };
  }
  return undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseTeamMeta(comp: any, isHome: boolean): TeamMeta {
  const team = comp?.team ?? {};
  const linescores = Array.isArray(comp?.linescores)
    ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
      comp.linescores.map((ls: any) => String(ls?.displayValue ?? ls?.value ?? '0'))
    : [];
  const record =
    Array.isArray(comp?.records) && comp.records[0]?.summary
      ? comp.records[0].summary
      : Array.isArray(comp?.record) && comp.record[0]?.summary
        ? comp.record[0].summary
        : undefined;

  return {
    id: String(comp?.id ?? team?.id ?? (isHome ? 'home' : 'away')),
    abbr: String(team?.abbreviation ?? (isHome ? 'HME' : 'AWY')),
    name: String(team?.displayName ?? team?.name ?? (isHome ? 'Home' : 'Away')),
    shortName: String(team?.shortDisplayName ?? team?.name ?? (isHome ? 'Home' : 'Away')),
    color: normalizeHex(team?.color, isHome ? '#2563eb' : '#e11d48'),
    altColor: normalizeHex(team?.alternateColor, '#f8fafc'),
    isHome,
    score: parseInt(String(comp?.score ?? '0'), 10) || 0,
    record,
    linescores,
  };
}

export async function fetchScoreboard(
  dateYYYYMMDD?: string,
  options?: { bypassCache?: boolean }
): Promise<GameSummaryCard[]> {
  const todayKey = formatDateParam(new Date());
  const cacheKey = dateYYYYMMDD || todayKey;
  const now = Date.now();

  if (!options?.bypassCache) {
    const cached = scoreboardCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const pending = scoreboardInFlight.get(cacheKey);
    if (pending) return pending;
  }

  const run = (async () => {
    const query = dateYYYYMMDD ? `?dates=${encodeURIComponent(dateYYYYMMDD)}` : '';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = await fetchJsonWithEdgeFallback(
      `/api/scoreboard${query}`,
      `${ESPN_BASE}/scoreboard${query}`
    );
    const events = Array.isArray(data?.events) ? data.events : [];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cards: GameSummaryCard[] = events.map((ev: any): GameSummaryCard => {
      const comp = ev?.competitions?.[0] ?? {};
      const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const homeRaw = competitors.find((c: any) => c.homeAway === 'home') ?? competitors[0];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const awayRaw = competitors.find((c: any) => c.homeAway === 'away') ?? competitors[1];

      const home = parseTeamMeta(homeRaw, true);
      const away = parseTeamMeta(awayRaw, false);
      const colors = resolveTeamColors(away, home);
      away.color = colors.awayColor;
      away.altColor = colors.awayAlt;
      home.color = colors.homeColor;
      home.altColor = colors.homeAlt;

      const status = comp?.status ?? ev?.status ?? {};
      const state = (status?.type?.state ?? 'pre') as GamePhase;

      return {
        id: String(ev?.id),
        date: String(ev?.date ?? ''),
        phase: state,
        statusText: String(status?.type?.description ?? 'Scheduled'),
        shortDetail: String(status?.type?.shortDetail ?? status?.type?.detail ?? ''),
        period: Number(status?.period ?? 0),
        clock: String(status?.displayClock ?? '12:00'),
        away,
        home,
        venue: comp?.venue?.fullName ? String(comp.venue.fullName) : undefined,
      };
    });

    // Past-date or all-final scoreboards rarely change; today's live slate refreshes every 15s
    const allFinal = cards.length > 0 && cards.every((c) => c.phase === 'post');
    const isPastDate = cacheKey < todayKey;
    const ttlMs = isPastDate || allFinal ? 15 * 60 * 1000 : 15 * 1000;
    scoreboardCache.set(cacheKey, { value: cards, expiresAt: Date.now() + ttlMs });
    return cards;
  })();

  scoreboardInFlight.set(cacheKey, run);
  try {
    return await run;
  } finally {
    scoreboardInFlight.delete(cacheKey);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeEspnSummary(eventId: string, data: any): GameFeedSnapshot {
  const comp = data?.header?.competitions?.[0] ?? {};
  const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const homeRaw = competitors.find((c: any) => c.homeAway === 'home') ?? competitors[0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const awayRaw = competitors.find((c: any) => c.homeAway === 'away') ?? competitors[1];

  const home = parseTeamMeta(homeRaw, true);
  const away = parseTeamMeta(awayRaw, false);

  // Enrich colors from boxscore if header omitted them
  const boxPlayers = Array.isArray(data?.boxscore?.players) ? data.boxscore.players : [];
  for (const bp of boxPlayers) {
    const tid = String(bp?.team?.id ?? '');
    if (tid === home.id && bp?.team?.color) {
      home.color = normalizeHex(bp.team.color, home.color);
      home.altColor = normalizeHex(bp.team.alternateColor, home.altColor);
    }
    if (tid === away.id && bp?.team?.color) {
      away.color = normalizeHex(bp.team.color, away.color);
      away.altColor = normalizeHex(bp.team.alternateColor, away.altColor);
    }
  }

  const colors = resolveTeamColors(away, home);
  away.color = colors.awayColor;
  away.altColor = colors.awayAlt;
  home.color = colors.homeColor;
  home.altColor = colors.homeAlt;

  const rosters: Record<string, RosterPlayer[]> = {
    [away.id]: [],
    [home.id]: [],
  };
  const playerById: Record<string, RosterPlayer> = {};

  for (const bp of boxPlayers) {
    const tid = String(bp?.team?.id ?? '');
    const statBlock = Array.isArray(bp?.statistics) ? bp.statistics[0] : null;
    const labels: string[] = Array.isArray(statBlock?.labels) ? statBlock.labels : [];
    const athletes = Array.isArray(statBlock?.athletes) ? statBlock.athletes : [];

    const idxMin = labels.indexOf('MIN');
    const idxPts = labels.indexOf('PTS');
    const idxReb = labels.indexOf('REB');
    const idxAst = labels.indexOf('AST');
    const idxFg = labels.indexOf('FG');
    const idx3pt = labels.indexOf('3PT');

    for (const entry of athletes) {
      const ath = entry?.athlete ?? {};
      const pid = String(ath?.id ?? '');
      if (!pid) continue;
      const statsArr: string[] = Array.isArray(entry?.stats) ? entry.stats : [];
      const player: RosterPlayer = {
        id: pid,
        shortName: String(ath?.shortName ?? ath?.displayName ?? `#${ath?.jersey ?? '?'}`),
        displayName: String(ath?.displayName ?? ath?.shortName ?? 'Player'),
        jersey: String(ath?.jersey ?? '0'),
        position: String(ath?.position?.abbreviation ?? 'F'),
        starter: Boolean(entry?.starter),
        active: Boolean(entry?.active),
        teamId: tid,
        stats: {
          min: idxMin >= 0 ? statsArr[idxMin] ?? '0' : '0',
          pts: idxPts >= 0 ? statsArr[idxPts] ?? '0' : '0',
          reb: idxReb >= 0 ? statsArr[idxReb] ?? '0' : '0',
          ast: idxAst >= 0 ? statsArr[idxAst] ?? '0' : '0',
          fg: idxFg >= 0 ? statsArr[idxFg] ?? '0-0' : '0-0',
          fg3: idx3pt >= 0 ? statsArr[idx3pt] ?? '0-0' : '0-0',
        },
      };
      if (!rosters[tid]) rosters[tid] = [];
      rosters[tid].push(player);
      playerById[pid] = player;
    }
  }

  const rawPlays = Array.isArray(data?.plays) ? data.plays : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const plays: NormalizedPlay[] = rawPlays.map((p: any, index: number): NormalizedPlay => {
    const period = Number(p?.period?.number ?? 1);
    const clock = String(p?.clock?.displayValue ?? '12:00');
    const typeText = String(p?.type?.text ?? '');
    const text = String(p?.text ?? '').replace(/\s+/g, ' ').trim();
    const shootingPlay = Boolean(p?.shootingPlay);
    const scoringPlay = Boolean(p?.scoringPlay);
    const scoreValue = Number(p?.scoreValue ?? 0);

    const kind = classifyPlayKind({ typeText, text, shootingPlay, scoringPlay, scoreValue });
    const teamId = String(p?.team?.id ?? home.id);
    const isHome = teamId === home.id;

    // For defensive rebounds / steals / blocks, determine offensive frame carefully
    let attackingTeamIsHome = isHome;
    if (kind === 'rebound_def') {
      // Defensive rebound occurs under the OPPONENT's attacking basket
      attackingTeamIsHome = !isHome;
    }
    const attackingSide = getAttackingSide(attackingTeamIsHome, period);

    const participants = Array.isArray(p?.participants) ? p.participants : [];
    const actorId = participants[0]?.athlete?.id ? String(participants[0].athlete.id) : undefined;
    const secondaryActorId = participants[1]?.athlete?.id
      ? String(participants[1].athlete.id)
      : undefined;

    const validCoord = isValidHalfCourtCoord(p?.coordinate);
    const halfCourtCoord = validCoord ? { x: p.coordinate.x, y: p.coordinate.y } : undefined;
    const fullCourtCoord = halfCourtCoord
      ? mapHalfCourtToFullCourt(halfCourtCoord, attackingSide)
      : synthesizeCoord(kind, attackingSide);

    const made =
      scoringPlay ||
      (kind === 'free_throw' && text.toLowerCase().includes('makes')) ||
      (shootingPlay && text.toLowerCase().includes('makes'));

    return {
      id: String(p?.id ?? `play-${index}`),
      sequence: Number(p?.sequenceNumber ?? index),
      period,
      clock,
      clockSeconds: parseClockToSeconds(clock),
      kind,
      teamId,
      made,
      shootingPlay,
      points: made ? scoreValue || (kind === 'shot_3' ? 3 : kind === 'free_throw' ? 1 : 2) : 0,
      homeScore: Number(p?.homeScore ?? 0),
      awayScore: Number(p?.awayScore ?? 0),
      text,
      actorId,
      secondaryActorId,
      halfCourtCoord,
      fullCourtCoord,
      attackingSide,
    };
  });

  const winProbability: WinProbPoint[] = Array.isArray(data?.winprobability)
    ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data.winprobability.map((wp: any) => ({
        playId: String(wp?.playId ?? ''),
        homeWinPct: Number(wp?.homeWinPercentage ?? 0.5),
      }))
    : [];

  const status = comp?.status ?? {};
  const phase = (status?.type?.state ?? (plays.length > 0 ? 'post' : 'pre')) as GamePhase;
  const lastPlay = plays[plays.length - 1];

  return {
    id: eventId,
    isDemo: false,
    phase,
    statusText: String(status?.type?.description ?? 'Scheduled'),
    shortDetail: String(status?.type?.shortDetail ?? status?.type?.detail ?? ''),
    period: Number(status?.period ?? lastPlay?.period ?? 1),
    clock: String(status?.displayClock ?? lastPlay?.clock ?? '12:00'),
    venue: data?.gameInfo?.venue?.fullName ? String(data.gameInfo.venue.fullName) : undefined,
    away,
    home,
    rosters,
    playerById,
    plays,
    winProbability,
    lastUpdated: Date.now(),
  };
}

export async function fetchGameSnapshot(
  eventId: string,
  options?: { bypassCache?: boolean }
): Promise<GameFeedSnapshot> {
  const now = Date.now();
  if (!options?.bypassCache) {
    const cached = snapshotCache.get(eventId);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    const pending = snapshotInFlight.get(eventId);
    if (pending) return pending;
  }

  const run = (async () => {
    const encodedId = encodeURIComponent(eventId);
    const data = await fetchJsonWithEdgeFallback(
      `/api/game?event=${encodedId}`,
      `${ESPN_BASE}/summary?event=${encodedId}`
    );
    const snap = normalizeEspnSummary(eventId, data);

    // Final games never change -> cache permanently in session; live games cache 5s; pregame 15s
    const ttlMs =
      snap.phase === 'post'
        ? Number.POSITIVE_INFINITY
        : snap.phase === 'in'
          ? 5000
          : 15000;
    snapshotCache.set(eventId, {
      value: snap,
      expiresAt: ttlMs === Number.POSITIVE_INFINITY ? Number.POSITIVE_INFINITY : Date.now() + ttlMs,
    });
    return snap;
  })();

  snapshotInFlight.set(eventId, run);
  try {
    return await run;
  } finally {
    snapshotInFlight.delete(eventId);
  }
}
