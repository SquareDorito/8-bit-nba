import { useMemo, useState } from 'react';
import { computeLineupsAtPlay } from '../data/lineupTracker';
import type { GameFeedSnapshot } from '../data/types';
import { isPlayerWatched, type WatchlistEntry } from '../data/watchlist';
import { computeFunStatsAtPlay } from '../engine/funStats';

interface GameSidebarProps {
  snapshot: GameFeedSnapshot;
  currentPlayIndex: number;
  watchlist: WatchlistEntry[];
  onToggleWatch: (entry: WatchlistEntry) => void;
  onJumpToPlay: (index: number) => void;
}

type SidebarTab = 'plays' | 'fun' | 'box';

function pct(made: number, att: number): string {
  if (att <= 0) return '0%';
  return `${Math.round((made / att) * 100)}%`;
}

function CompareRow({
  label,
  awayVal,
  homeVal,
  awayLabel,
  homeLabel,
  awayColor,
  homeColor,
}: {
  label: string;
  awayVal: number;
  homeVal: number;
  awayLabel: string;
  homeLabel: string;
  awayColor: string;
  homeColor: string;
}) {
  const total = Math.max(1, awayVal + homeVal);
  const awayShare = Math.round((awayVal / total) * 100);
  const homeShare = 100 - awayShare;

  return (
    <div className="compare-row">
      <div className="compare-labels">
        <span className="compare-val">{awayLabel}</span>
        <span className="compare-title">{label}</span>
        <span className="compare-val">{homeLabel}</span>
      </div>
      <div className="compare-bar">
        <div className="compare-fill" style={{ width: `${awayShare}%`, background: awayColor }} />
        <div className="compare-fill" style={{ width: `${homeShare}%`, background: homeColor }} />
      </div>
    </div>
  );
}

export function GameSidebar({
  snapshot,
  currentPlayIndex,
  watchlist,
  onToggleWatch,
  onJumpToPlay,
}: GameSidebarProps) {
  const [tab, setTab] = useState<SidebarTab>('fun');
  const [boxFilter, setBoxFilter] = useState<'both' | 'away' | 'home'>('both');

  const activeLineups = useMemo(
    () => computeLineupsAtPlay(snapshot, currentPlayIndex),
    [snapshot, currentPlayIndex]
  );

  const funStats = useMemo(
    () => computeFunStatsAtPlay(snapshot, currentPlayIndex),
    [snapshot, currentPlayIndex]
  );

  const onCourtIds = useMemo(() => {
    const s = new Set<string>();
    activeLineups.away.forEach((p) => s.add(p.id));
    activeLineups.home.forEach((p) => s.add(p.id));
    return s;
  }, [activeLineups]);

  const currentPlay = snapshot.plays[Math.min(snapshot.plays.length - 1, Math.max(0, currentPlayIndex))];
  const liveAwayTotal = currentPlay ? currentPlay.awayScore : snapshot.away.score;
  const liveHomeTotal = currentPlay ? currentPlay.homeScore : snapshot.home.score;

  // Starred players present in the current game
  const watchedInGame = useMemo(() => {
    const all = [
      ...(snapshot.rosters[snapshot.away.id] ?? []).map((p) => ({
        player: p,
        team: snapshot.away,
      })),
      ...(snapshot.rosters[snapshot.home.id] ?? []).map((p) => ({
        player: p,
        team: snapshot.home,
      })),
    ];
    return all.filter(({ player }) =>
      isPlayerWatched(watchlist, player.id, player.displayName || player.shortName)
    );
  }, [snapshot, watchlist]);

  const visiblePlays = useMemo(() => {
    const end = Math.max(0, Math.min(snapshot.plays.length - 1, currentPlayIndex));
    const start = Math.max(0, end - 45);
    const items: Array<{ index: number; play: GameFeedSnapshot['plays'][number] }> = [];
    for (let i = end; i >= start; i--) {
      items.push({ index: i, play: snapshot.plays[i] });
    }
    return items;
  }, [snapshot.plays, currentPlayIndex]);

  const boxSections = useMemo(() => {
    const awaySection = {
      team: snapshot.away,
      roster: snapshot.rosters[snapshot.away.id] ?? [],
    };
    const homeSection = {
      team: snapshot.home,
      roster: snapshot.rosters[snapshot.home.id] ?? [],
    };
    if (boxFilter === 'away') return [awaySection];
    if (boxFilter === 'home') return [homeSection];
    return [awaySection, homeSection];
  }, [snapshot, boxFilter]);

  const wpSlice = useMemo(() => {
    const maxIdx = Math.max(1, currentPlayIndex + 1);
    return snapshot.winProbability.slice(0, maxIdx);
  }, [snapshot.winProbability, currentPlayIndex]);

  const latestHomePct = wpSlice.length > 0 ? wpSlice[wpSlice.length - 1].homeWinPct : 0.5;

  return (
    <aside className="retro-sidebar">
      <div className="sidebar-tabs">
        <button
          className={`sidebar-tab ${tab === 'fun' ? 'active' : ''}`}
          onClick={() => setTab('fun')}
        >
          FUN STATS
        </button>
        <button
          className={`sidebar-tab ${tab === 'plays' ? 'active' : ''}`}
          onClick={() => setTab('plays')}
        >
          PLAYS
        </button>
        <button
          className={`sidebar-tab ${tab === 'box' ? 'active' : ''}`}
          onClick={() => setTab('box')}
        >
          BOX ({watchedInGame.length > 0 ? `★${watchedInGame.length}` : 'ALL'})
        </button>
      </div>

      {/* Always-visible Quarter Linescore + Period Fouls / Bonus Strip */}
      <div className="linescore-strip">
        <table className="linescore-table">
          <thead>
            <tr>
              <th>TEAM</th>
              {funStats.quarters.map((q) => (
                <th key={q.period} className={q.period === funStats.fouls.period ? 'cur-q' : ''}>
                  {q.label}
                </th>
              ))}
              <th>T</th>
              <th>PF</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <span className="swatch" style={{ background: snapshot.away.color }} />
                <strong>{snapshot.away.abbr}</strong>
                {funStats.fouls.awayInBonus && <span className="bonus-mini">B</span>}
              </td>
              {funStats.quarters.map((q) => (
                <td key={q.period}>{q.away}</td>
              ))}
              <td className="ls-total">{liveAwayTotal}</td>
              <td className={funStats.fouls.awayFouls >= 5 ? 'foul-warn' : ''}>
                {funStats.fouls.awayFouls}
              </td>
            </tr>
            <tr>
              <td>
                <span className="swatch" style={{ background: snapshot.home.color }} />
                <strong>{snapshot.home.abbr}</strong>
                {funStats.fouls.homeInBonus && <span className="bonus-mini">B</span>}
              </td>
              {funStats.quarters.map((q) => (
                <td key={q.period}>{q.home}</td>
              ))}
              <td className="ls-total">{liveHomeTotal}</td>
              <td className={funStats.fouls.homeFouls >= 5 ? 'foul-warn' : ''}>
                {funStats.fouls.homeFouls}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Fantasy / Favorite Player Watchlist Banner when stars are active in this game */}
      {watchedInGame.length > 0 && (
        <div className="watchlist-bar">
          <span className="watchlist-title">★ WATCHING</span>
          <div className="watchlist-chips">
            {watchedInGame.map(({ player, team }) => {
              const onFloor = onCourtIds.has(player.id);
              return (
                <button
                  key={player.id}
                  className={`watch-chip ${onFloor ? 'on-floor' : ''}`}
                  onClick={() =>
                    onToggleWatch({
                      id: player.id,
                      name: player.displayName || player.shortName,
                      jersey: player.jersey,
                      teamAbbr: team.abbr,
                    })
                  }
                  title="Click to unstar player"
                >
                  <span className={`court-dot ${onFloor ? 'live' : ''}`} />
                  {player.shortName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'fun' && (
        <div className="sidebar-scroll fun-stats-panel">
          {funStats.currentRun && (
            <div
              className="run-banner"
              style={{ borderColor: funStats.currentRun.teamColor }}
            >
              <span className="run-badge" style={{ background: funStats.currentRun.teamColor }}>
                HOT RUN
              </span>
              <strong>
                {funStats.currentRun.teamAbbr} on a {funStats.currentRun.teamPts}-
                {funStats.currentRun.oppPts} run!
              </strong>
            </div>
          )}

          <div className="pulse-grid">
            <div className="pulse-card">
              <div className="pulse-num">{funStats.leadChanges}</div>
              <div className="pulse-label">LEAD CHANGES</div>
            </div>
            <div className="pulse-card">
              <div className="pulse-num">{funStats.ties}</div>
              <div className="pulse-label">TIMES TIED</div>
            </div>
            <div className="pulse-card">
              <div className="pulse-num">
                {funStats.away.biggestLead}/{funStats.home.biggestLead}
              </div>
              <div className="pulse-label">MAX LEAD</div>
            </div>
          </div>

          <div className="fun-card">
            <div className="fun-card-head">
              <span className="team-head-chip">
                <span className="swatch" style={{ background: snapshot.away.color }} />
                {snapshot.away.abbr}
              </span>
              <span className="fun-section-title">LIVE MATCHUP</span>
              <span className="team-head-chip">
                {snapshot.home.abbr}
                <span className="swatch" style={{ background: snapshot.home.color }} />
              </span>
            </div>

            <CompareRow
              label="FIELD GOALS"
              awayVal={funStats.away.fga > 0 ? funStats.away.fgm / funStats.away.fga : 0.5}
              homeVal={funStats.home.fga > 0 ? funStats.home.fgm / funStats.home.fga : 0.5}
              awayLabel={`${funStats.away.fgm}/${funStats.away.fga} (${pct(funStats.away.fgm, funStats.away.fga)})`}
              homeLabel={`${funStats.home.fgm}/${funStats.home.fga} (${pct(funStats.home.fgm, funStats.home.fga)})`}
              awayColor={snapshot.away.color}
              homeColor={snapshot.home.color}
            />
            <CompareRow
              label="3-POINTERS"
              awayVal={funStats.away.fg3m}
              homeVal={funStats.home.fg3m}
              awayLabel={`${funStats.away.fg3m}/${funStats.away.fg3a}`}
              homeLabel={`${funStats.home.fg3m}/${funStats.home.fg3a}`}
              awayColor={snapshot.away.color}
              homeColor={snapshot.home.color}
            />
            <CompareRow
              label="DUNKS / OOPS"
              awayVal={funStats.away.dunks}
              homeVal={funStats.home.dunks}
              awayLabel={
                funStats.away.alleyOops > 0
                  ? `${funStats.away.dunks} (${funStats.away.alleyOops} OOP)`
                  : `${funStats.away.dunks}`
              }
              homeLabel={
                funStats.home.alleyOops > 0
                  ? `${funStats.home.dunks} (${funStats.home.alleyOops} OOP)`
                  : `${funStats.home.dunks}`
              }
              awayColor={snapshot.away.color}
              homeColor={snapshot.home.color}
            />
            <CompareRow
              label="SWATS & PICKS"
              awayVal={funStats.away.blocks + funStats.away.steals}
              homeVal={funStats.home.blocks + funStats.home.steals}
              awayLabel={`${funStats.away.blocks}B • ${funStats.away.steals}S`}
              homeLabel={`${funStats.home.blocks}B • ${funStats.home.steals}S`}
              awayColor={snapshot.away.color}
              homeColor={snapshot.home.color}
            />
            <CompareRow
              label="REBOUNDS"
              awayVal={funStats.away.rebounds}
              homeVal={funStats.home.rebounds}
              awayLabel={`${funStats.away.rebounds}`}
              homeLabel={`${funStats.home.rebounds}`}
              awayColor={snapshot.away.color}
              homeColor={snapshot.home.color}
            />
          </div>

          {funStats.topScorers.length > 0 && (
            <div className="fun-card">
              <div className="fun-section-title">LIVE SCORING LEADERS (★ TO ALERT)</div>
              <div className="hot-list">
                {funStats.topScorers.map((pl) => {
                  const full = snapshot.playerById[pl.id];
                  const fullName = full?.displayName || pl.shortName;
                  const starred = isPlayerWatched(watchlist, pl.id, fullName);
                  return (
                    <div key={pl.id} className={`hot-row ${starred ? 'starred-row' : ''}`}>
                      <button
                        className={`star-btn ${starred ? 'active' : ''}`}
                        onClick={() =>
                          onToggleWatch({
                            id: pl.id,
                            name: fullName,
                            jersey: pl.jersey,
                            teamAbbr: pl.teamAbbr,
                          })
                        }
                        title={starred ? 'Remove from alerts' : 'Star player for check-in & scoring alerts'}
                      >
                        {starred ? '★' : '☆'}
                      </button>
                      <span className="swatch" style={{ background: pl.teamColor }} />
                      <span className="hot-name">
                        #{pl.jersey} {pl.shortName}
                      </span>
                      {pl.streak >= 3 ? (
                        <span className="fire-badge">🔥 {pl.streak}</span>
                      ) : pl.streak === 2 ? (
                        <span className="warm-badge">2 IN A ROW</span>
                      ) : null}
                      <span className="hot-pts">{pl.pts} PTS</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="fun-card">
            <div className="wp-header">
              <div className="wp-team">
                <span className="swatch" style={{ background: snapshot.away.color }} />
                <span>{snapshot.away.abbr}</span>
                <strong>{Math.round((1 - latestHomePct) * 100)}%</strong>
              </div>
              <span className="fun-section-title">WIN ODDS</span>
              <div className="wp-team">
                <strong>{Math.round(latestHomePct * 100)}%</strong>
                <span>{snapshot.home.abbr}</span>
                <span className="swatch" style={{ background: snapshot.home.color }} />
              </div>
            </div>
            <div className="wp-bar">
              <div
                style={{
                  width: `${Math.round((1 - latestHomePct) * 100)}%`,
                  background: snapshot.away.color,
                }}
              />
              <div
                style={{
                  width: `${Math.round(latestHomePct * 100)}%`,
                  background: snapshot.home.color,
                }}
              />
            </div>
            <svg className="wp-svg compact" viewBox="0 0 240 84" preserveAspectRatio="none">
              <rect x="0" y="0" width="240" height="84" fill="#090d1a" />
              <line x1="0" y1="42" x2="240" y2="42" stroke="#334155" strokeDasharray="3 3" />
              {wpSlice.length > 1 && (
                <polyline
                  fill="none"
                  stroke={snapshot.home.color}
                  strokeWidth="2.5"
                  points={wpSlice
                    .map((pt, i) => {
                      const x = (i / Math.max(1, wpSlice.length - 1)) * 236 + 2;
                      const y = 78 - pt.homeWinPct * 72;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
              )}
            </svg>
          </div>
        </div>
      )}

      {tab === 'plays' && (
        <div className="sidebar-scroll">
          {snapshot.plays.length === 0 && (
            <div className="sidebar-empty">
              Tip-off hasn&apos;t started yet. Waiting for first play from ESPN…
            </div>
          )}
          {visiblePlays.map(({ index, play }) => {
            const isHome = play.teamId === snapshot.home.id;
            const team = isHome ? snapshot.home : snapshot.away;
            const isCurrent = index === currentPlayIndex;
            const actor = play.actorId ? snapshot.playerById[play.actorId] : undefined;
            const isStarPlay = Boolean(
              play.actorId && isPlayerWatched(watchlist, play.actorId, actor?.displayName)
            );
            return (
              <button
                key={play.id}
                className={`play-row ${isCurrent ? 'current' : ''} ${play.made ? 'scoring' : ''} ${
                  isStarPlay ? 'star-play' : ''
                }`}
                onClick={() => onJumpToPlay(index)}
              >
                <div className="play-row-meta">
                  <span className="play-team-pill" style={{ background: team.color }}>
                    {team.abbr}
                  </span>
                  {isStarPlay && <span className="star-inline">★</span>}
                  <span className="play-clock">
                    Q{play.period} {play.clock}
                  </span>
                  <span className="play-score-mini">
                    {play.awayScore}-{play.homeScore}
                  </span>
                </div>
                <div className="play-row-text">{play.text}</div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'box' && (
        <div className="sidebar-box-wrap">
          <div className="box-team-switch three-col">
            <button
              className={`box-team-btn ${boxFilter === 'both' ? 'active' : ''}`}
              onClick={() => setBoxFilter('both')}
            >
              BOTH
            </button>
            <button
              className={`box-team-btn ${boxFilter === 'away' ? 'active' : ''}`}
              onClick={() => setBoxFilter('away')}
            >
              <span className="swatch" style={{ background: snapshot.away.color }} />
              {snapshot.away.abbr}
            </button>
            <button
              className={`box-team-btn ${boxFilter === 'home' ? 'active' : ''}`}
              onClick={() => setBoxFilter('home')}
            >
              <span className="swatch" style={{ background: snapshot.home.color }} />
              {snapshot.home.abbr}
            </button>
          </div>
          <div className="sidebar-scroll">
            {boxSections.map(({ team, roster }) => (
              <div key={team.id} className="box-team-section">
                <div className="box-section-header">
                  <span className="swatch" style={{ background: team.color }} />
                  <strong>{team.name}</strong>
                  <span className="box-section-score">{team.score}</span>
                </div>
                {roster.length === 0 ? (
                  <div className="sidebar-empty">Roster stats will appear at tip-off.</div>
                ) : (
                  <table className="retro-table">
                    <thead>
                      <tr>
                        <th>PLAYER (★)</th>
                        <th>PTS</th>
                        <th>REB</th>
                        <th>AST</th>
                        <th>FG</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roster.map((p) => {
                        const onFloor = onCourtIds.has(p.id);
                        const starred = isPlayerWatched(
                          watchlist,
                          p.id,
                          p.displayName || p.shortName
                        );
                        return (
                          <tr
                            key={p.id}
                            className={`${onFloor ? 'on-court-row' : ''} ${
                              starred ? 'starred-row' : ''
                            }`}
                          >
                            <td>
                              <button
                                className={`star-btn ${starred ? 'active' : ''}`}
                                onClick={() =>
                                  onToggleWatch({
                                    id: p.id,
                                    name: p.displayName || p.shortName,
                                    jersey: p.jersey,
                                    teamAbbr: team.abbr,
                                  })
                                }
                                title={
                                  starred
                                    ? 'Remove favorite alert'
                                    : 'Star player for check-in & scoring alerts'
                                }
                              >
                                {starred ? '★' : '☆'}
                              </button>
                              <span
                                className={`court-dot ${onFloor ? 'live' : ''}`}
                                title={onFloor ? 'On Court' : 'Bench'}
                              />
                              <span className="jersey-num">#{p.jersey}</span> {p.shortName}
                            </td>
                            <td className="num">{p.stats.pts}</td>
                            <td className="num">{p.stats.reb}</td>
                            <td className="num">{p.stats.ast}</td>
                            <td className="num">{p.stats.fg}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
