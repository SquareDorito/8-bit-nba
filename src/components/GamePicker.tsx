import type { GameSummaryCard } from '../data/types';

interface GamePickerProps {
  open: boolean;
  activeGameId: string;
  selectedDate: string; // YYYY-MM-DD
  games: GameSummaryCard[];
  todaySlate: GameSummaryCard[];
  demoCard: GameSummaryCard;
  loading: boolean;
  error: string | null;
  onSelectDate: (isoDate: string) => void;
  onSelectGame: (gameId: string) => void;
  onClose: () => void;
}

export function GamePicker({
  open,
  activeGameId,
  selectedDate,
  games,
  todaySlate,
  demoCard,
  loading,
  error,
  onSelectDate,
  onSelectGame,
  onClose,
}: GamePickerProps) {
  if (!open) return null;

  const liveNow = todaySlate.filter((g) => g.phase === 'in');
  const nextUpcoming = todaySlate.find((g) => g.phase === 'pre');

  const shiftDate = (deltaDays: number) => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + deltaDays);
    const next = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    onSelectDate(next);
  };

  return (
    <div className="picker-overlay" role="dialog" aria-modal="true" aria-label="NBA Channel Guide">
      <div className="picker-modal">
        <div className="picker-header">
          <div>
            <div className="pixel-title-sm">HOOPBIT TV GUIDE & CARTRIDGES</div>
            <div className="picker-sub">Pick a live ESPN NBA game, replay any date, or pop in Demo #999000</div>
          </div>
          <button className="retro-btn" onClick={onClose}>
            ESC / CLOSE
          </button>
        </div>

        {/* Live Status Banner */}
        <div className={`live-status-banner ${liveNow.length > 0 ? 'has-live' : ''}`}>
          {liveNow.length > 0 ? (
            <div>
              <strong>● {liveNow.length} LIVE NBA GAME{liveNow.length > 1 ? 'S' : ''} IN PROGRESS!</strong>{' '}
              Pick one below to watch live (auto-polls ESPN every 6s).
            </div>
          ) : nextUpcoming ? (
            <div className="live-status-row">
              <div>
                <strong>NO LIVE NBA GAMES RIGHT NOW</strong> — Next tip-off:{' '}
                <span className="gold-text">
                  {nextUpcoming.away.abbr} @ {nextUpcoming.home.abbr} ({nextUpcoming.shortDetail})
                </span>
                . Tune in early to auto-start at tip-off, or watch a replay!
              </div>
              <button
                className="retro-btn sm accent"
                onClick={() => {
                  onSelectGame(nextUpcoming.id);
                  onClose();
                }}
              >
                WAIT FOR TIP-OFF
              </button>
            </div>
          ) : (
            <div>
              <strong>NO LIVE NBA GAMES RIGHT NOW</strong> — Browse any past date below to replay in 8-bit!
            </div>
          )}
        </div>

        {/* Featured Always-On Demo Cartridge */}
        <div className="picker-section">
          <div className="picker-section-label">FEATURED DEMO CARTRIDGE</div>
          <button
            className={`game-card featured ${activeGameId === demoCard.id ? 'selected' : ''}`}
            onClick={() => {
              onSelectGame(demoCard.id);
              onClose();
            }}
          >
            <div className="game-card-top">
              <span className="badge badge-demo">CARTRIDGE #999000</span>
              <span className="game-card-status">INSTANT 8-BIT ACTION</span>
            </div>
            <div className="game-card-matchup">
              <div className="match-team">
                <span className="swatch" style={{ background: demoCard.away.color }} />
                <strong>{demoCard.away.abbr}</strong>
                <span className="match-name">{demoCard.away.shortName}</span>
                <span className="match-score">{demoCard.away.score}</span>
              </div>
              <div className="match-team">
                <span className="swatch" style={{ background: demoCard.home.color }} />
                <strong>{demoCard.home.abbr}</strong>
                <span className="match-name">{demoCard.home.shortName}</span>
                <span className="match-score">{demoCard.home.score}</span>
              </div>
            </div>
          </button>
        </div>

        {/* Live & Historical ESPN NBA Slate */}
        <div className="picker-section">
          <div className="picker-date-row">
            <span className="picker-section-label">ESPN NBA SCHEDULE</span>
            <div className="date-controls">
              <button className="retro-btn sm" onClick={() => shiftDate(-1)}>
                ◀ PREV DAY
              </button>
              <input
                type="date"
                className="retro-date-input"
                value={selectedDate}
                onChange={(e) => e.target.value && onSelectDate(e.target.value)}
              />
              <button className="retro-btn sm" onClick={() => shiftDate(1)}>
                NEXT DAY ▶
              </button>
            </div>
          </div>

          {loading && <div className="picker-empty">TUNING ESPN NBA FEED…</div>}
          {error && <div className="picker-error">Feed error: {error}</div>}

          {!loading && !error && games.length === 0 && (
            <div className="picker-empty">
              No NBA games scheduled for {selectedDate}. Try Previous Day or Demo #999000!
            </div>
          )}

          <div className="game-grid">
            {games.map((g) => {
              const isLive = g.phase === 'in';
              const isFinal = g.phase === 'post';
              return (
                <button
                  key={g.id}
                  className={`game-card ${activeGameId === g.id ? 'selected' : ''}`}
                  onClick={() => {
                    onSelectGame(g.id);
                    onClose();
                  }}
                >
                  <div className="game-card-top">
                    <span
                      className={`badge ${
                        isLive ? 'badge-live' : isFinal ? 'badge-final' : 'badge-pre'
                      }`}
                    >
                      {isLive ? '● LIVE' : isFinal ? 'FINAL (REPLAY)' : 'PREGAME'}
                    </span>
                    <span className="game-card-status">{g.shortDetail || g.statusText}</span>
                  </div>
                  <div className="game-card-matchup">
                    <div className="match-team">
                      <span className="swatch" style={{ background: g.away.color }} />
                      <strong>{g.away.abbr}</strong>
                      <span className="match-name">{g.away.shortName}</span>
                      <span className="match-score">{g.phase === 'pre' ? '-' : g.away.score}</span>
                    </div>
                    <div className="match-team">
                      <span className="swatch" style={{ background: g.home.color }} />
                      <strong>{g.home.abbr}</strong>
                      <span className="match-name">{g.home.shortName}</span>
                      <span className="match-score">{g.phase === 'pre' ? '-' : g.home.score}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
