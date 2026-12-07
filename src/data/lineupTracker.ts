import type { GameFeedSnapshot, NormalizedPlay, RosterPlayer } from './types';

export interface ActiveLineups {
  away: RosterPlayer[];
  home: RosterPlayer[];
}

function createPlaceholder(teamId: string, index: number): RosterPlayer {
  const positions = ['PG', 'SG', 'SF', 'PF', 'C'];
  const jerseys = ['1', '3', '7', '21', '34'];
  return {
    id: `${teamId}-sim-${index}`,
    shortName: `${positions[index % 5]} #${jerseys[index % 5]}`,
    displayName: `Player ${index + 1}`,
    jersey: jerseys[index % 5],
    position: positions[index % 5],
    starter: true,
    active: true,
    teamId,
    stats: { min: '0', pts: '0', reb: '0', ast: '0', fg: '0-0', fg3: '0-0' },
  };
}

function getInitialFive(roster: RosterPlayer[] | undefined, teamId: string): RosterPlayer[] {
  const list = roster ?? [];
  const starters = list.filter((p) => p.starter);
  const picked: RosterPlayer[] = [...starters.slice(0, 5)];
  for (const p of list) {
    if (picked.length >= 5) break;
    if (!picked.some((x) => x.id === p.id)) picked.push(p);
  }
  while (picked.length < 5) {
    picked.push(createPlaceholder(teamId, picked.length));
  }
  return picked;
}

/**
 * Deterministically computes the exact 5-on-5 on-court players at a given play index
 * by starting from starters and applying all substitution events up to `playIndex`.
 */
export function computeLineupsAtPlay(
  snapshot: GameFeedSnapshot,
  playIndex: number
): ActiveLineups {
  const awayFive = getInitialFive(snapshot.rosters[snapshot.away.id], snapshot.away.id);
  const homeFive = getInitialFive(snapshot.rosters[snapshot.home.id], snapshot.home.id);

  const clampedEnd = Math.min(Math.max(playIndex, -1), snapshot.plays.length - 1);

  const applySub = (five: RosterPlayer[], play: NormalizedPlay) => {
    const enteringId = play.actorId;
    const exitingId = play.secondaryActorId;
    if (!enteringId) return;
    const entering = snapshot.playerById[enteringId];
    if (!entering) return;

    const alreadyIdx = five.findIndex((p) => p.id === enteringId);
    if (alreadyIdx >= 0) return;

    if (exitingId) {
      const exitIdx = five.findIndex((p) => p.id === exitingId);
      if (exitIdx >= 0) {
        five[exitIdx] = entering;
        return;
      }
    }
    five[five.length - 1] = entering;
  };

  const ensureActorOnCourt = (five: RosterPlayer[], playerId: string | undefined, teamId: string) => {
    if (!playerId) return;
    const player = snapshot.playerById[playerId];
    if (!player || player.teamId !== teamId) return;
    if (five.some((p) => p.id === playerId)) return;
    // Replace same position if possible, else last slot
    const posIdx = five.findIndex((p) => p.position === player.position);
    five[posIdx >= 0 ? posIdx : five.length - 1] = player;
  };

  for (let i = 0; i <= clampedEnd; i++) {
    const play = snapshot.plays[i];
    if (play.kind === 'substitution') {
      if (play.teamId === snapshot.away.id) applySub(awayFive, play);
      else if (play.teamId === snapshot.home.id) applySub(homeFive, play);
    } else if (i === clampedEnd) {
      // Make sure the active participants of the current play are visibly on court
      ensureActorOnCourt(awayFive, play.actorId, snapshot.away.id);
      ensureActorOnCourt(homeFive, play.actorId, snapshot.home.id);
      ensureActorOnCourt(awayFive, play.secondaryActorId, snapshot.away.id);
      ensureActorOnCourt(homeFive, play.secondaryActorId, snapshot.home.id);
    }
  }

  return { away: awayFive, home: homeFive };
}
