import type { GameSummaryCard } from '../data/types';

interface LandingPageProps {
  todayGames: GameSummaryCard[];
  recentGames: GameSummaryCard[];
  recentDate: string; // YYYY-MM-DD
  demoCard: GameSummaryCard;
  loadingToday: boolean;
  loadingRecent: boolean;
  onSelectGame: (gameId: string) => void;
  onOpenRedZone: () => void;
  onChangeRecentDate: (isoDate: string) => void;
}

function MatchupTile({
  game,
  onSelect,
  featured,
}: {
  game: GameSummaryCard;
  onSelect: (id: string) => void;
  featured?: boolean;
}) {
  const isLive = game.phase === 'in';
  const isFinal = game.phase === 'post';
  const isDemo = Boolean(game.isDemo);

  const badgeClass = isDemo
    ? 'badge-demo'
    : isLive
      ? 'badge-live'
      : isFinal
        ? 'badge-final'
        : 'badge-pre';

  const badgeLabel = isDemo
    ? 'CART #999000'
    : isLive
      ? '● LIVE NOW'
      : isFinal
        ? 'FINAL • REPLAY'
        : 'PREGAME';

  const ctaLabel = isDemo
    ? 'PLAY DEMO →'
    : isLive
      ? 'WATCH LIVE →'
      : isFinal
        ? 'WATCH REPLAY →'
        : 'TUNE IN EARLY →';

  const awayWon = isFinal && game.away.score > game.home.score;
  const homeWon = isFinal && game.home.score > game.away.score;

  return (
    <button
      className={`landing-card ${isLive ? 'is-live' : ''} ${featured ? 'is-featured' : ''}`}
      onClick={() => onSelect(game.id)}
      style={{
        ['--away-color' as string]: game.away.color,
        ['--home-color' as string]: game.home.color,
      }}
    >
      <div className="landing-card-bar">
        <span style={{ background: game.away.color }} />
        <span style={{ background: game.home.color }} />
      </div>

      <div className="landing-card-body">
        <div className="landing-card-top">
          <span className={`badge ${badgeClass}`}>{badgeLabel}</span>
          <span className="landing-card-detail">{game.shortDetail || game.statusText}</span>
        </div>

        <div className="landing-teams">
          <div className={`landing-team-row ${awayWon ? 'winner' : ''}`}>
            <span className="swatch lg" style={{ background: game.away.color }} />
            <strong className="team-abbr">{game.away.abbr}</strong>
            <span className="team-short">{game.away.shortName}</span>
            {game.away.record && <span className="team-rec">({game.away.record})</span>}
            <span className="team-pts">{game.phase === 'pre' && !isDemo ? '—' : game.away.score}</span>
          </div>

          <div className={`landing-team-row ${homeWon ? 'winner' : ''}`}>
            <span className="swatch lg" style={{ background: game.home.color }} />
            <strong className="team-abbr">{game.home.abbr}</strong>
            <span className="team-short">{game.home.shortName}</span>
            {game.home.record && <span className="team-rec">({game.home.record})</span>}
            <span className="team-pts">{game.phase === 'pre' && !isDemo ? '—' : game.home.score}</span>
          </div>
        </div>

        <div className="landing-card-foot">
          <span className="landing-venue">{game.venue || 'NBA Arena'}</span>
          <span className="landing-cta">{ctaLabel}</span>
        </div>
      </div>
    </button>
  );
}

export function LandingPage({
  todayGames,
  recentGames,
  recentDate,
  demoCard,
  loadingToday,
  loadingRecent,
  onSelectGame,
  onOpenRedZone,
  onChangeRecentDate,
}: LandingPageProps) {
  const liveGames = todayGames.filter((g) => g.phase === 'in');
  const nonLiveToday = todayGames.filter((g) => g.phase !== 'in');
  const nextUp = todayGames.find((g) => g.phase === 'pre');

  const shiftRecentDate = (delta: number) => {
    const [y, m, d] = recentDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    const next = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    onChangeRecentDate(next);
  };

  return (
    <main className="landing-root">
      {/* Compact Retro Hero Banner */}
      <section className="landing-hero">
        <div className="hero-copy">
          <div className="hero-eyebrow">
            {liveGames.length > 0 ? (
              <span className="hero-pill live">
                ● {liveGames.length} LIVE NBA GAME{liveGames.length > 1 ? 'S' : ''} ON AIR
              </span>
            ) : nextUp ? (
              <span className="hero-pill pre">
                NEXT LIVE TIP-OFF: {nextUp.away.abbr} @ {nextUp.home.abbr} • {nextUp.shortDetail}
              </span>
            ) : (
              <span className="hero-pill">8-BIT LIVE NBA BROADCAST</span>
            )}
          </div>
          <h1 className="hero-title">WATCH NBA GAMES IN 8-BIT</h1>
          <p className="hero-sub">
            Real-time play-by-play, live shot coordinates, 5-on-5 pixel hoops, and chiptune arena audio.
            Pick a game below or pop in Cartridge #999000 for instant crunch-time action.
          </p>
        </div>

        <div className="hero-actions">
          <button
            className="retro-btn accent hero-cta"
            onClick={() => onSelectGame(liveGames[0]?.id ?? demoCard.id)}
          >
            {liveGames.length > 0
              ? `▶ WATCH ${liveGames[0].away.abbr} @ ${liveGames[0].home.abbr} LIVE`
              : '▶ PLAY DEMO #999000'}
          </button>
          <button className="retro-btn redzone-btn hero-cta-sub" onClick={onOpenRedZone}>
            ⊞ 8-BIT REDZONE (QUAD-BOX)
          </button>
          {nextUp && liveGames.length === 0 && (
            <button className="retro-btn hero-cta-sub" onClick={() => onSelectGame(nextUp.id)}>
              WAIT FOR {nextUp.away.abbr} @ {nextUp.home.abbr}
            </button>
          )}
        </div>
      </section>

      {/* Live Now Section (prominent when games are in progress) */}
      {liveGames.length > 0 && (
        <section className="landing-section">
          <div className="section-head">
            <h2 className="section-title live">● LIVE NOW</h2>
            <span className="section-meta">Auto-refreshing every 30s</span>
          </div>
          <div className="landing-grid">
            {liveGames.map((g) => (
              <MatchupTile key={g.id} game={g} onSelect={onSelectGame} />
            ))}
          </div>
        </section>
      )}

      {/* Today's Slate */}
      <section className="landing-section">
        <div className="section-head">
          <h2 className="section-title">TODAY&apos;S NBA SLATE</h2>
          <span className="section-meta">
            {loadingToday ? 'Loading ESPN…' : `${todayGames.length} games scheduled`}
          </span>
        </div>

        {loadingToday && todayGames.length === 0 ? (
          <div className="landing-empty">TUNING TODAY&apos;S ESPN NBA SCHEDULE…</div>
        ) : nonLiveToday.length === 0 && liveGames.length === 0 ? (
          <div className="landing-empty">
            No NBA games on today&apos;s slate. Jump into Recent Games or Demo #999000 below!
          </div>
        ) : (
          <div className="landing-grid">
            {nonLiveToday.map((g) => (
              <MatchupTile key={g.id} game={g} onSelect={onSelectGame} />
            ))}
          </div>
        )}
      </section>

      {/* Recent Games + Featured Demo Cartridge */}
      <section className="landing-section">
        <div className="section-head wrap">
          <div>
            <h2 className="section-title">RECENT GAMES &amp; REPLAYS</h2>
            <span className="section-meta">Instant 8-bit full-game replays + Demo Cartridge</span>
          </div>
          <div className="date-controls">
            <button className="retro-btn sm" onClick={() => shiftRecentDate(-1)}>
              ◀ PREV DAY
            </button>
            <input
              type="date"
              className="retro-date-input"
              value={recentDate}
              onChange={(e) => e.target.value && onChangeRecentDate(e.target.value)}
              aria-label="Select recent games date"
            />
            <button className="retro-btn sm" onClick={() => shiftRecentDate(1)}>
              NEXT DAY ▶
            </button>
          </div>
        </div>

        <div className="landing-grid">
          <MatchupTile game={demoCard} onSelect={onSelectGame} featured />
          {loadingRecent && recentGames.length === 0 ? (
            <div className="landing-empty">LOADING GAMES FOR {recentDate}…</div>
          ) : (
            recentGames.map((g) => (
              <MatchupTile key={g.id} game={g} onSelect={onSelectGame} />
            ))
          )}
        </div>
      </section>
    </main>
  );
}
