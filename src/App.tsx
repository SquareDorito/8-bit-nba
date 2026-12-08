import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChiptuneSynth } from './audio/chiptune';
import { GameCanvas } from './components/GameCanvas';
import { GamePicker } from './components/GamePicker';
import { GameSidebar } from './components/GameSidebar';
import { LandingPage } from './components/LandingPage';
import { LivingRoomFrame, type ViewMode } from './components/LivingRoomFrame';
import { QuadBoxView } from './components/QuadBoxView';
import { createDemoSnapshot, DEMO_GAME_ID, getDemoGameCard } from './data/demoGame';
import { fetchGameSnapshot, fetchScoreboard } from './data/espnProvider';
import type { GameFeedSnapshot, GameSummaryCard } from './data/types';
import {
  isPlayerWatched,
  loadWatchlist,
  toggleWatchlistPlayer,
  type WatchlistEntry,
} from './data/watchlist';
import { PlaybackController } from './engine/playbackController';

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toIsoDate(d);
}

type AppRoute =
  | { page: 'home' }
  | { page: 'redzone' }
  | { page: 'game'; gameId: string };

function parseCurrentRoute(): AppRoute {
  const path = window.location.pathname || '/';
  const hash = window.location.hash || '';

  if (path === '/redzone' || hash.includes('/redzone')) {
    return { page: 'redzone' };
  }
  const pathMatch = path.match(/^\/watch\/game\/([a-zA-Z0-9_-]+)/);
  if (pathMatch) {
    return { page: 'game', gameId: pathMatch[1] };
  }
  const hashMatch = hash.match(/watch\/game\/([a-zA-Z0-9_-]+)/);
  if (hashMatch) {
    return { page: 'game', gameId: hashMatch[1] };
  }
  return { page: 'home' };
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseCurrentRoute());
  const gameId = route.page === 'game' ? route.gameId : null;
  const [snapshot, setSnapshot] = useState<GameFeedSnapshot>(() => createDemoSnapshot());
  const [loadingGame, setLoadingGame] = useState(false);
  const [gameError, setGameError] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadWatchlist());
  const [shareCopied, setShareCopied] = useState(false);

  // Schedule / TV Guide / Landing state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDate(new Date()));
  const [recentDate, setRecentDate] = useState<string>(() => getYesterdayIso());
  const [schedule, setSchedule] = useState<GameSummaryCard[]>([]);
  const [todaySlate, setTodaySlate] = useState<GameSummaryCard[]>([]);
  const [recentGames, setRecentGames] = useState<GameSummaryCard[]>([]);
  const [quickGames, setQuickGames] = useState<GameSummaryCard[]>([]);
  const [loadingToday, setLoadingToday] = useState(true);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  // Viewing & playback controls (Court view default, clean crisp text)
  const [viewMode, setViewMode] = useState<ViewMode>('court');
  const [showSidebar, setShowSidebar] = useState(true);
  const [showShotChart, setShowShotChart] = useState(false);
  const [scanlines, setScanlines] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [playIndex, setPlayIndex] = useState(0);

  const synthRef = useRef<ChiptuneSynth | null>(null);
  if (!synthRef.current) synthRef.current = new ChiptuneSynth();

  const demoCard = useMemo(() => getDemoGameCard(), []);

  // Keep PlaybackController synced with current game ID
  const controller = useMemo(() => {
    const ctrl = new PlaybackController(snapshot, {
      mode: snapshot.phase === 'in' && !snapshot.isDemo ? 'live' : 'replay',
      speed: 1,
      loopDemo: snapshot.isDemo,
      onSound: (cue) => synthRef.current?.play(cue),
    });
    return ctrl;
    // Recreate only when switching games (snapshot.id changes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.id]);

  // Navigate with clean path URLs (/watch/game/:id, /redzone) so iMessage & Slack unfurl per-game OG previews!
  const openGame = useCallback((id: string) => {
    setRoute({ page: 'game', gameId: id });
    const target = `/watch/game/${id}`;
    if (window.location.pathname !== target || window.location.hash) {
      window.history.pushState(null, '', target);
    }
  }, []);

  const openRedZone = useCallback(() => {
    setRoute({ page: 'redzone' });
    if (window.location.pathname !== '/redzone' || window.location.hash) {
      window.history.pushState(null, '', '/redzone');
    }
  }, []);

  const goHome = useCallback(() => {
    setRoute({ page: 'home' });
    if (window.location.pathname !== '/' || window.location.hash) {
      window.history.pushState(null, '', '/');
    }
  }, []);

  const handleToggleWatch = useCallback((entry: WatchlistEntry) => {
    setWatchlist((prev) => toggleWatchlistPlayer(prev, entry));
  }, []);

  const handleShareGame = useCallback(() => {
    if (!gameId) return;
    const shareUrl = `${window.location.origin}/watch/game/${gameId}`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl);
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2000);
  }, [gameId]);

  // Upgrade legacy #/watch/game/:id links cleanly to path URLs & sync Back/Forward navigation
  useEffect(() => {
    const hash = window.location.hash || '';
    const hashGame = hash.match(/watch\/game\/([a-zA-Z0-9_-]+)/);
    if (hashGame) {
      window.history.replaceState(null, '', `/watch/game/${hashGame[1]}`);
    } else if (hash.includes('/redzone')) {
      window.history.replaceState(null, '', '/redzone');
    }

    const onNav = () => setRoute(parseCurrentRoute());
    window.addEventListener('popstate', onNav);
    window.addEventListener('hashchange', onNav);
    return () => {
      window.removeEventListener('popstate', onNav);
      window.removeEventListener('hashchange', onNav);
    };
  }, []);

  // Keep browser tab title synced with the live matchup
  useEffect(() => {
    if (route.page === 'home') {
      document.title = 'HOOPBIT.TV — 8-Bit Live NBA Broadcast';
    } else if (route.page === 'redzone') {
      document.title = '8-Bit RedZone Quad-Box — HOOPBIT.TV';
    } else if (snapshot.id === route.gameId || snapshot.isDemo) {
      const livePrefix = !snapshot.isDemo && snapshot.phase === 'in' ? 'LIVE: ' : '';
      document.title = `${livePrefix}${snapshot.away.abbr} ${snapshot.away.score} @ ${snapshot.home.abbr} ${snapshot.home.score} — HOOPBIT.TV`;
    }
  }, [route, snapshot]);

  // Sync favorite-player watchlist checker into single-game choreographer
  useEffect(() => {
    controller.choreographer.setWatchlistChecker((pid, name) =>
      isPlayerWatched(watchlist, pid, name)
    );
  }, [controller, watchlist]);

  const watchedPlayerIds = useMemo(() => {
    const s = new Set<string>();
    Object.values(snapshot.playerById).forEach((p) => {
      if (isPlayerWatched(watchlist, p.id, p.displayName || p.shortName)) {
        s.add(p.id);
      }
    });
    return s;
  }, [snapshot.playerById, watchlist]);

  // Fetch active game snapshot (demo or live/historical ESPN)
  useEffect(() => {
    if (!gameId) return;
    let cancelled = false;
    setGameError(null);

    if (gameId === DEMO_GAME_ID || gameId === 'demo') {
      const demo = createDemoSnapshot();
      setSnapshot(demo);
      setPlayIndex(0);
      setPlaying(true);
      setSpeed(1);
      setLoadingGame(false);
      return;
    }

    setLoadingGame(true);
    fetchGameSnapshot(gameId)
      .then((snap) => {
        if (cancelled) return;
        setSnapshot(snap);
        setPlayIndex(0);
        setPlaying(true);
        setSpeed(1);
        setLoadingGame(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setGameError(err instanceof Error ? err.message : 'Failed to load ESPN game');
        setLoadingGame(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameId]);

  // Poll ESPN every 6s when live, or every 20s when pregame waiting for tip-off
  useEffect(() => {
    if (!gameId || snapshot.isDemo || snapshot.phase === 'post') return;
    const pollMs = snapshot.phase === 'in' ? 6000 : 20000;
    const id = window.setInterval(() => {
      fetchGameSnapshot(snapshot.id, { bypassCache: true })
        .then((next) => {
          setSnapshot((prev) => (prev.id === next.id ? next : prev));
          controller.updateSnapshot(next);
        })
        .catch(() => {
          // Silent retry on next interval
        });
    }, pollMs);
    return () => window.clearInterval(id);
  }, [gameId, snapshot.id, snapshot.isDemo, snapshot.phase, controller]);

  // Auto-poll TODAY's live ESPN scoreboard every 30s so live games light up immediately
  useEffect(() => {
    let cancelled = false;
    const refreshToday = async (bypassCache = false) => {
      try {
        const cards = await fetchScoreboard(undefined, { bypassCache });
        if (cancelled) return;
        setTodaySlate(cards);
        setLoadingToday(false);

        const liveNow = cards.filter((c) => c.phase === 'in');
        if (liveNow.length > 0) {
          setQuickGames(liveNow.slice(0, 3));
        } else {
          const yCards = await fetchScoreboard(getYesterdayIso().replace(/-/g, '')).catch(() => []);
          if (!cancelled) {
            const nextUp = cards.slice(0, 1);
            const replays = yCards.slice(0, 2);
            setQuickGames([...nextUp, ...replays]);
          }
        }
      } catch {
        if (!cancelled) setLoadingToday(false);
      }
    };

    void refreshToday(false);
    const id = window.setInterval(() => void refreshToday(true), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  // Fetch recent games grid for Landing Page
  useEffect(() => {
    let cancelled = false;
    setLoadingRecent(true);
    fetchScoreboard(recentDate.replace(/-/g, ''))
      .then((cards) => {
        if (cancelled) return;
        setRecentGames(cards);
        setLoadingRecent(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingRecent(false);
      });
    return () => {
      cancelled = true;
    };
  }, [recentDate]);

  // Fetch ESPN daily scoreboard when selectedDate changes in TV Guide
  useEffect(() => {
    let cancelled = false;
    setLoadingSchedule(true);
    setScheduleError(null);
    const param = selectedDate.replace(/-/g, '');
    fetchScoreboard(param)
      .then((cards) => {
        if (cancelled) return;
        setSchedule(cards);
        setLoadingSchedule(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setScheduleError(err instanceof Error ? err.message : 'Failed to load schedule');
        setLoadingSchedule(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  // Apply play/pause & speed changes to controller
  useEffect(() => {
    controller.setPlaying(playing);
  }, [controller, playing]);

  useEffect(() => {
    controller.setSpeed(speed);
  }, [controller, speed]);

  const toggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      synthRef.current?.setEnabled(next);
      return next;
    });
  }, []);

  // Unlock Web Audio once on first user interaction (including iOS Safari touchend/click)
  useEffect(() => {
    const unlock = () => {
      if (synthRef.current?.unlock()) {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('touchend', unlock);
        window.removeEventListener('click', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape' && pickerOpen) {
        setPickerOpen(false);
      } else if (e.key === '1') {
        setViewMode('court');
      } else if (e.key === '2') {
        setViewMode('living');
      } else if (e.key === '3') {
        setViewMode('mini');
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'm') {
        toggleAudio();
      } else if (e.key.toLowerCase() === 's') {
        setShowShotChart((v) => !v);
      } else if (e.key.toLowerCase() === 'c') {
        setScanlines((v) => !v);
      } else if (e.key === 'ArrowRight') {
        controller.stepNext();
        setPlayIndex(controller.choreographer.getCurrentPlayIndex());
      } else if (e.key === 'ArrowLeft') {
        controller.stepPrev();
        setPlayIndex(controller.choreographer.getCurrentPlayIndex());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerOpen, toggleAudio, controller]);

  const handleFrameSync = useCallback((idx: number) => {
    setPlayIndex(idx);
  }, []);

  const handleScrub = (nextIdx: number) => {
    controller.scrubTo(nextIdx);
    setPlayIndex(nextIdx);
  };

  const isLiveBroadcast = !snapshot.isDemo && snapshot.phase === 'in';
  const totalPlays = snapshot.plays.length;

  return (
    <div className="app-root">
      {/* Retro Top Header Bar */}
      <header className="top-bar">
        <div className="brand-group">
          <button className="brand-logo" onClick={goHome} title="Back to Home / All Games">
            <span className="logo-ball" aria-hidden="true" />
            <span>HOOPBIT.TV</span>
          </button>
          {route.page !== 'home' ? (
            <button className="retro-btn sm" onClick={goHome}>
              ← ALL GAMES
            </button>
          ) : (
            <span className="brand-tagline">8-BIT NBA BROADCAST</span>
          )}
        </div>

        {/* Quick Live/Demo Channel Strip */}
        <div className="quick-channels">
          <button
            className={`retro-btn sm redzone-btn ${route.page === 'redzone' ? 'active' : ''}`}
            onClick={openRedZone}
            title="Watch 2–4 NBA games side-by-side"
          >
            ⊞ QUAD-BOX
          </button>
          <button
            className={`channel-pill ${gameId === DEMO_GAME_ID ? 'active' : ''}`}
            onClick={() => openGame(DEMO_GAME_ID)}
          >
            <span className="pill-dot demo" />
            DEMO #999000
          </button>
          {quickGames.map((g) => (
            <button
              key={g.id}
              className={`channel-pill ${gameId === g.id ? 'active' : ''}`}
              onClick={() => openGame(g.id)}
              title={`${g.away.name} at ${g.home.name} (${g.shortDetail})`}
            >
              <span className={`pill-dot ${g.phase === 'in' ? 'live' : g.phase === 'pre' ? 'pre' : ''}`} />
              <span>{g.away.abbr} @ {g.home.abbr}</span>
              <span className="pill-score">
                {g.phase === 'in'
                  ? `LIVE ${g.away.score}-${g.home.score}`
                  : g.phase === 'pre'
                    ? g.shortDetail.replace(/^\d+\/\d+\s*-\s*/, '')
                    : `RPLY ${g.away.score}-${g.home.score}`}
              </span>
            </button>
          ))}
          <button className="retro-btn accent sm" onClick={() => setPickerOpen(true)}>
            TV GUIDE ({todaySlate.filter((g) => g.phase === 'in').length > 0
              ? `${todaySlate.filter((g) => g.phase === 'in').length} LIVE`
              : `${todaySlate.length} TODAY`})
          </button>
        </div>

        {/* View Mode Switcher (only shown while watching a game) */}
        {gameId && (
          <div className="mode-switch">
            <button
              className={`mode-btn ${viewMode === 'court' ? 'active' : ''}`}
              onClick={() => setViewMode('court')}
              title="Court Focus View (1)"
            >
              1 COURT
            </button>
            <button
              className={`mode-btn ${viewMode === 'living' ? 'active' : ''}`}
              onClick={() => setViewMode('living')}
              title="Living Room CRT View (2)"
            >
              2 ROOM
            </button>
            <button
              className={`mode-btn hide-mobile ${viewMode === 'mini' ? 'active' : ''}`}
              onClick={() => setViewMode('mini')}
              title="Mini-Player Corner Widget (3)"
            >
              3 MINI
            </button>
            <button
              className={`mode-btn ${showSidebar ? 'active' : ''}`}
              onClick={() => setShowSidebar((v) => !v)}
              title="Toggle Box Score & Fun Stats Sidebar"
            >
              STATS
            </button>
          </div>
        )}
      </header>

      {/* Landing Page vs. Multi-Game Quad-Box vs. Single-Game Broadcast Room */}
      {route.page === 'home' ? (
        <LandingPage
          todayGames={todaySlate}
          recentGames={recentGames}
          recentDate={recentDate}
          demoCard={demoCard}
          loadingToday={loadingToday}
          loadingRecent={loadingRecent}
          onSelectGame={openGame}
          onOpenRedZone={openRedZone}
          onChangeRecentDate={setRecentDate}
        />
      ) : route.page === 'redzone' ? (
        <QuadBoxView
          todayGames={todaySlate}
          recentGames={recentGames}
          demoCard={demoCard}
          watchlist={watchlist}
          audioEnabled={audioEnabled}
          synth={synthRef.current!}
          onToggleAudio={toggleAudio}
          onExpandGame={openGame}
          onBackHome={goHome}
        />
      ) : (
        <main className={`main-layout ${showSidebar && viewMode !== 'mini' ? 'with-sidebar' : ''}`}>
          <section className="stage-column">
            {loadingGame && (
              <div className="status-toast">LOADING ESPN PLAY-BY-PLAY FOR GAME #{gameId}…</div>
            )}
            {gameError && (
              <div className="status-toast error">
                {gameError} —{' '}
                <button className="inline-link" onClick={() => openGame(DEMO_GAME_ID)}>
                  Switch to Demo #999000
                </button>
              </div>
            )}

          <div className="stage-sticky-wrap">
            <LivingRoomFrame
              mode={viewMode}
              snapshot={snapshot}
              audioEnabled={audioEnabled}
              scanlines={scanlines}
              onToggleAudio={toggleAudio}
              onToggleScanlines={() => setScanlines((v) => !v)}
              onChangeMode={setViewMode}
              onOpenChannels={() => setPickerOpen(true)}
            >
              <GameCanvas
                snapshot={snapshot}
                controller={controller}
                showShotChart={showShotChart}
                scanlines={scanlines}
                isLive={isLiveBroadcast}
                watchedPlayerIds={watchedPlayerIds}
                onFrameSync={handleFrameSync}
              />
            </LivingRoomFrame>
          </div>

          {/* Retro VCR / Broadcast Transport Deck */}
          <div className="transport-deck">
            <div className="transport-left">
              <button
                className="retro-btn sm"
                onClick={() => {
                  controller.stepPrev();
                  setPlayIndex(controller.choreographer.getCurrentPlayIndex());
                }}
                disabled={totalPlays === 0}
                title="Previous Play (←)"
              >
                ⏮
              </button>
              <button
                className={`retro-btn sm ${playing ? 'accent' : ''}`}
                onClick={() => setPlaying((p) => !p)}
                disabled={totalPlays === 0}
                title="Play / Pause (Space)"
              >
                {playing ? '❚❚ PAUSE' : '▶ PLAY'}
              </button>
              <button
                className="retro-btn sm"
                onClick={() => {
                  controller.stepNext();
                  setPlayIndex(controller.choreographer.getCurrentPlayIndex());
                }}
                disabled={totalPlays === 0}
                title="Next Play (→)"
              >
                ⏭
              </button>

              {!isLiveBroadcast ? (
                <div className="speed-group">
                  {[1, 2, 4].map((sp) => (
                    <button
                      key={sp}
                      className={`retro-btn sm ${speed === sp ? 'active' : ''}`}
                      onClick={() => setSpeed(sp)}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  className="retro-btn sm live-btn"
                  onClick={() => controller.setMode('live')}
                >
                  ● SYNC LIVE
                </button>
              )}
            </div>

            <div className="scrubber-wrap">
              <span className="scrub-label">
                PLAY {totalPlays > 0 ? Math.max(1, playIndex + 1) : 0}/{totalPlays}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0, totalPlays - 1)}
                value={Math.max(0, playIndex)}
                disabled={totalPlays === 0}
                onChange={(e) => handleScrub(Number(e.target.value))}
                className="retro-slider"
                aria-label="Play timeline scrubber"
              />
            </div>

            <div className="transport-right">
              <button
                className={`retro-btn sm ${showShotChart ? 'active' : ''}`}
                onClick={() => setShowShotChart((v) => !v)}
                title="Toggle Shot Chart Overlay (S)"
              >
                SHOTS
              </button>
              <button
                className={`retro-btn sm ${scanlines ? 'active' : ''}`}
                onClick={() => setScanlines((v) => !v)}
                title="Toggle CRT Scanlines (C)"
              >
                CRT
              </button>
              <button
                className={`retro-btn sm ${audioEnabled ? 'active' : ''}`}
                onClick={toggleAudio}
                title={audioEnabled ? 'Mute Audio (M)' : 'Unmute Audio (M)'}
              >
                {audioEnabled ? '🔊 SOUND' : '🔇 MUTED'}
              </button>
              <button
                className={`retro-btn sm ${shareCopied ? 'active' : ''}`}
                onClick={handleShareGame}
                title="Copy shareable game link with live iMessage preview"
              >
                {shareCopied ? '✓ COPIED!' : '🔗 SHARE'}
              </button>
            </div>
          </div>
        </section>

        {showSidebar && viewMode !== 'mini' && (
          <div className="sidebar-slot">
            <GameSidebar
              snapshot={snapshot}
              currentPlayIndex={playIndex}
              watchlist={watchlist}
              onToggleWatch={handleToggleWatch}
              onJumpToPlay={handleScrub}
            />
          </div>
        )}
      </main>
      )}

      <GamePicker
        open={pickerOpen}
        activeGameId={gameId ?? ''}
        selectedDate={selectedDate}
        games={schedule}
        todaySlate={todaySlate}
        demoCard={demoCard}
        loading={loadingSchedule}
        error={scheduleError}
        onSelectDate={setSelectedDate}
        onSelectGame={openGame}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}

export default App;
