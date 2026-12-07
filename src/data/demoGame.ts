import { getAttackingSide, mapHalfCourtToFullCourt, parseClockToSeconds } from './espnProvider';
import type {
  GameFeedSnapshot,
  GameSummaryCard,
  NormalizedPlay,
  PlayKind,
  RosterPlayer,
  TeamMeta,
  WinProbPoint,
} from './types';

export const DEMO_GAME_ID = '999000';

const AWAY_TEAM: TeamMeta = {
  id: 'demo-lal',
  abbr: 'LAL',
  name: 'Los Angeles Lakers',
  shortName: 'Lakers',
  color: '#7c3aed',
  altColor: '#facc15',
  isHome: false,
  score: 114,
  record: '48-22',
  linescores: ['28', '30', '27', '29'],
};

const HOME_TEAM: TeamMeta = {
  id: 'demo-bos',
  abbr: 'BOS',
  name: 'Boston Celtics',
  shortName: 'Celtics',
  color: '#16a34a',
  altColor: '#f8fafc',
  isHome: true,
  score: 116,
  record: '52-18',
  linescores: ['29', '26', '31', '30'],
};

const DEMO_PLAYERS: RosterPlayer[] = [
  // Lakers
  { id: 'lal-1', shortName: 'L. Doncic', displayName: 'Luka Doncic', jersey: '77', position: 'PG', starter: true, active: true, teamId: 'demo-lal', stats: { min: '37', pts: '34', reb: '9', ast: '11', fg: '12-23', fg3: '5-11' } },
  { id: 'lal-2', shortName: 'A. Reaves', displayName: 'Austin Reaves', jersey: '15', position: 'SG', starter: true, active: true, teamId: 'demo-lal', stats: { min: '34', pts: '21', reb: '4', ast: '5', fg: '8-15', fg3: '3-7' } },
  { id: 'lal-3', shortName: 'L. James', displayName: 'LeBron James', jersey: '23', position: 'SF', starter: true, active: true, teamId: 'demo-lal', stats: { min: '36', pts: '27', reb: '8', ast: '7', fg: '11-19', fg3: '2-5' } },
  { id: 'lal-4', shortName: 'R. Hachimura', displayName: 'Rui Hachimura', jersey: '28', position: 'PF', starter: true, active: true, teamId: 'demo-lal', stats: { min: '30', pts: '14', reb: '6', ast: '1', fg: '6-11', fg3: '2-4' } },
  { id: 'lal-5', shortName: 'J. Hayes', displayName: 'Jaxson Hayes', jersey: '11', position: 'C', starter: true, active: true, teamId: 'demo-lal', stats: { min: '26', pts: '10', reb: '9', ast: '1', fg: '5-6', fg3: '0-0' } },
  { id: 'lal-6', shortName: 'G. Vincent', displayName: 'Gabe Vincent', jersey: '7', position: 'PG', starter: false, active: false, teamId: 'demo-lal', stats: { min: '18', pts: '8', reb: '2', ast: '3', fg: '3-6', fg3: '2-4' } },
  // Celtics
  { id: 'bos-1', shortName: 'D. White', displayName: 'Derrick White', jersey: '9', position: 'PG', starter: true, active: true, teamId: 'demo-bos', stats: { min: '35', pts: '19', reb: '5', ast: '7', fg: '7-14', fg3: '4-9' } },
  { id: 'bos-2', shortName: 'J. Brown', displayName: 'Jaylen Brown', jersey: '7', position: 'SG', starter: true, active: true, teamId: 'demo-bos', stats: { min: '37', pts: '29', reb: '6', ast: '4', fg: '11-21', fg3: '3-7' } },
  { id: 'bos-3', shortName: 'J. Tatum', displayName: 'Jayson Tatum', jersey: '0', position: 'SF', starter: true, active: true, teamId: 'demo-bos', stats: { min: '38', pts: '35', reb: '10', ast: '6', fg: '13-24', fg3: '5-10' } },
  { id: 'bos-4', shortName: 'K. Porzingis', displayName: 'Kristaps Porzingis', jersey: '8', position: 'PF', starter: true, active: true, teamId: 'demo-bos', stats: { min: '31', pts: '18', reb: '8', ast: '2', fg: '7-13', fg3: '3-6' } },
  { id: 'bos-5', shortName: 'A. Horford', displayName: 'Al Horford', jersey: '42', position: 'C', starter: true, active: true, teamId: 'demo-bos', stats: { min: '28', pts: '9', reb: '7', ast: '3', fg: '3-6', fg3: '3-5' } },
  { id: 'bos-6', shortName: 'P. Pritchard', displayName: 'Payton Pritchard', jersey: '11', position: 'PG', starter: false, active: false, teamId: 'demo-bos', stats: { min: '21', pts: '6', reb: '3', ast: '4', fg: '2-5', fg3: '2-5' } },
];

interface RawDemoPlay {
  p: number;
  c: string;
  k: PlayKind;
  t: 'demo-lal' | 'demo-bos';
  m: boolean;
  pts: number;
  a?: string;
  b?: string;
  x?: number;
  y?: number;
  txt: string;
}

const SCRIPT: RawDemoPlay[] = [
  // Q1 tipoff & fireworks
  { p: 1, c: '12:00', k: 'jumpball', t: 'demo-bos', m: false, pts: 0, a: 'bos-4', b: 'lal-5', txt: 'Kristaps Porzingis vs. Jaxson Hayes (Jayson Tatum gains possession)' },
  { p: 1, c: '11:42', k: 'shot_3', t: 'demo-bos', m: true, pts: 3, a: 'bos-3', b: 'bos-1', x: 8, y: 21, txt: 'Jayson Tatum makes 26-foot step-back three pointer (Derrick White assists)' },
  { p: 1, c: '11:19', k: 'alley_oop', t: 'demo-lal', m: true, pts: 2, a: 'lal-5', b: 'lal-1', x: 25, y: 1, txt: 'Jaxson Hayes makes 1-foot alley oop dunk (Luka Doncic assists)' },
  { p: 1, c: '10:55', k: 'shot_2', t: 'demo-bos', m: false, pts: 0, a: 'bos-2', x: 35, y: 14, txt: 'Jaylen Brown misses 17-foot pullup jumper' },
  { p: 1, c: '10:52', k: 'rebound_def', t: 'demo-lal', m: false, pts: 0, a: 'lal-3', x: 26, y: 4, txt: 'LeBron James defensive rebound' },
  { p: 1, c: '10:36', k: 'dunk', t: 'demo-lal', m: true, pts: 2, a: 'lal-3', b: 'lal-1', x: 24, y: 1, txt: 'LeBron James makes 1-foot running tomahawk dunk (Luka Doncic assists)' },
  { p: 1, c: '10:12', k: 'shot_3', t: 'demo-bos', m: true, pts: 3, a: 'bos-1', b: 'bos-3', x: 48, y: 3, txt: 'Derrick White makes 23-foot corner three pointer (Jayson Tatum assists)' },
  { p: 1, c: '9:48', k: 'block', t: 'demo-lal', m: false, pts: 0, a: 'lal-2', b: 'bos-4', x: 27, y: 3, txt: "Kristaps Porzingis blocks Austin Reaves's 3-foot driving layup" },
  { p: 1, c: '9:44', k: 'rebound_def', t: 'demo-bos', m: false, pts: 0, a: 'bos-5', x: 23, y: 5, txt: 'Al Horford defensive rebound' },
  { p: 1, c: '9:24', k: 'dunk', t: 'demo-bos', m: true, pts: 2, a: 'bos-2', b: 'bos-5', x: 25, y: 1, txt: 'Jaylen Brown makes 1-foot driving dunk (Al Horford assists)' },
  { p: 1, c: '8:58', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-1', x: 20, y: 26, txt: 'Luka Doncic makes 27-foot step back three pointer' },
  { p: 1, c: '8:35', k: 'steal', t: 'demo-bos', m: false, pts: 0, a: 'bos-1', b: 'lal-2', x: 38, y: 24, txt: 'Derrick White bad pass turnover (Austin Reaves steals)' },
  { p: 1, c: '8:29', k: 'layup', t: 'demo-lal', m: true, pts: 2, a: 'lal-2', b: 'lal-3', x: 26, y: 2, txt: 'Austin Reaves makes 2-foot fast break finger roll layup (LeBron James assists)' },
  { p: 1, c: '8:02', k: 'shot_3', t: 'demo-bos', m: true, pts: 3, a: 'bos-4', b: 'bos-1', x: 25, y: 27, txt: 'Kristaps Porzingis makes 27-foot three pointer (Derrick White assists)' },
  { p: 1, c: '7:39', k: 'shot_2', t: 'demo-lal', m: true, pts: 2, a: 'lal-4', b: 'lal-1', x: 13, y: 10, txt: 'Rui Hachimura makes 15-foot fadeaway jumper (Luka Doncic assists)' },
  { p: 1, c: '7:18', k: 'foul', t: 'demo-lal', m: false, pts: 0, a: 'lal-5', b: 'bos-3', x: 24, y: 4, txt: 'Jaxson Hayes shooting foul on Jayson Tatum' },
  { p: 1, c: '7:18', k: 'free_throw', t: 'demo-bos', m: true, pts: 1, a: 'bos-3', txt: 'Jayson Tatum makes free throw 1 of 2' },
  { p: 1, c: '7:18', k: 'free_throw', t: 'demo-bos', m: true, pts: 1, a: 'bos-3', txt: 'Jayson Tatum makes free throw 2 of 2' },
  { p: 1, c: '7:18', k: 'substitution', t: 'demo-bos', m: false, pts: 0, a: 'bos-6', b: 'bos-1', txt: 'Payton Pritchard enters the game for Derrick White' },
  { p: 1, c: '7:18', k: 'substitution', t: 'demo-lal', m: false, pts: 0, a: 'lal-6', b: 'lal-2', txt: 'Gabe Vincent enters the game for Austin Reaves' },

  // Q2 heated shootout
  { p: 2, c: '5:40', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-6', b: 'lal-1', x: 3, y: 3, txt: 'Gabe Vincent makes 23-foot left corner three pointer (Luka Doncic assists)' },
  { p: 2, c: '5:16', k: 'shot_3', t: 'demo-bos', m: true, pts: 3, a: 'bos-6', b: 'bos-3', x: 43, y: 18, txt: 'Payton Pritchard makes 25-foot deep three pointer (Jayson Tatum assists)' },
  { p: 2, c: '4:51', k: 'shot_2', t: 'demo-lal', m: true, pts: 2, a: 'lal-1', x: 29, y: 11, txt: 'Luka Doncic makes 12-foot floating jump shot' },
  { p: 2, c: '4:28', k: 'alley_oop', t: 'demo-bos', m: true, pts: 2, a: 'bos-4', b: 'bos-2', x: 25, y: 1, txt: 'Kristaps Porzingis makes 1-foot alley oop dunk (Jaylen Brown assists)' },
  { p: 2, c: '4:05', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-3', b: 'lal-1', x: 11, y: 21, txt: 'LeBron James makes 25-foot pullup three pointer (Luka Doncic assists)' },
  { p: 2, c: '3:44', k: 'timeout', t: 'demo-bos', m: false, pts: 0, txt: 'Boston full timeout' },
  { p: 2, c: '3:44', k: 'substitution', t: 'demo-bos', m: false, pts: 0, a: 'bos-1', b: 'bos-6', txt: 'Derrick White enters the game for Payton Pritchard' },
  { p: 2, c: '3:44', k: 'substitution', t: 'demo-lal', m: false, pts: 0, a: 'lal-2', b: 'lal-6', txt: 'Austin Reaves enters the game for Gabe Vincent' },
  { p: 2, c: '3:26', k: 'shot_2', t: 'demo-bos', m: true, pts: 2, a: 'bos-3', b: 'bos-1', x: 16, y: 12, txt: 'Jayson Tatum makes 15-foot turnaround fadeaway jumper (Derrick White assists)' },
  { p: 2, c: '3:01', k: 'shot_3', t: 'demo-lal', m: false, pts: 0, a: 'lal-4', x: 47, y: 4, txt: 'Rui Hachimura misses 23-foot three point jumper' },
  { p: 2, c: '2:58', k: 'rebound_off', t: 'demo-lal', m: false, pts: 0, a: 'lal-5', x: 27, y: 3, txt: 'Jaxson Hayes offensive rebound' },
  { p: 2, c: '2:56', k: 'dunk', t: 'demo-lal', m: true, pts: 2, a: 'lal-5', x: 25, y: 1, txt: 'Jaxson Hayes makes 1-foot putback dunk' },

  // Q3 switching sides (BOS attacks right, LAL attacks left)
  { p: 3, c: '8:15', k: 'shot_3', t: 'demo-bos', m: true, pts: 3, a: 'bos-5', b: 'bos-3', x: 46, y: 4, txt: 'Al Horford makes 23-foot corner three pointer (Jayson Tatum assists)' },
  { p: 3, c: '7:49', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-1', x: 34, y: 23, txt: 'Luka Doncic makes 25-foot step back three pointer' },
  { p: 3, c: '7:22', k: 'steal', t: 'demo-bos', m: false, pts: 0, a: 'bos-2', b: 'lal-3', x: 17, y: 22, txt: 'Jaylen Brown lost ball turnover (LeBron James steals)' },
  { p: 3, c: '7:16', k: 'dunk', t: 'demo-lal', m: true, pts: 2, a: 'lal-3', x: 25, y: 1, txt: 'LeBron James makes 1-foot fast break windmill dunk' },
  { p: 3, c: '6:52', k: 'shot_3', t: 'demo-bos', m: true, pts: 3, a: 'bos-2', b: 'bos-1', x: 9, y: 20, txt: 'Jaylen Brown makes 25-foot pullup three pointer (Derrick White assists)' },
  { p: 3, c: '6:28', k: 'shot_2', t: 'demo-lal', m: true, pts: 2, a: 'lal-2', b: 'lal-3', x: 33, y: 9, txt: 'Austin Reaves makes 12-foot pullup jumper (LeBron James assists)' },
  { p: 3, c: '6:01', k: 'block', t: 'demo-bos', m: false, pts: 0, a: 'bos-3', b: 'lal-3', x: 24, y: 3, txt: "LeBron James blocks Jayson Tatum's 3-foot driving layup" },
  { p: 3, c: '5:57', k: 'rebound_def', t: 'demo-lal', m: false, pts: 0, a: 'lal-1', x: 22, y: 6, txt: 'Luka Doncic defensive rebound' },
  { p: 3, c: '5:34', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-2', b: 'lal-1', x: 3, y: 3, txt: 'Austin Reaves makes 23-foot corner three pointer (Luka Doncic assists)' },

  // Q4 crunch time!
  { p: 4, c: '2:48', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-1', b: 'lal-3', x: 20, y: 25, txt: 'Luka Doncic makes 26-foot three pointer to give LAL the lead! (LeBron assists)' },
  { p: 4, c: '2:21', k: 'layup', t: 'demo-bos', m: true, pts: 2, a: 'bos-3', x: 26, y: 2, txt: 'Jayson Tatum answers with a 2-foot driving finger roll layup!' },
  { p: 4, c: '1:58', k: 'dunk', t: 'demo-bos', m: true, pts: 2, a: 'bos-2', b: 'bos-1', x: 24, y: 1, txt: 'Jaylen Brown makes 1-foot cutting dunk (Derrick White assists)' },
  { p: 4, c: '1:33', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-1', x: 14, y: 24, txt: 'Luka Doncic makes 27-foot clutch step back three pointer' },
  { p: 4, c: '1:08', k: 'shot_2', t: 'demo-bos', m: false, pts: 0, a: 'bos-4', x: 31, y: 14, txt: 'Kristaps Porzingis misses 16-foot turnaround jumper' },
  { p: 4, c: '1:04', k: 'rebound_def', t: 'demo-lal', m: false, pts: 0, a: 'lal-3', x: 25, y: 5, txt: 'LeBron James defensive rebound' },
  { p: 4, c: '42.4', k: 'layup', t: 'demo-lal', m: true, pts: 2, a: 'lal-3', b: 'lal-1', x: 24, y: 2, txt: 'LeBron James makes 2-foot driving layup to take the lead! (Luka Doncic assists)' },
  { p: 4, c: '38.0', k: 'timeout', t: 'demo-bos', m: false, pts: 0, txt: 'Boston full timeout — 38.0s left in Q4' },
  { p: 4, c: '18.5', k: 'shot_3', t: 'demo-bos', m: true, pts: 3, a: 'bos-3', b: 'bos-1', x: 39, y: 21, txt: 'Jayson Tatum makes 26-foot clutch three pointer! (Derrick White assists)' },
  { p: 4, c: '8.2', k: 'shot_3', t: 'demo-lal', m: true, pts: 3, a: 'lal-1', x: 25, y: 28, txt: 'Luka Doncic drills a 28-foot logo three to tie the game!!' },
  { p: 4, c: '0.4', k: 'shot_2', t: 'demo-bos', m: true, pts: 2, a: 'bos-3', b: 'bos-2', x: 12, y: 14, txt: 'BUZZER BEATER! Jayson Tatum hits the 19-foot fadeaway at the horn!' },
  { p: 4, c: '0:00', k: 'period_end', t: 'demo-bos', m: false, pts: 0, txt: 'End of 4th Quarter — Celtics win a classic!' },
];

export function createDemoSnapshot(): GameFeedSnapshot {
  // Start Q1 12:00 tip-off at 0-0 and jump scores realistically between condensed quarters
  let awayScore = 0;
  let homeScore = 0;
  let prevPeriod = 1;

  // Quarter-transition score jumps (leaving Q4 crunch time to land cleanly at 114-116)
  const quarterJumps: Record<number, { away: number; home: number }> = {
    2: { away: 26, home: 26 },
    3: { away: 24, home: 27 },
    4: { away: 22, home: 28 },
  };

  const plays: NormalizedPlay[] = [];
  const winProbability: WinProbPoint[] = [];

  SCRIPT.forEach((item, idx) => {
    if (item.p !== prevPeriod) {
      const jump = quarterJumps[item.p];
      if (jump) {
        awayScore += jump.away;
        homeScore += jump.home;
      }
      prevPeriod = item.p;
    }

    if (item.m) {
      if (item.t === 'demo-lal') awayScore += item.pts;
      else homeScore += item.pts;
    }

    const isHome = item.t === 'demo-bos';
    const attackingHome = item.k === 'rebound_def' ? !isHome : isHome;
    const attackingSide = getAttackingSide(attackingHome, item.p);

    const halfCourtCoord =
      typeof item.x === 'number' && typeof item.y === 'number'
        ? { x: item.x, y: item.y }
        : undefined;
    const fullCourtCoord = halfCourtCoord
      ? mapHalfCourtToFullCourt(halfCourtCoord, attackingSide)
      : item.k === 'jumpball'
        ? { x: 47, y: 25 }
        : item.k === 'free_throw'
          ? attackingSide === 'left'
            ? { x: 19, y: 25 }
            : { x: 75, y: 25 }
          : undefined;

    const id = `999000-${idx + 1}`;
    plays.push({
      id,
      sequence: idx + 1,
      period: item.p,
      clock: item.c,
      clockSeconds: parseClockToSeconds(item.c),
      kind: item.k,
      teamId: item.t,
      made: item.m,
      shootingPlay: ['shot_2', 'shot_3', 'dunk', 'alley_oop', 'layup', 'free_throw', 'block'].includes(
        item.k
      ),
      points: item.m ? item.pts : 0,
      homeScore,
      awayScore,
      text: item.txt,
      actorId: item.a,
      secondaryActorId: item.b,
      halfCourtCoord,
      fullCourtCoord,
      attackingSide,
    });

    const diff = homeScore - awayScore;
    const progress = idx / Math.max(1, SCRIPT.length - 1);
    const pct =
      idx === SCRIPT.length - 1
        ? 0.99
        : Math.max(0.08, Math.min(0.92, 0.5 + diff * (0.045 + progress * 0.06)));
    winProbability.push({ playId: id, homeWinPct: Number(pct.toFixed(3)) });
  });

  const rosters: Record<string, RosterPlayer[]> = {
    [AWAY_TEAM.id]: DEMO_PLAYERS.filter((p) => p.teamId === AWAY_TEAM.id),
    [HOME_TEAM.id]: DEMO_PLAYERS.filter((p) => p.teamId === HOME_TEAM.id),
  };
  const playerById: Record<string, RosterPlayer> = {};
  for (const pl of DEMO_PLAYERS) playerById[pl.id] = pl;

  return {
    id: DEMO_GAME_ID,
    isDemo: true,
    phase: 'post',
    statusText: 'ARCADE CLASSIC DEMO',
    shortDetail: 'CARTRIDGE #999000',
    period: 4,
    clock: '0:00',
    venue: 'TD Garden (8-Bit Edition)',
    away: { ...AWAY_TEAM },
    home: { ...HOME_TEAM },
    rosters,
    playerById,
    plays,
    winProbability,
    lastUpdated: Date.now(),
  };
}

export function getDemoGameCard(): GameSummaryCard {
  return {
    id: DEMO_GAME_ID,
    date: new Date().toISOString(),
    phase: 'in',
    statusText: 'DEMO CARTRIDGE',
    shortDetail: 'CLASSIC #999000',
    period: 4,
    clock: 'CLUTCH',
    away: { ...AWAY_TEAM },
    home: { ...HOME_TEAM },
    venue: 'TD Garden • Instant Replay Demo',
    isDemo: true,
  };
}
