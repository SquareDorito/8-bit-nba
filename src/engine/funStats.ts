import type { GameFeedSnapshot } from '../data/types';

export interface TeamSplitStats {
  teamId: string;
  abbr: string;
  color: string;
  fgm: number;
  fga: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
  dunks: number;
  alleyOops: number;
  steals: number;
  blocks: number;
  rebounds: number;
  turnovers: number;
  biggestLead: number;
  pointsFrom3: number;
  pointsFrom2: number;
  pointsFromFT: number;
}

export interface HotPlayerStat {
  id: string;
  shortName: string;
  jersey: string;
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  pts: number;
  fgm: number;
  fga: number;
  fg3m: number;
  streak: number;
  maxStreak: number;
}

export interface ScoringRun {
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  teamPts: number;
  oppPts: number;
}

export interface QuarterLine {
  period: number;
  label: string;
  away: number;
  home: number;
}

export interface PeriodFoulState {
  period: number;
  awayFouls: number;
  homeFouls: number;
  awayInBonus: boolean;
  homeInBonus: boolean;
}

export interface LiveFunStats {
  away: TeamSplitStats;
  home: TeamSplitStats;
  leadChanges: number;
  ties: number;
  currentRun: ScoringRun | null;
  hotPlayers: HotPlayerStat[];
  topScorers: HotPlayerStat[];
  quarters: QuarterLine[];
  fouls: PeriodFoulState;
}

function emptyTeamStats(teamId: string, abbr: string, color: string): TeamSplitStats {
  return {
    teamId,
    abbr,
    color,
    fgm: 0,
    fga: 0,
    fg3m: 0,
    fg3a: 0,
    ftm: 0,
    fta: 0,
    dunks: 0,
    alleyOops: 0,
    steals: 0,
    blocks: 0,
    rebounds: 0,
    turnovers: 0,
    biggestLead: 0,
    pointsFrom3: 0,
    pointsFrom2: 0,
    pointsFromFT: 0,
  };
}

/**
 * Computes fun, live play-by-play derived stats up to `playIndex`
 * (works identically for Demo #999000, live ESPN games, and scrubbed replays).
 */
export function computeFunStatsAtPlay(
  snapshot: GameFeedSnapshot,
  playIndex: number
): LiveFunStats {
  const away = emptyTeamStats(snapshot.away.id, snapshot.away.abbr, snapshot.away.color);
  const home = emptyTeamStats(snapshot.home.id, snapshot.home.abbr, snapshot.home.color);
  const byTeam: Record<string, TeamSplitStats> = {
    [away.teamId]: away,
    [home.teamId]: home,
  };

  let leadChanges = 0;
  let ties = 0;
  let prevLeader: 'away' | 'home' | null = null;
  let prevScoreKey = '';

  const playerMap = new Map<string, HotPlayerStat>();
  const ensurePlayer = (playerId: string | undefined, fallbackTeamId: string): HotPlayerStat | null => {
    if (!playerId) return null;
    const existing = playerMap.get(playerId);
    if (existing) return existing;
    const pl = snapshot.playerById[playerId];
    const teamId = pl?.teamId ?? fallbackTeamId;
    const isHome = teamId === snapshot.home.id;
    const team = isHome ? snapshot.home : snapshot.away;
    const created: HotPlayerStat = {
      id: playerId,
      shortName: pl?.shortName ?? `#${pl?.jersey ?? '?'}`,
      jersey: pl?.jersey ?? '?',
      teamId,
      teamAbbr: team.abbr,
      teamColor: team.color,
      pts: 0,
      fgm: 0,
      fga: 0,
      fg3m: 0,
      streak: 0,
      maxStreak: 0,
    };
    playerMap.set(playerId, created);
    return created;
  };

  const scoringEvents: Array<{ teamId: string; pts: number }> = [];
  const end = Math.min(snapshot.plays.length - 1, Math.max(-1, playIndex));

  // Track quarter-by-quarter cumulative score & current-period fouls
  const periodMaxEnd = new Map<number, { away: number; home: number }>();
  const foulsByPeriod = new Map<number, { away: number; home: number }>();
  let activePeriod = 1;

  for (let i = 0; i <= end; i++) {
    const p = snapshot.plays[i];
    activePeriod = p.period || activePeriod;
    const t = byTeam[p.teamId];
    const opp = p.teamId === home.teamId ? away : home;

    periodMaxEnd.set(activePeriod, { away: p.awayScore, home: p.homeScore });

    if (p.kind === 'foul') {
      const f = foulsByPeriod.get(activePeriod) ?? { away: 0, home: 0 };
      if (p.teamId === away.teamId) f.away += 1;
      else if (p.teamId === home.teamId) f.home += 1;
      foulsByPeriod.set(activePeriod, f);
    }

    if (t) {
      if (p.kind === 'free_throw') {
        t.fta += 1;
        if (p.made) {
          t.ftm += 1;
          t.pointsFromFT += 1;
        }
      } else if (
        p.kind === 'shot_2' ||
        p.kind === 'shot_3' ||
        p.kind === 'dunk' ||
        p.kind === 'alley_oop' ||
        p.kind === 'layup' ||
        p.kind === 'block'
      ) {
        t.fga += 1;
        if (p.kind === 'shot_3') t.fg3a += 1;
        if (p.kind === 'block') {
          opp.blocks += 1;
        }
        if (p.made) {
          t.fgm += 1;
          if (p.kind === 'shot_3') {
            t.fg3m += 1;
            t.pointsFrom3 += 3;
          } else {
            t.pointsFrom2 += 2;
          }
          if (p.kind === 'dunk') t.dunks += 1;
          if (p.kind === 'alley_oop') {
            t.dunks += 1;
            t.alleyOops += 1;
          }
        }
      } else if (p.kind === 'rebound_def' || p.kind === 'rebound_off') {
        t.rebounds += 1;
      } else if (p.kind === 'steal') {
        t.turnovers += 1;
        opp.steals += 1;
      } else if (p.kind === 'turnover') {
        t.turnovers += 1;
      }
    }

    // Player live scoring & hot-hand streaks
    if (p.actorId) {
      const ps = ensurePlayer(p.actorId, p.teamId);
      if (ps) {
        if (p.kind === 'free_throw') {
          if (p.made) ps.pts += 1;
        } else if (p.shootingPlay) {
          ps.fga += 1;
          if (p.made) {
            ps.fgm += 1;
            ps.pts += p.points;
            if (p.kind === 'shot_3') ps.fg3m += 1;
            ps.streak += 1;
            ps.maxStreak = Math.max(ps.maxStreak, ps.streak);
          } else {
            ps.streak = 0;
          }
        }
      }
    }

    if (p.made && p.points > 0) {
      scoringEvents.push({ teamId: p.teamId, pts: p.points });
    }

    // Track biggest lead, lead changes, and ties
    const diff = p.homeScore - p.awayScore;
    if (diff > 0) home.biggestLead = Math.max(home.biggestLead, diff);
    if (diff < 0) away.biggestLead = Math.max(away.biggestLead, -diff);

    const scoreKey = `${p.awayScore}-${p.homeScore}`;
    if (scoreKey !== prevScoreKey && (p.awayScore > 0 || p.homeScore > 0)) {
      prevScoreKey = scoreKey;
      if (diff === 0) {
        ties += 1;
      } else {
        const curLeader = diff > 0 ? 'home' : 'away';
        if (prevLeader && prevLeader !== curLeader) {
          leadChanges += 1;
        }
        prevLeader = curLeader;
      }
    }
  }

  // Compute current notable scoring run (looking back over recent scoring events)
  let currentRun: ScoringRun | null = null;
  if (scoringEvents.length > 0) {
    const runTeamId = scoringEvents[scoringEvents.length - 1].teamId;
    let teamPts = 0;
    let oppPts = 0;
    let bestMargin = 0;
    let bestTeamPts = 0;
    let bestOppPts = 0;

    // Walk backward up to 10 scoring events to find strongest active run (allowing at most 1 opp bucket)
    for (let i = scoringEvents.length - 1; i >= Math.max(0, scoringEvents.length - 10); i--) {
      const ev = scoringEvents[i];
      if (ev.teamId === runTeamId) {
        teamPts += ev.pts;
      } else {
        oppPts += ev.pts;
        if (oppPts > 3) break;
      }
      const margin = teamPts - oppPts;
      if (teamPts >= 5 && margin >= bestMargin) {
        bestMargin = margin;
        bestTeamPts = teamPts;
        bestOppPts = oppPts;
      }
    }

    if (bestTeamPts >= 5) {
      const isHome = runTeamId === snapshot.home.id;
      const meta = isHome ? snapshot.home : snapshot.away;
      currentRun = {
        teamId: runTeamId,
        teamAbbr: meta.abbr,
        teamColor: meta.color,
        teamPts: bestTeamPts,
        oppPts: bestOppPts,
      };
    }
  }

  const allPlayers = Array.from(playerMap.values());
  const hotPlayers = allPlayers
    .filter((p) => p.streak >= 2 || p.maxStreak >= 3)
    .sort((a, b) => b.streak - a.streak || b.pts - a.pts)
    .slice(0, 4);

  const topScorers = allPlayers
    .filter((p) => p.pts > 0)
    .sort((a, b) => b.pts - a.pts || b.fgm - a.fgm)
    .slice(0, 5);

  // Build Q1..Q4 (+ OT if reached) linescore
  const maxPeriod = Math.max(4, activePeriod, snapshot.away.linescores.length, snapshot.home.linescores.length);
  const quarters: QuarterLine[] = [];
  let prevAwayCum = 0;
  let prevHomeCum = 0;

  for (let q = 1; q <= maxPeriod; q++) {
    const label = q <= 4 ? `Q${q}` : `OT${q - 4}`;
    const snapEnd = periodMaxEnd.get(q);
    if (snapEnd) {
      quarters.push({
        period: q,
        label,
        away: Math.max(0, snapEnd.away - prevAwayCum),
        home: Math.max(0, snapEnd.home - prevHomeCum),
      });
      prevAwayCum = snapEnd.away;
      prevHomeCum = snapEnd.home;
    } else if (q <= 4) {
      quarters.push({ period: q, label, away: 0, home: 0 });
    }
  }

  const curFouls = foulsByPeriod.get(activePeriod) ?? { away: 0, home: 0 };
  const bonusThreshold = activePeriod <= 4 ? 5 : 4;
  const fouls: PeriodFoulState = {
    period: activePeriod,
    awayFouls: curFouls.away,
    homeFouls: curFouls.home,
    // NBA rule: you are in the BONUS when your OPPONENT hits the foul threshold
    awayInBonus: curFouls.home >= bonusThreshold,
    homeInBonus: curFouls.away >= bonusThreshold,
  };

  return {
    away,
    home,
    leadChanges,
    ties,
    currentRun,
    hotPlayers,
    topScorers,
    quarters,
    fouls,
  };
}
