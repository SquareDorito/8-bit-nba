import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChiptuneSynth } from '../audio/chiptune';
import { createDemoSnapshot, DEMO_GAME_ID } from '../data/demoGame';
import { fetchGameSnapshot } from '../data/espnProvider';
import type { GameFeedSnapshot, GameSummaryCard } from '../data/types';
import { isPlayerWatched, type WatchlistEntry } from '../data/watchlist';
import { PlaybackController } from '../engine/playbackController';
import { GameCanvas } from './GameCanvas';

interface QuadTileProps {
  gameId: string;
  slotIndex: number;
  allOptions: GameSummaryCard[];
  audioFocused: boolean;
  globalAudioEnabled: boolean;
  replaySpeed: number;
  watchlist: WatchlistEntry[];
  synth: ChiptuneSynth;
  canRemove: boolean;
  onFocusAudio: () => void;
  onChangeGame: (nextId: string) => void;
  onExpandGame: (id: string) => void;
  onRemove: () => void;
}

function QuadTile({
  gameId,
  slotIndex,
  allOptions,
  audioFocused,
  globalAudioEnabled,
  replaySpeed,
  watchlist,
  synth,
  canRemove,
  onFocusAudio,
  onChangeGame,
  onExpandGame,
  onRemove,
}: QuadTileProps) {
  const [snapshot, setSnapshot] = useState<GameFeedSnapshot>(() => createDemoSnapshot());
  const [loading, setLoading] = useState(gameId !== DEMO_GAME_ID);
  const [err, setErr] = useState<string | null>(null);

  const audioActiveRef = useRef(audioFocused && globalAudioEnabled);
  audioActiveRef.current = audioFocused && globalAudioEnabled;

  useEffect(() => {
    let cancelled = false;
    setErr(null);

    if (gameId === DEMO_GAME_ID) {
      setSnapshot(createDemoSnapshot());
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchGameSnapshot(gameId)
      .then((snap) => {
        if (cancelled) return;
        setSnapshot(snap);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setErr(e instanceof Error ? e.message : 'Load failed');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameId]);

  const controller = useMemo(() => {
    return new PlaybackController(snapshot, {
      mode: snapshot.phase === 'in' && !snapshot.isDemo ? 'live' : 'replay',
      speed: replaySpeed,
      loopDemo: true,
      onSound: (cue) => {
        // Favorite star alerts ring across all tiles if audio is on; regular game SFX play only on focused tile
        if (globalAudioEnabled && (audioActiveRef.current || cue === 'star_alert')) {
          synth.play(cue);
        }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.id]);

  // Keep replay speed & watchlist synced
  useEffect(() => {
    controller.setSpeed(replaySpeed);
  }, [controller, replaySpeed]);

  useEffect(() => {
    controller.choreographer.setWatchlistChecker((pid, name) =>
      isPlayerWatched(watchlist, pid, name)
    );
  }, [controller, watchlist]);

  // Live poll ESPN for active / pregame games in this tile
  useEffect(() => {
    if (snapshot.isDemo || snapshot.phase === 'post') return;
    const pollMs = snapshot.phase === 'in' ? 6000 : 20000;
    const id = window.setInterval(() => {
      fetchGameSnapshot(snapshot.id, { bypassCache: true })
        .then((next) => {
          setSnapshot((prev) => (prev.id === next.id ? next : prev));
          controller.updateSnapshot(next);
        })
        .catch(() => {});
    }, pollMs);
    return () => window.clearInterval(id);
  }, [snapshot.id, snapshot.isDemo, snapshot.phase, controller]);

  const watchedPlayerIds = useMemo(() => {
    const s = new Set<string>();
    Object.values(snapshot.playerById).forEach((p) => {
      if (isPlayerWatched(watchlist, p.id, p.displayName || p.shortName)) {
        s.add(p.id);
      }
    });
    return s;
  }, [snapshot.playerById, watchlist]);

  const isLive = !snapshot.isDemo && snapshot.phase === 'in';

  return (
    <div className={`quad-tile ${audioFocused ? 'audio-focused' : ''}`}>
      <div className="quad-tile-header">
        <div className="quad-tile-left">
          <span className="quad-slot-num">CH {slotIndex + 1}</span>
          <select
            className="quad-select"
            value={gameId}
            onChange={(e) => onChangeGame(e.target.value)}
            aria-label={`Select game for Channel ${slotIndex + 1}`}
          >
            {allOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.isDemo
                  ? '#999000 DEMO — LAL @ BOS'
                  : `${opt.away.abbr} @ ${opt.home.abbr} (${
                      opt.phase === 'in'
                        ? `LIVE ${opt.away.score}-${opt.home.score}`
                        : opt.phase === 'post'
                          ? `RPLY ${opt.away.score}-${opt.home.score}`
                          : opt.shortDetail
                    })`}
              </option>
            ))}
          </select>
        </div>

        <div className="quad-tile-actions">
          <button
            className={`retro-btn sm ${audioFocused ? 'active' : ''}`}
            onClick={onFocusAudio}
            title="Focus Audio on this Game"
          >
            {audioFocused ? '🔊 AUDIO' : '🔇'}
          </button>
          <button
            className="retro-btn sm"
            onClick={() => onExpandGame(gameId)}
            title="Expand to Single-Game Broadcast"
          >
            ↗ FULL
          </button>
          {canRemove && (
            <button className="retro-btn sm" onClick={onRemove} title="Remove Game Tile">
              ×
            </button>
          )}
        </div>
      </div>

      <div className="quad-canvas-wrap" onClick={onFocusAudio}>
        {loading && <div className="quad-loading">TUNING GAME #{gameId}…</div>}
        {err && <div className="quad-loading error">{err}</div>}
        <GameCanvas
          snapshot={snapshot}
          controller={controller}
          showShotChart={false}
          scanlines={false}
          isLive={isLive}
          watchedPlayerIds={watchedPlayerIds}
          targetFps={20}
        />
      </div>
    </div>
  );
}

interface QuadBoxViewProps {
  todayGames: GameSummaryCard[];
  recentGames: GameSummaryCard[];
  demoCard: GameSummaryCard;
  watchlist: WatchlistEntry[];
  audioEnabled: boolean;
  synth: ChiptuneSynth;
  onToggleAudio: () => void;
  onExpandGame: (id: string) => void;
  onBackHome: () => void;
}

export function QuadBoxView({
  todayGames,
  recentGames,
  demoCard,
  watchlist,
  audioEnabled,
  synth,
  onToggleAudio,
  onExpandGame,
  onBackHome,
}: QuadBoxViewProps) {
  const allOptions = useMemo(() => {
    const map = new Map<string, GameSummaryCard>();
    map.set(demoCard.id, demoCard);
    todayGames.forEach((g) => map.set(g.id, g));
    recentGames.forEach((g) => {
      if (!map.has(g.id)) map.set(g.id, g);
    });
    return Array.from(map.values());
  }, [demoCard, todayGames, recentGames]);

  const computeDefaultSlots = (): string[] => {
    const live = todayGames.filter((g) => g.phase === 'in').map((g) => g.id);
    if (live.length >= 2) return live.slice(0, 4);
    const recent = recentGames.map((g) => g.id);
    const pool = [...live, DEMO_GAME_ID, ...recent, ...todayGames.map((g) => g.id)];
    const unique = Array.from(new Set(pool));
    return unique.slice(0, Math.min(4, Math.max(2, unique.length)));
  };

  const [slots, setSlots] = useState<string[]>(() => computeDefaultSlots());
  const [audioSlot, setAudioSlot] = useState(0);
  const [replaySpeed, setReplaySpeed] = useState(2);

  // When recent/today games finish loading initially, fill up to 4 tiles automatically if still at <=2
  useEffect(() => {
    if (slots.length < 4 && allOptions.length >= 4) {
      setSlots((prev) => {
        if (prev.length >= 4) return prev;
        const set = new Set(prev);
        const next = [...prev];
        for (const opt of allOptions) {
          if (next.length >= 4) break;
          if (!set.has(opt.id)) {
            set.add(opt.id);
            next.push(opt.id);
          }
        }
        return next;
      });
    }
  }, [allOptions, slots.length]);

  const addSlot = () => {
    if (slots.length >= 4) return;
    const used = new Set(slots);
    const pick = allOptions.find((o) => !used.has(o.id)) ?? demoCard;
    setSlots((prev) => [...prev, pick.id]);
  };

  const removeSlot = (idx: number) => {
    if (slots.length <= 2) return;
    setSlots((prev) => prev.filter((_, i) => i !== idx));
    setAudioSlot((cur) => (cur >= idx ? Math.max(0, cur - 1) : cur));
  };

  const updateSlot = (idx: number, nextId: string) => {
    setSlots((prev) => prev.map((id, i) => (i === idx ? nextId : id)));
  };

  const liveCount = todayGames.filter((g) => g.phase === 'in').length;

  return (
    <main className="quad-root">
      <div className="quad-toolbar">
        <div className="quad-toolbar-left">
          <span className="badge badge-live">8-BIT REDZONE</span>
          <h1 className="quad-title">MULTI-GAME QUAD-BOX</h1>
          <span className="quad-meta">
            {liveCount > 0
              ? `${liveCount} live NBA game${liveCount > 1 ? 's' : ''} on air`
              : 'Click any tile to focus audio • ★ Favorite alerts ring across all tiles'}
          </span>
        </div>

        <div className="quad-toolbar-right">
          <div className="speed-group">
            {[1, 2, 4].map((sp) => (
              <button
                key={sp}
                className={`retro-btn sm ${replaySpeed === sp ? 'active' : ''}`}
                onClick={() => setReplaySpeed(sp)}
                title="Replay speed for non-live tiles"
              >
                {sp}x
              </button>
            ))}
          </div>
          {slots.length < 4 && (
            <button className="retro-btn sm accent" onClick={addSlot}>
              + ADD GAME ({slots.length}/4)
            </button>
          )}
          <button
            className={`retro-btn sm ${audioEnabled ? 'active' : ''}`}
            onClick={onToggleAudio}
          >
            {audioEnabled ? '🔊 SOUND' : '🔇 MUTED'}
          </button>
          <button className="retro-btn sm" onClick={onBackHome}>
            ← ALL GAMES
          </button>
        </div>
      </div>

      <div className={`quad-grid tiles-${slots.length}`}>
        {slots.map((gid, idx) => (
          <QuadTile
            key={`${idx}-${gid}`}
            gameId={gid}
            slotIndex={idx}
            allOptions={allOptions}
            audioFocused={audioSlot === idx}
            globalAudioEnabled={audioEnabled}
            replaySpeed={replaySpeed}
            watchlist={watchlist}
            synth={synth}
            canRemove={slots.length > 2}
            onFocusAudio={() => setAudioSlot(idx)}
            onChangeGame={(nextId) => updateSlot(idx, nextId)}
            onExpandGame={onExpandGame}
            onRemove={() => removeSlot(idx)}
          />
        ))}
      </div>
    </main>
  );
}
