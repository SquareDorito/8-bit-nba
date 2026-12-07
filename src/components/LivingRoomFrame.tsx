import type { ReactNode } from 'react';
import type { GameFeedSnapshot } from '../data/types';

export type ViewMode = 'living' | 'court' | 'mini';

interface LivingRoomFrameProps {
  mode: ViewMode;
  snapshot: GameFeedSnapshot;
  audioEnabled: boolean;
  scanlines: boolean;
  onToggleAudio: () => void;
  onToggleScanlines: () => void;
  onChangeMode: (mode: ViewMode) => void;
  onOpenChannels: () => void;
  children: ReactNode;
}

export function LivingRoomFrame({
  mode,
  snapshot,
  audioEnabled,
  scanlines,
  onToggleAudio,
  onToggleScanlines,
  onChangeMode,
  onOpenChannels,
  children,
}: LivingRoomFrameProps) {
  const glowColor = snapshot.home.color || '#2563eb';

  if (mode === 'mini') {
    return (
      <div className="mini-stage-backdrop">
        <div className="mini-hint-card">
          <div className="pixel-title-sm">MINI-PLAYER ACTIVE</div>
          <p className="retro-copy">
            Your 8-bit game is tucked into the bottom-right corner for cozy multitasking.
            Switch back anytime with keys <kbd>1</kbd> Court Focus or <kbd>2</kbd> Living Room.
          </p>
          <div className="mini-hint-actions">
            <button className="retro-btn" onClick={() => onChangeMode('court')}>
              [1] COURT FOCUS
            </button>
            <button className="retro-btn" onClick={() => onChangeMode('living')}>
              [2] LIVING ROOM
            </button>
            <button className="retro-btn accent" onClick={onOpenChannels}>
              TV GUIDE
            </button>
          </div>
        </div>

        <aside
          className="mini-player-dock"
          style={{ ['--team-glow' as string]: glowColor }}
        >
          <div className="mini-player-bar">
            <span className="mini-title">
              HOOPBIT • {snapshot.away.abbr} @ {snapshot.home.abbr}
            </span>
            <div className="mini-bar-btns">
              <button
                className="mini-icon-btn"
                onClick={onToggleAudio}
                title={audioEnabled ? 'Mute Audio' : 'Unmute Audio'}
              >
                {audioEnabled ? '🔊 SOUND' : '🔇 MUTED'}
              </button>
              <button
                className="mini-icon-btn"
                onClick={() => onChangeMode('court')}
                title="Expand to Court Focus"
              >
                EXPAND
              </button>
            </div>
          </div>
          <div className="mini-canvas-wrap">{children}</div>
        </aside>
      </div>
    );
  }

  if (mode === 'court') {
    return (
      <div
        className="court-focus-shell"
        style={{ ['--team-glow' as string]: glowColor }}
      >
        <div className="court-focus-bezel">{children}</div>
      </div>
    );
  }

  // Default: Cozy Pixel-Inspired Retro CRT Living Room!
  return (
    <div
      className="living-room-scene"
      style={{ ['--team-glow' as string]: glowColor }}
    >
      {/* Ambient evening room wallpaper & warm desk lamp */}
      <div className="room-wallpaper" aria-hidden="true">
        <div className="room-poster">
          <div className="poster-ring" />
          <span>8-BIT</span>
          <span>HOOPS</span>
        </div>
        <div className="room-lamp">
          <div className="lamp-shade" />
          <div className="lamp-glow" />
          <div className="lamp-stem" />
        </div>
      </div>

      {/* Classic Woodgrain & Charcoal CRT TV Cabinet */}
      <div className="crt-cabinet">
        <div className="crt-bezel-inner">
          <div className="crt-glass-wrap">{children}</div>

          <div className="crt-side-panel">
            <div className="crt-brand">HOOPBIT</div>
            <div className="crt-channel-readout">
              CH {snapshot.isDemo ? '99' : snapshot.id.slice(-2)}
            </div>

            <button
              className="crt-knob-btn"
              onClick={onOpenChannels}
              title="Switch Game / Channel Guide"
            >
              <span className="knob-dial" />
              <span className="knob-label">CH</span>
            </button>

            <button
              className={`crt-knob-btn ${audioEnabled ? 'active' : ''}`}
              onClick={onToggleAudio}
              title={audioEnabled ? 'Mute Audio (M)' : 'Unmute Audio (M)'}
            >
              <span className="knob-dial" />
              <span className="knob-label">{audioEnabled ? 'SOUND' : 'MUTED'}</span>
            </button>

            <button
              className={`crt-push-btn ${scanlines ? 'active' : ''}`}
              onClick={onToggleScanlines}
              title="Toggle CRT Scanlines (C)"
            >
              CRT
            </button>

            <div className="crt-speaker-grille" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>

            <div className="crt-power-row">
              <span className="power-led" />
              <span>PWR</span>
            </div>
          </div>
        </div>

        {/* TV Console Shelf + Retro Game Cartridge */}
        <div className="tv-stand">
          <div className="retro-console">
            <div className="console-cartridge">
              <span className="cart-chip" style={{ background: snapshot.away.color }} />
              <span className="cart-label">
                {snapshot.isDemo
                  ? 'CART #999000'
                  : `${snapshot.away.abbr} @ ${snapshot.home.abbr}`}
              </span>
              <span className="cart-chip" style={{ background: snapshot.home.color }} />
            </div>
            <div className="console-body">
              <span className="console-led" />
              <span className="console-name">HOOP-ENTERTAINMENT SYSTEM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
