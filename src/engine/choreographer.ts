import { computeLineupsAtPlay } from '../data/lineupTracker';
import type { CourtPoint, GameFeedSnapshot, NormalizedPlay, RosterPlayer } from '../data/types';
import {
  getDefensiveAnchor,
  getFreeThrowFormation,
  getOffensiveFormation,
  getRimForSide,
  getTipoffFormation,
  RIM_HEIGHT_FT,
} from './courtGeometry';

export type SpritePose =
  | 'idle'
  | 'run'
  | 'dribble'
  | 'shoot'
  | 'dunk'
  | 'defend'
  | 'celebrate';

export type SoundCue =
  | 'dribble'
  | 'pass'
  | 'shoot'
  | 'swish'
  | 'clank'
  | 'dunk'
  | 'block'
  | 'steal'
  | 'whistle'
  | 'buzzer'
  | 'crowd'
  | 'organ'
  | 'star_alert';

export interface CourtPlayerEntity {
  id: string;
  teamId: string;
  isHome: boolean;
  shortName: string;
  jersey: string;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  facing: -1 | 1;
  pose: SpritePose;
  hasBall: boolean;
  isHighlighted: boolean;
  onFire: boolean;
  animPhase: number;
}

export interface BallEntity {
  x: number;
  y: number;
  z: number;
  inFlight: boolean;
  holderId: string | null;
  flightStart: { x: number; y: number; z: number };
  flightEnd: { x: number; y: number; z: number };
  flightPeakZ: number;
  flightT: number;
  flightDuration: number;
  trail: Array<{ x: number; y: number; z: number }>;
}

export interface FloatingCallout {
  id: number;
  text: string;
  x: number;
  y: number;
  z: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface BannerState {
  title: string;
  subtitle: string;
  accentColor: string;
  timer: number;
  maxTimer: number;
}

export interface ShotMarker {
  x: number;
  y: number;
  made: boolean;
  isThree: boolean;
  teamId: string;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface NetRipple {
  left: number;
  right: number;
}

export interface SimulationState {
  players: CourtPlayerEntity[];
  ball: BallEntity;
  callouts: FloatingCallout[];
  particles: Particle[];
  banner: BannerState | null;
  netRipple: NetRipple;
  shakeTimer: number;
  crowdExcitement: number;
  possessionTeamId: string;
  attackingSide: 'left' | 'right';
  awayScore: number;
  homeScore: number;
  awayFouls: number;
  homeFouls: number;
  awayInBonus: boolean;
  homeInBonus: boolean;
  period: number;
  clock: string;
  lastPlayText: string;
  scoreFlash: { away: number; home: number };
  shotMarkers: ShotMarker[];
  elapsed: number;
}

interface ActiveScript {
  play: NormalizedPlay;
  phase: 'setup' | 'pass' | 'action' | 'flight' | 'result';
  phaseTime: number;
  totalDuration: number;
  shooterId: string;
  assisterId?: string;
  defenderId?: string;
  spot: CourtPoint;
  rim: CourtPoint;
  firedCue: Record<string, boolean>;
}

export class GameChoreographer {
  public state: SimulationState;
  private snapshot: GameFeedSnapshot;
  private currentPlayIndex = -1;
  private script: ActiveScript | null = null;
  private calloutSeq = 1;
  private soundListener?: (cue: SoundCue) => void;
  private isWatchedFn?: (playerId: string, name?: string) => boolean;
  private streaks: Record<string, number> = {};
  private dribbleAccum = 0;

  constructor(snapshot: GameFeedSnapshot, onSound?: (cue: SoundCue) => void) {
    this.snapshot = snapshot;
    this.soundListener = onSound;
    this.state = this.createInitialState(snapshot);
    this.syncLineups(-1);
  }

  public setSoundListener(onSound?: (cue: SoundCue) => void): void {
    this.soundListener = onSound;
  }

  public setWatchlistChecker(fn?: (playerId: string, name?: string) => boolean): void {
    this.isWatchedFn = fn;
  }

  private checkWatched(playerId?: string): boolean {
    if (!playerId || !this.isWatchedFn) return false;
    const pl = this.snapshot.playerById[playerId];
    return this.isWatchedFn(playerId, pl?.displayName ?? pl?.shortName);
  }

  private recomputePeriodFouls(playIndex: number): void {
    const end = Math.min(this.snapshot.plays.length - 1, Math.max(-1, playIndex));
    const curPeriod = end >= 0 ? this.snapshot.plays[end].period : 1;
    let awayF = 0;
    let homeF = 0;
    for (let i = 0; i <= end; i++) {
      const p = this.snapshot.plays[i];
      if (p.period !== curPeriod || p.kind !== 'foul') continue;
      if (p.teamId === this.snapshot.away.id) awayF += 1;
      else if (p.teamId === this.snapshot.home.id) homeF += 1;
    }
    const threshold = curPeriod <= 4 ? 5 : 4;
    this.state.awayFouls = awayF;
    this.state.homeFouls = homeF;
    this.state.awayInBonus = homeF >= threshold;
    this.state.homeInBonus = awayF >= threshold;
  }

  public updateSnapshot(next: GameFeedSnapshot): void {
    this.snapshot = next;
  }

  public getCurrentPlayIndex(): number {
    return this.currentPlayIndex;
  }

  public isBusy(): boolean {
    return this.script !== null;
  }

  private emitSound(cue: SoundCue): void {
    this.soundListener?.(cue);
  }

  private createInitialState(snap: GameFeedSnapshot): SimulationState {
    const first = snap.plays[0];
    return {
      players: [],
      ball: {
        x: 47,
        y: 25,
        z: 3,
        inFlight: false,
        holderId: null,
        flightStart: { x: 47, y: 25, z: 3 },
        flightEnd: { x: 47, y: 25, z: 3 },
        flightPeakZ: 8,
        flightT: 0,
        flightDuration: 0.6,
        trail: [],
      },
      callouts: [],
      particles: [],
      banner: null,
      netRipple: { left: 0, right: 0 },
      shakeTimer: 0,
      crowdExcitement: 0.15,
      possessionTeamId: snap.home.id,
      attackingSide: 'left',
      awayScore: first ? Math.max(0, first.awayScore - (first.teamId === snap.away.id ? first.points : 0)) : snap.away.score,
      homeScore: first ? Math.max(0, first.homeScore - (first.teamId === snap.home.id ? first.points : 0)) : snap.home.score,
      awayFouls: 0,
      homeFouls: 0,
      awayInBonus: false,
      homeInBonus: false,
      period: first?.period ?? snap.period ?? 1,
      clock: first?.clock ?? snap.clock ?? '12:00',
      lastPlayText: snap.isDemo ? 'CARTRIDGE #999000 READY — TIP-OFF!' : `${snap.away.abbr} @ ${snap.home.abbr}`,
      scoreFlash: { away: 0, home: 0 },
      shotMarkers: [],
      elapsed: 0,
    };
  }

  /**
   * Jumps immediately to a given play index (for scrubbing or live sync).
   */
  public jumpToPlay(playIndex: number): void {
    const clamped = Math.max(-1, Math.min(playIndex, this.snapshot.plays.length - 1));
    this.currentPlayIndex = clamped;
    this.script = null;
    this.streaks = {};
    this.state.callouts = [];
    this.state.particles = [];
    this.state.banner = null;
    this.state.ball.inFlight = false;
    this.state.ball.trail = [];

    // Rebuild shot markers and hot streaks up to clamped index
    this.state.shotMarkers = [];
    for (let i = 0; i <= clamped; i++) {
      const p = this.snapshot.plays[i];
      if (p.shootingPlay && p.kind !== 'free_throw' && p.fullCourtCoord) {
        const color = p.teamId === this.snapshot.home.id ? this.snapshot.home.color : this.snapshot.away.color;
        this.state.shotMarkers.push({
          x: p.fullCourtCoord.x,
          y: p.fullCourtCoord.y,
          made: p.made,
          isThree: p.kind === 'shot_3',
          teamId: p.teamId,
          color,
        });
      }
      if (p.actorId && p.shootingPlay && p.kind !== 'free_throw') {
        this.streaks[p.actorId] = p.made ? (this.streaks[p.actorId] ?? 0) + 1 : 0;
      }
    }

    this.syncLineups(clamped);
    this.recomputePeriodFouls(clamped);

    if (clamped >= 0) {
      const play = this.snapshot.plays[clamped];
      this.state.awayScore = play.awayScore;
      this.state.homeScore = play.homeScore;
      this.state.period = play.period;
      this.state.clock = play.clock;
      this.state.lastPlayText = play.text;
      this.state.possessionTeamId = play.teamId;
      this.state.attackingSide = play.attackingSide;
      this.positionFormation(play.teamId, play.attackingSide, true);
    } else {
      const first = this.snapshot.plays[0];
      this.state.awayScore = first ? Math.max(0, first.awayScore - (first.teamId === this.snapshot.away.id ? first.points : 0)) : 0;
      this.state.homeScore = first ? Math.max(0, first.homeScore - (first.teamId === this.snapshot.home.id ? first.points : 0)) : 0;
      this.state.period = first?.period ?? 1;
      this.state.clock = first?.clock ?? '12:00';
      this.state.lastPlayText = `${this.snapshot.away.abbr} @ ${this.snapshot.home.abbr} — READY`;
      const tip = getTipoffFormation();
      this.placeTeamAt(this.snapshot.away.id, tip.away, true);
      this.placeTeamAt(this.snapshot.home.id, tip.home, true);
      this.state.ball.x = 47;
      this.state.ball.y = 25;
      this.state.ball.z = 3;
      this.state.ball.holderId = null;
    }
  }

  /**
   * Begins animating a specific play index.
   */
  public triggerPlay(playIndex: number): void {
    if (playIndex < 0 || playIndex >= this.snapshot.plays.length) return;
    this.currentPlayIndex = playIndex;
    const play = this.snapshot.plays[playIndex];

    this.syncLineups(playIndex);
    this.recomputePeriodFouls(playIndex);
    this.state.period = play.period;
    this.state.clock = play.clock;
    this.state.lastPlayText = play.text;
    this.state.possessionTeamId = play.teamId;
    this.state.attackingSide = play.attackingSide;

    const rim = getRimForSide(play.attackingSide);
    const spot = play.fullCourtCoord ?? { x: play.attackingSide === 'left' ? 22 : 72, y: 25 };

    // Resolve shooter/actor & secondary actor on court
    const teamPlayers = this.state.players.filter((p) => p.teamId === play.teamId);
    const oppPlayers = this.state.players.filter((p) => p.teamId !== play.teamId);
    const actor =
      teamPlayers.find((p) => p.id === play.actorId) ??
      this.state.players.find((p) => p.id === play.actorId) ??
      teamPlayers[0];

    const secondarySame = teamPlayers.find((p) => p.id === play.secondaryActorId && p.id !== actor?.id);
    const secondaryOpp = oppPlayers.find((p) => p.id === play.secondaryActorId) ?? oppPlayers[0];

    for (const p of this.state.players) {
      p.isHighlighted = false;
      p.hasBall = false;
      p.onFire = (this.streaks[p.id] ?? 0) >= 3;
    }

    if (actor) actor.isHighlighted = true;

    // Set base tactical formation
    if (play.kind === 'jumpball') {
      const tip = getTipoffFormation();
      this.placeTeamAt(this.snapshot.away.id, tip.away, false);
      this.placeTeamAt(this.snapshot.home.id, tip.home, false);
    } else if (play.kind === 'free_throw') {
      const ft = getFreeThrowFormation(play.attackingSide);
      this.placeTeamAt(play.teamId, ft.offense, false);
      const otherTeam = play.teamId === this.snapshot.home.id ? this.snapshot.away.id : this.snapshot.home.id;
      this.placeTeamAt(otherTeam, ft.defense, false);
      if (actor) {
        actor.targetX = ft.shooter.x;
        actor.targetY = ft.shooter.y;
        actor.hasBall = true;
      }
    } else {
      this.positionFormation(play.teamId, play.attackingSide, false);
    }

    const totalDuration = this.getDurationForKind(play.kind);
    const hasPass =
      Boolean(secondarySame) &&
      ['shot_2', 'shot_3', 'dunk', 'alley_oop', 'layup'].includes(play.kind);

    if (hasPass && secondarySame) {
      secondarySame.hasBall = true;
      secondarySame.isHighlighted = true;
      this.state.ball.holderId = secondarySame.id;
      this.state.ball.inFlight = false;
    } else if (actor) {
      actor.hasBall = true;
      this.state.ball.holderId = actor.id;
      this.state.ball.inFlight = false;
    }

    // Move actor to exact play coordinate (clamped safely on court)
    if (actor && play.kind !== 'timeout' && play.kind !== 'substitution' && play.kind !== 'period_end') {
      actor.targetX = spot.x;
      actor.targetY = spot.y;
    }

    // Position primary defender near actor
    if (secondaryOpp && ['shot_2', 'shot_3', 'dunk', 'alley_oop', 'layup', 'block', 'steal', 'foul'].includes(play.kind)) {
      const defOffset = play.attackingSide === 'left' ? -3.2 : 3.2;
      secondaryOpp.targetX = Math.max(4, Math.min(90, spot.x + defOffset));
      secondaryOpp.targetY = Math.max(4, Math.min(46, spot.y + (spot.y > 25 ? -2 : 2)));
      if (play.kind === 'block' || play.kind === 'steal') {
        secondaryOpp.isHighlighted = true;
      }
    }

    this.script = {
      play,
      phase: hasPass ? 'pass' : 'setup',
      phaseTime: 0,
      totalDuration,
      shooterId: actor?.id ?? '',
      assisterId: hasPass ? secondarySame?.id : undefined,
      defenderId: secondaryOpp?.id,
      spot,
      rim,
      firedCue: {},
    };

    // Instant visual cues for non-shot plays
    if (play.kind === 'timeout') {
      this.emitSound('whistle');
      this.emitSound('organ');
      this.showBanner('TIMEOUT', play.text.slice(0, 38), '#facc15', 1.8);
    } else if (play.kind === 'period_end') {
      this.emitSound('buzzer');
      this.showBanner(`END OF Q${play.period}`, `${this.snapshot.away.abbr} ${play.awayScore} - ${this.snapshot.home.abbr} ${play.homeScore}`, '#fb923c', 2.4);
    } else if (play.kind === 'substitution') {
      const entering = play.actorId ? this.snapshot.playerById[play.actorId]?.shortName : 'SUB';
      const isFav = this.checkWatched(play.actorId);
      if (isFav) {
        this.emitSound('star_alert');
        this.spawnCallout(`★ ${entering} IN!`, 47, 45, 7, '#facc15', 1.8);
        this.showBanner('★ WATCHLIST CHECK-IN', `${entering} checks into the game!`, '#facc15', 1.9);
      } else {
        this.spawnCallout(`SUB IN: ${entering}`, 47, 47, 5, '#38bdf8', 1.3);
      }
    } else if (play.kind === 'foul') {
      this.emitSound('whistle');
      this.spawnCallout('FOUL!', spot.x, spot.y, 8, '#facc15', 1.1);
    }
  }

  private getDurationForKind(kind: NormalizedPlay['kind']): number {
    switch (kind) {
      case 'substitution':
        return 0.75;
      case 'rebound_def':
      case 'rebound_off':
        return 0.95;
      case 'foul':
        return 1.15;
      case 'timeout':
        return 1.7;
      case 'period_end':
        return 2.4;
      case 'free_throw':
        return 1.6;
      case 'steal':
      case 'turnover':
        return 1.5;
      case 'block':
        return 1.9;
      case 'alley_oop':
      case 'dunk':
        return 2.35;
      case 'shot_3':
        return 2.4;
      case 'shot_2':
      case 'layup':
        return 2.15;
      case 'jumpball':
        return 2.0;
      default:
        return 1.0;
    }
  }

  /**
   * Advances simulation by `dt` seconds (typically 1/60s * speedMultiplier).
   */
  public step(dt: number): void {
    const safeDt = Math.min(dt, 0.1);
    this.state.elapsed += safeDt;

    // Decay timers
    this.state.netRipple.left = Math.max(0, this.state.netRipple.left - safeDt * 1.9);
    this.state.netRipple.right = Math.max(0, this.state.netRipple.right - safeDt * 1.9);
    this.state.shakeTimer = Math.max(0, this.state.shakeTimer - safeDt);
    this.state.scoreFlash.away = Math.max(0, this.state.scoreFlash.away - safeDt * 1.4);
    this.state.scoreFlash.home = Math.max(0, this.state.scoreFlash.home - safeDt * 1.4);
    this.state.crowdExcitement = Math.max(0.12, this.state.crowdExcitement - safeDt * 0.22);

    if (this.state.banner) {
      this.state.banner.timer -= safeDt;
      if (this.state.banner.timer <= 0) this.state.banner = null;
    }

    // Update floating callouts
    for (const c of this.state.callouts) {
      c.life -= safeDt;
      c.z += safeDt * 4.5;
    }
    this.state.callouts = this.state.callouts.filter((c) => c.life > 0);

    // Update particles
    for (const pt of this.state.particles) {
      pt.life -= safeDt;
      pt.x += pt.vx * safeDt;
      pt.y += pt.vy * safeDt;
      pt.z = Math.max(0, pt.z + pt.vz * safeDt);
      pt.vz -= 28 * safeDt;
    }
    this.state.particles = this.state.particles.filter((p) => p.life > 0);

    // Update active play choreography
    if (this.script) {
      this.updateScript(safeDt);
    } else {
      this.updateAmbientIdle(safeDt);
    }

    // Move all 10 players smoothly toward their targets
    for (const p of this.state.players) {
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);
      const speed = p.isHighlighted ? 34 : 23;

      if (dist > 0.35) {
        const stepDist = Math.min(dist, speed * safeDt);
        p.x += (dx / dist) * stepDist;
        p.y += (dy / dist) * stepDist;
        p.facing = dx >= 0 ? 1 : -1;
        p.animPhase += safeDt * 12;
        if (p.pose !== 'shoot' && p.pose !== 'dunk' && p.pose !== 'celebrate') {
          p.pose = p.hasBall ? 'dribble' : 'run';
        }
      } else {
        if (p.pose === 'run') p.pose = p.hasBall ? 'dribble' : 'idle';
        p.animPhase += safeDt * 4;
      }

      // Gravity back to court floor for jumpers unless actively dunking
      if (p.z > 0 && p.pose !== 'dunk') {
        p.z = Math.max(0, p.z - safeDt * 16);
      }
    }

    // Update basketball flight or dribble attachment
    this.updateBall(safeDt);
  }

  private updateScript(dt: number): void {
    const sc = this.script;
    if (!sc) return;
    sc.phaseTime += dt;

    const shooter = this.state.players.find((p) => p.id === sc.shooterId);
    const assister = sc.assisterId
      ? this.state.players.find((p) => p.id === sc.assisterId)
      : undefined;
    const defender = sc.defenderId
      ? this.state.players.find((p) => p.id === sc.defenderId)
      : undefined;

    const kind = sc.play.kind;

    // Non-shooting quick plays
    if (
      kind === 'substitution' ||
      kind === 'timeout' ||
      kind === 'period_end' ||
      kind === 'foul' ||
      kind === 'other'
    ) {
      if (sc.phaseTime >= sc.totalDuration) {
        this.finishScript();
      }
      return;
    }

    if (kind === 'jumpball') {
      if (!sc.firedCue.tip) {
        sc.firedCue.tip = true;
        this.emitSound('whistle');
        this.launchBall({ x: 47, y: 25, z: 4 }, { x: 47, y: 25, z: 16 }, 18, 0.7);
      }
      if (sc.phaseTime > 0.7 && !sc.firedCue.won) {
        sc.firedCue.won = true;
        if (shooter) {
          shooter.z = 5;
          this.launchBall({ x: 47, y: 25, z: 13 }, { x: shooter.x, y: shooter.y, z: 4 }, 14, 0.45);
          shooter.hasBall = true;
          this.state.ball.holderId = shooter.id;
        }
      }
      if (sc.phaseTime >= sc.totalDuration) this.finishScript();
      return;
    }

    if (kind === 'rebound_def' || kind === 'rebound_off') {
      if (!sc.firedCue.reb) {
        sc.firedCue.reb = true;
        if (shooter) {
          shooter.z = 4.2;
          shooter.hasBall = true;
          this.state.ball.holderId = shooter.id;
          this.state.ball.inFlight = false;
          this.spawnCallout(kind === 'rebound_off' ? 'OFF REB' : 'REB', shooter.x, shooter.y, 7, '#cbd5e1', 0.9);
        }
      }
      if (sc.phaseTime >= sc.totalDuration) this.finishScript();
      return;
    }

    if (kind === 'steal' || kind === 'turnover') {
      if (!sc.firedCue.to && sc.phaseTime > 0.35) {
        sc.firedCue.to = true;
        if (kind === 'steal' && defender) {
          this.emitSound('steal');
          defender.targetX = sc.spot.x;
          defender.targetY = sc.spot.y;
          if (shooter) shooter.hasBall = false;
          defender.hasBall = true;
          this.state.ball.holderId = defender.id;
          this.spawnBurst(sc.spot.x, sc.spot.y, 4, '#38bdf8', 10);
          this.spawnCallout('STEAL!', sc.spot.x, sc.spot.y, 8, '#38bdf8', 1.15);
          this.showBanner('STEAL!', `${defender.shortName} picks the pocket!`, '#38bdf8', 1.3);
        } else {
          this.emitSound('whistle');
          this.spawnCallout('TURNOVER', sc.spot.x, sc.spot.y, 8, '#f87171', 1.1);
        }
      }
      if (sc.phaseTime >= sc.totalDuration) this.finishScript();
      return;
    }

    // PASS phase -> ACTION phase -> FLIGHT phase -> RESULT phase
    if (sc.phase === 'pass') {
      if (!sc.firedCue.pass && sc.phaseTime > 0.18 && assister && shooter) {
        sc.firedCue.pass = true;
        this.emitSound('pass');
        assister.hasBall = false;
        const isLob = kind === 'alley_oop';
        this.launchBall(
          { x: assister.x, y: assister.y, z: 4.5 },
          { x: sc.spot.x, y: sc.spot.y, z: isLob ? 9.5 : 4.5 },
          isLob ? 15 : 7,
          isLob ? 0.55 : 0.4
        );
      }
      if (sc.phaseTime >= 0.62) {
        sc.phase = 'action';
        sc.phaseTime = 0;
        if (shooter) {
          shooter.hasBall = true;
          this.state.ball.holderId = shooter.id;
        }
      }
      return;
    }

    if (sc.phase === 'setup') {
      const setupWait = kind === 'free_throw' ? 0.45 : 0.52;
      if (sc.phaseTime >= setupWait) {
        sc.phase = 'action';
        sc.phaseTime = 0;
      }
      return;
    }

    if (sc.phase === 'action') {
      if (!sc.firedCue.shoot && shooter) {
        sc.firedCue.shoot = true;
        shooter.facing = sc.rim.x >= shooter.x ? 1 : -1;

        if (kind === 'dunk' || kind === 'alley_oop') {
          shooter.pose = 'dunk';
          shooter.targetX = sc.rim.x + (sc.play.attackingSide === 'left' ? 1.8 : -1.8);
          shooter.targetY = sc.rim.y;
          shooter.z = 6.5;
          this.emitSound('shoot');
        } else {
          shooter.pose = 'shoot';
          shooter.z = kind === 'free_throw' ? 1.2 : 3.6;
          shooter.hasBall = false;
          this.state.ball.holderId = null;
          this.emitSound('shoot');

          if (kind === 'block' && defender) {
            defender.z = 5.5;
            defender.pose = 'defend';
            const midX = (shooter.x + sc.rim.x) * 0.5;
            const midY = (shooter.y + sc.rim.y) * 0.5;
            this.launchBall({ x: shooter.x, y: shooter.y, z: 7 }, { x: midX, y: midY, z: 9.5 }, 11, 0.3);
          } else {
            const dist = Math.hypot(sc.rim.x - shooter.x, sc.rim.y - shooter.y);
            const peak = Math.min(22, RIM_HEIGHT_FT + 4.5 + dist * 0.28);
            const flightDur = Math.max(0.45, Math.min(0.85, 0.36 + dist * 0.015));
            const missOffsetX = sc.play.made ? 0 : (Math.sin(sc.play.sequence * 7) > 0 ? 1.4 : -1.4);
            this.launchBall(
              { x: shooter.x, y: shooter.y, z: 7.5 },
              { x: sc.rim.x + missOffsetX, y: sc.rim.y, z: RIM_HEIGHT_FT },
              peak,
              flightDur
            );
          }
        }
      }

      const actionDur = kind === 'dunk' || kind === 'alley_oop' ? 0.42 : kind === 'block' ? 0.34 : 0.72;
      if (sc.phaseTime >= actionDur) {
        sc.phase = 'result';
        sc.phaseTime = 0;
        this.resolveShotOutcome(sc, shooter, defender);
      }
      return;
    }

    if (sc.phase === 'result') {
      if (sc.phaseTime >= 0.78) {
        this.finishScript();
      }
    }
  }

  private resolveShotOutcome(
    sc: ActiveScript,
    shooter?: CourtPlayerEntity,
    defender?: CourtPlayerEntity
  ): void {
    const play = sc.play;
    const side = play.attackingSide;
    const teamColor = play.teamId === this.snapshot.home.id ? this.snapshot.home.color : this.snapshot.away.color;

    // Update score & flash
    const prevAway = this.state.awayScore;
    const prevHome = this.state.homeScore;
    this.state.awayScore = play.awayScore;
    this.state.homeScore = play.homeScore;
    if (play.awayScore > prevAway) this.state.scoreFlash.away = 1;
    if (play.homeScore > prevHome) this.state.scoreFlash.home = 1;

    // Record shot chart marker (non-FT)
    if (play.shootingPlay && play.kind !== 'free_throw') {
      this.state.shotMarkers.push({
        x: sc.spot.x,
        y: sc.spot.y,
        made: play.made,
        isThree: play.kind === 'shot_3',
        teamId: play.teamId,
        color: teamColor,
      });
      if (this.state.shotMarkers.length > 140) this.state.shotMarkers.shift();
    }

    if (shooter && play.kind !== 'free_throw') {
      this.streaks[shooter.id] = play.made ? (this.streaks[shooter.id] ?? 0) + 1 : 0;
      shooter.onFire = (this.streaks[shooter.id] ?? 0) >= 3;
    }

    if (play.kind === 'block') {
      this.emitSound('block');
      this.state.shakeTimer = 0.24;
      this.state.crowdExcitement = Math.min(1, this.state.crowdExcitement + 0.55);
      const deflectX = sc.rim.x + (side === 'left' ? 14 : -14);
      const deflectY = Math.max(5, Math.min(45, sc.rim.y + 10));
      this.launchBall({ x: sc.rim.x, y: sc.rim.y, z: 9 }, { x: deflectX, y: deflectY, z: 1.5 }, 11, 0.45);
      this.spawnBurst(sc.spot.x, sc.spot.y, 8, '#f97316', 14);
      this.spawnCallout('BLOCKED!', sc.spot.x, sc.spot.y, 11, '#fb923c', 1.25);
      this.showBanner('REJECTED!', `${defender?.shortName ?? 'DEFENSE'} swats it away!`, '#fb923c', 1.5);
      return;
    }

    if (play.made) {
      if (this.checkWatched(play.actorId)) {
        this.emitSound('star_alert');
        const favName = shooter?.shortName ?? 'FAVORITE';
        this.spawnCallout(`★ ${favName} +${play.points}!`, sc.spot.x, sc.spot.y, 14, '#facc15', 1.6);
      }
      if (side === 'left') this.state.netRipple.left = 1;
      else this.state.netRipple.right = 1;

      if (shooter) {
        shooter.pose = 'celebrate';
        shooter.z = 0;
        shooter.hasBall = false;
      }

      // Drop ball through net
      this.launchBall(
        { x: sc.rim.x, y: sc.rim.y, z: RIM_HEIGHT_FT },
        { x: sc.rim.x, y: sc.rim.y, z: 1.2 },
        RIM_HEIGHT_FT,
        0.35
      );

      if (play.kind === 'dunk' || play.kind === 'alley_oop') {
        this.emitSound('dunk');
        this.emitSound('crowd');
        this.state.shakeTimer = 0.35;
        this.state.crowdExcitement = 1;
        this.spawnBurst(sc.rim.x, sc.rim.y, RIM_HEIGHT_FT, '#facc15', 22);
        this.spawnCallout(play.kind === 'alley_oop' ? 'ALLEY-OOP!' : 'SLAM DUNK!', sc.rim.x, sc.rim.y, 13, '#facc15', 1.35);
        this.showBanner(
          play.kind === 'alley_oop' ? 'ALLEY-OOP!!' : 'BOOMSHAKALAKA!',
          `${shooter?.shortName ?? ''} throws it down!`,
          '#facc15',
          1.6
        );
      } else if (play.kind === 'shot_3') {
        this.emitSound('swish');
        this.emitSound('crowd');
        this.state.crowdExcitement = Math.min(1, this.state.crowdExcitement + 0.7);
        this.spawnBurst(sc.rim.x, sc.rim.y, RIM_HEIGHT_FT, '#4ade80', 18);
        this.spawnCallout('+3 SWISH!', sc.rim.x, sc.rim.y, 13, '#4ade80', 1.3);
        const onFireMsg = shooter?.onFire ? 'HE IS ON FIRE! ' : '';
        this.showBanner('FROM DOWNTOWN!', `${onFireMsg}${shooter?.shortName ?? ''} drains the 3!`, '#4ade80', 1.5);
      } else if (play.kind === 'free_throw') {
        this.emitSound('swish');
        this.spawnCallout('+1', sc.rim.x, sc.rim.y, 12, '#e2e8f0', 0.95);
      } else {
        this.emitSound('swish');
        this.state.crowdExcitement = Math.min(1, this.state.crowdExcitement + 0.35);
        this.spawnBurst(sc.rim.x, sc.rim.y, RIM_HEIGHT_FT, teamColor, 10);
        this.spawnCallout('+2', sc.rim.x, sc.rim.y, 12, '#f8fafc', 1.0);
      }
    } else {
      this.emitSound('clank');
      // Bounce off rim toward paint
      const bounceX = sc.rim.x + (side === 'left' ? 7 : -7);
      const bounceY = Math.max(10, Math.min(40, sc.rim.y + ((play.sequence % 2 === 0 ? 1 : -1) * 5)));
      this.launchBall(
        { x: sc.rim.x, y: sc.rim.y, z: RIM_HEIGHT_FT },
        { x: bounceX, y: bounceY, z: 2.2 },
        RIM_HEIGHT_FT + 3.5,
        0.48
      );
      this.spawnCallout('CLANK', sc.rim.x, sc.rim.y, 12, '#94a3b8', 0.85);
    }
  }

  private finishScript(): void {
    if (this.script) {
      // Ensure final score reflects play even for non-shot plays
      this.state.awayScore = this.script.play.awayScore;
      this.state.homeScore = this.script.play.homeScore;
    }
    this.script = null;
    for (const p of this.state.players) {
      if (p.pose === 'shoot' || p.pose === 'dunk' || p.pose === 'celebrate') {
        p.pose = 'idle';
      }
      p.z = 0;
    }
  }

  private updateAmbientIdle(dt: number): void {
    // Subtle alive motion when waiting for the next live ESPN poll
    const t = this.state.elapsed;
    const offSpots = getOffensiveFormation(this.state.attackingSide);
    const offTeam = this.state.players.filter((p) => p.teamId === this.state.possessionTeamId);
    const defTeam = this.state.players.filter((p) => p.teamId !== this.state.possessionTeamId);

    offTeam.forEach((p, idx) => {
      const base = offSpots[idx % offSpots.length];
      p.targetX = base.x + Math.sin(t * 1.1 + idx * 1.7) * 2.2;
      p.targetY = base.y + Math.cos(t * 1.3 + idx * 1.3) * 2.6;
      if (idx === 0 && !this.state.ball.inFlight) {
        p.hasBall = true;
        this.state.ball.holderId = p.id;
      }
    });

    defTeam.forEach((p, idx) => {
      const match = offTeam[idx] ?? offSpots[idx % offSpots.length];
      const anchor = getDefensiveAnchor(match, this.state.attackingSide);
      p.targetX = anchor.x;
      p.targetY = anchor.y;
    });

    this.dribbleAccum += dt;
    if (this.dribbleAccum > 0.72) {
      this.dribbleAccum = 0;
      // Silent ambient dribble (avoid audio spam when idle)
    }
  }

  private updateBall(dt: number): void {
    const b = this.state.ball;
    if (b.inFlight) {
      b.flightT = Math.min(1, b.flightT + dt / Math.max(0.05, b.flightDuration));
      const u = b.flightT;
      b.x = b.flightStart.x + (b.flightEnd.x - b.flightStart.x) * u;
      b.y = b.flightStart.y + (b.flightEnd.y - b.flightStart.y) * u;

      // Quadratic Bezier arc height
      const z0 = b.flightStart.z;
      const z1 = b.flightEnd.z;
      const zPeak = Math.max(b.flightPeakZ, Math.max(z0, z1) + 2);
      const midCtrl = 2 * zPeak - 0.5 * (z0 + z1);
      b.z = Math.max(0.6, (1 - u) * (1 - u) * z0 + 2 * (1 - u) * u * midCtrl + u * u * z1);

      b.trail.push({ x: b.x, y: b.y, z: b.z });
      if (b.trail.length > 9) b.trail.shift();

      if (b.flightT >= 1) {
        b.inFlight = false;
      }
    } else {
      if (b.trail.length > 0) b.trail.shift();
      const holder = b.holderId ? this.state.players.find((p) => p.id === b.holderId) : undefined;
      if (holder) {
        const bounce = holder.pose === 'dunk' ? holder.z + 4.5 : Math.abs(Math.sin(this.state.elapsed * 9.5)) * 2.6 + 0.8;
        b.x = holder.x + holder.facing * 1.4;
        b.y = holder.y + 0.6;
        b.z = bounce;
      }
    }
  }

  private launchBall(
    start: { x: number; y: number; z: number },
    end: { x: number; y: number; z: number },
    peakZ: number,
    duration: number
  ): void {
    const b = this.state.ball;
    b.inFlight = true;
    b.holderId = null;
    b.flightStart = { ...start };
    b.flightEnd = { ...end };
    b.flightPeakZ = peakZ;
    b.flightDuration = duration;
    b.flightT = 0;
    b.x = start.x;
    b.y = start.y;
    b.z = start.z;
    b.trail = [];
  }

  private syncLineups(playIndex: number): void {
    const active = computeLineupsAtPlay(this.snapshot, playIndex);
    const existingById = new Map(this.state.players.map((p) => [p.id, p]));

    const buildTeam = (roster: RosterPlayer[], isHome: boolean): CourtPlayerEntity[] =>
      roster.map((pl, idx) => {
        const prev = existingById.get(pl.id);
        if (prev) return prev;
        const startX = isHome ? 55 + idx * 3 : 39 - idx * 3;
        const startY = 12 + idx * 6.5;
        return {
          id: pl.id,
          teamId: pl.teamId,
          isHome,
          shortName: pl.shortName,
          jersey: pl.jersey,
          x: startX,
          y: startY,
          z: 0,
          targetX: startX,
          targetY: startY,
          facing: isHome ? -1 : 1,
          pose: 'idle',
          hasBall: false,
          isHighlighted: false,
          onFire: (this.streaks[pl.id] ?? 0) >= 3,
          animPhase: idx * 0.9,
        };
      });

    this.state.players = [
      ...buildTeam(active.away, false),
      ...buildTeam(active.home, true),
    ];
  }

  private positionFormation(offTeamId: string, side: 'left' | 'right', snapImmediate: boolean): void {
    const offSpots = getOffensiveFormation(side);
    const defSpots = offSpots.map((s) => getDefensiveAnchor(s, side));
    const defTeamId = offTeamId === this.snapshot.home.id ? this.snapshot.away.id : this.snapshot.home.id;

    this.placeTeamAt(offTeamId, offSpots, snapImmediate);
    this.placeTeamAt(defTeamId, defSpots, snapImmediate);
  }

  private placeTeamAt(teamId: string, spots: CourtPoint[], snapImmediate: boolean): void {
    const team = this.state.players.filter((p) => p.teamId === teamId);
    team.forEach((p, idx) => {
      const spot = spots[idx % spots.length];
      p.targetX = spot.x;
      p.targetY = spot.y;
      if (snapImmediate) {
        p.x = spot.x;
        p.y = spot.y;
        p.z = 0;
      }
    });
  }

  private showBanner(title: string, subtitle: string, accentColor: string, duration: number): void {
    this.state.banner = {
      title,
      subtitle,
      accentColor,
      timer: duration,
      maxTimer: duration,
    };
  }

  private spawnCallout(
    text: string,
    x: number,
    y: number,
    z: number,
    color: string,
    duration: number
  ): void {
    this.state.callouts.push({
      id: this.calloutSeq++,
      text,
      x,
      y,
      z,
      color,
      life: duration,
      maxLife: duration,
    });
  }

  private spawnBurst(x: number, y: number, z: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (i % 3) * 0.2;
      const spd = 6 + (i % 5) * 3.5;
      this.state.particles.push({
        x,
        y,
        z,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd * 0.65,
        vz: 8 + (i % 4) * 3.5,
        color: i % 3 === 0 ? '#ffffff' : color,
        size: i % 2 === 0 ? 2 : 1,
        life: 0.55 + (i % 3) * 0.14,
        maxLife: 0.85,
      });
    }
  }
}
