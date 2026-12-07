export type GamePhase = 'pre' | 'in' | 'post';

export interface TeamMeta {
  id: string;
  abbr: string;
  name: string;
  shortName: string;
  color: string;
  altColor: string;
  isHome: boolean;
  score: number;
  record?: string;
  linescores: string[];
}

export interface RosterPlayer {
  id: string;
  shortName: string;
  displayName: string;
  jersey: string;
  position: string;
  starter: boolean;
  active: boolean;
  teamId: string;
  stats: {
    min: string;
    pts: string;
    reb: string;
    ast: string;
    fg: string;
    fg3: string;
  };
}

export type PlayKind =
  | 'jumpball'
  | 'shot_2'
  | 'shot_3'
  | 'dunk'
  | 'alley_oop'
  | 'layup'
  | 'free_throw'
  | 'rebound_def'
  | 'rebound_off'
  | 'turnover'
  | 'steal'
  | 'block'
  | 'foul'
  | 'substitution'
  | 'timeout'
  | 'period_end'
  | 'other';

export interface CourtPoint {
  x: number;
  y: number;
}

export interface NormalizedPlay {
  id: string;
  sequence: number;
  period: number;
  clock: string;
  clockSeconds: number;
  kind: PlayKind;
  teamId: string;
  made: boolean;
  shootingPlay: boolean;
  points: number;
  homeScore: number;
  awayScore: number;
  text: string;
  actorId?: string;
  secondaryActorId?: string;
  halfCourtCoord?: CourtPoint;
  fullCourtCoord?: CourtPoint;
  attackingSide: 'left' | 'right';
}

export interface WinProbPoint {
  playId: string;
  homeWinPct: number;
}

export interface GameSummaryCard {
  id: string;
  date: string;
  phase: GamePhase;
  statusText: string;
  shortDetail: string;
  period: number;
  clock: string;
  away: TeamMeta;
  home: TeamMeta;
  venue?: string;
  isDemo?: boolean;
}

export interface GameFeedSnapshot {
  id: string;
  isDemo: boolean;
  phase: GamePhase;
  statusText: string;
  shortDetail: string;
  period: number;
  clock: string;
  venue?: string;
  away: TeamMeta;
  home: TeamMeta;
  rosters: Record<string, RosterPlayer[]>;
  playerById: Record<string, RosterPlayer>;
  plays: NormalizedPlay[];
  winProbability: WinProbPoint[];
  lastUpdated: number;
}
