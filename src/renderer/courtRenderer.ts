import type { GameFeedSnapshot } from '../data/types';
import type { SimulationState } from '../engine/choreographer';
import {
  CANVAS_H,
  CANVAS_W,
  COURT_LEN,
  COURT_WID,
  LEFT_RIM,
  projectCourt,
  RIGHT_RIM,
  RIM_HEIGHT_FT,
} from '../engine/courtGeometry';
import { drawPixelBall, drawPixelPlayer } from './pixelSprites';

export const HUD_SCALE = 2;
export const DISPLAY_W = CANVAS_W * HUD_SCALE; // 768
export const DISPLAY_H = CANVAS_H * HUD_SCALE; // 432

const UI_FONT = '"Pixelify Sans", "SF Mono", Menlo, ui-monospace, monospace';

export interface RenderOptions {
  showShotChart: boolean;
  isLive: boolean;
  watchedPlayerIds?: Set<string>;
}

// Reusable 384x216 offscreen buffer for chunky 8-bit world rendering
let pixelBuffer: HTMLCanvasElement | null = null;
let pixelCtx: CanvasRenderingContext2D | null = null;

function getPixelBuffer(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  if (!pixelBuffer) {
    pixelBuffer = document.createElement('canvas');
    pixelBuffer.width = CANVAS_W;
    pixelBuffer.height = CANVAS_H;
    pixelCtx = pixelBuffer.getContext('2d', { alpha: false });
  }
  if (!pixelCtx) return null;
  return { canvas: pixelBuffer, ctx: pixelCtx };
}

// Per-game static court cache (supports up to 6 simultaneous games for Quad-Box!)
const courtCaches = new Map<string, HTMLCanvasElement>();

function getOrCreateCourtCache(
  key: string,
  drawFn: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const hit = courtCaches.get(key);
  if (hit) return hit;

  if (courtCaches.size >= 6) {
    const oldest = courtCaches.keys().next().value;
    if (oldest) courtCaches.delete(oldest);
  }
  const c = document.createElement('canvas');
  c.width = CANVAS_W;
  c.height = CANVAS_H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx);
  courtCaches.set(key, c);
  return c;
}

function drawProjectedPolygon(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fill?: string,
  stroke?: string
): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const p = projectCourt(x, y, 0);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  });
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawProjectedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string
): void {
  const a = projectCourt(x1, y1, 0);
  const b = projectCourt(x2, y2, 0);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(Math.round(a.sx) + 0.5, Math.round(a.sy) + 0.5);
  ctx.lineTo(Math.round(b.sx) + 0.5, Math.round(b.sy) + 0.5);
  ctx.stroke();
}

function drawProjectedCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radiusFt: number,
  stroke: string,
  fill?: string
): void {
  const steps = 24;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const ang = (Math.PI * 2 * i) / steps;
    const p = projectCourt(cx + Math.cos(ang) * radiusFt, cy + Math.sin(ang) * radiusFt, 0);
    if (i === 0) ctx.moveTo(p.sx, p.sy);
    else ctx.lineTo(p.sx, p.sy);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawThreePointArc(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  stroke: string
): void {
  const rim = side === 'left' ? LEFT_RIM : RIGHT_RIM;
  const dir = side === 'left' ? 1 : -1;
  const cornerEnd = side === 'left' ? 14 : COURT_LEN - 14;

  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.beginPath();

  const cTopStart = projectCourt(side === 'left' ? 0 : COURT_LEN, 3, 0);
  const cTopEnd = projectCourt(cornerEnd, 3, 0);
  ctx.moveTo(cTopStart.sx, cTopStart.sy);
  ctx.lineTo(cTopEnd.sx, cTopEnd.sy);

  const r = 23.75;
  const startAngle = -Math.asin(22 / r);
  const endAngle = Math.asin(22 / r);
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const ang = startAngle + ((endAngle - startAngle) * i) / steps;
    const x = rim.x + dir * Math.cos(ang) * r;
    const y = rim.y + Math.sin(ang) * r;
    const p = projectCourt(x, y, 0);
    ctx.lineTo(p.sx, p.sy);
  }

  const cBotStart = projectCourt(side === 'left' ? 0 : COURT_LEN, 47, 0);
  ctx.lineTo(cBotStart.sx, cBotStart.sy);
  ctx.stroke();
}

function drawBleachers(
  ctx: CanvasRenderingContext2D,
  snapshot: GameFeedSnapshot,
  state: SimulationState
): void {
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 22, CANVAS_W, 54);

  // Subtle arena spotlight beams
  ctx.fillStyle = 'rgba(255, 248, 220, 0.04)';
  for (let i = 0; i < 4; i++) {
    const sx = 54 + i * 92;
    ctx.beginPath();
    ctx.moveTo(sx - 6, 22);
    ctx.lineTo(sx + 6, 22);
    ctx.lineTo(sx + 34, 72);
    ctx.lineTo(sx - 34, 72);
    ctx.closePath();
    ctx.fill();
  }

  const rows = [
    { y: 31, step: 7, bg: '#111827' },
    { y: 41, step: 7, bg: '#161f33' },
    { y: 51, step: 6, bg: '#1c2740' },
  ];

  const palette = [
    snapshot.home.color,
    snapshot.home.altColor,
    snapshot.away.color,
    '#334155',
    '#475569',
    '#64748b',
  ];

  rows.forEach((row, rIdx) => {
    ctx.fillStyle = row.bg;
    ctx.fillRect(0, row.y, CANVAS_W, 9);
    for (let x = 8; x < CANVAS_W - 8; x += row.step) {
      const seed = (x * 13 + rIdx * 37) % 97;
      if (seed % 7 === 0) continue;
      const cheerJump =
        state.crowdExcitement > 0.4 &&
        Math.sin(state.elapsed * (9 + state.crowdExcitement * 7) + seed) > 0.35
          ? -2
          : 0;
      const shirt = palette[seed % palette.length];
      ctx.fillStyle = shirt;
      ctx.fillRect(x, row.y + 3 + cheerJump, 4, 4);
      ctx.fillStyle = seed % 2 === 0 ? '#e2b494' : '#9c6644';
      ctx.fillRect(x + 1, row.y + 1 + cheerJump, 2, 2);
    }
  });

  // Courtside LED ribbon backing (text drawn crisply in 2x HUD pass)
  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 60, CANVAS_W, 11);
  ctx.fillStyle = snapshot.home.color;
  ctx.fillRect(0, 60, CANVAS_W, 1);
  ctx.fillRect(0, 70, CANVAS_W, 1);
}

function drawCourt(
  ctx: CanvasRenderingContext2D,
  snapshot: GameFeedSnapshot,
  state: SimulationState,
  showShotChart: boolean
): void {
  ctx.fillStyle = '#151c2e';
  ctx.fillRect(0, 71, CANVAS_W, 126);

  // Outer team-tinted apron border
  drawProjectedPolygon(
    ctx,
    [
      [-3, -2],
      [COURT_LEN + 3, -2],
      [COURT_LEN + 3, COURT_WID + 2],
      [-3, COURT_WID + 2],
    ],
    snapshot.home.color
  );

  // Main hardwood floor
  drawProjectedPolygon(
    ctx,
    [
      [0, 0],
      [COURT_LEN, 0],
      [COURT_LEN, COURT_WID],
      [0, COURT_WID],
    ],
    '#d99b52'
  );

  // Maple plank stripes
  for (let strip = 0; strip < 10; strip++) {
    if (strip % 2 === 0) continue;
    const y0 = strip * 5;
    drawProjectedPolygon(
      ctx,
      [
        [0, y0],
        [COURT_LEN, y0],
        [COURT_LEN, y0 + 5],
        [0, y0 + 5],
      ],
      '#cf9046'
    );
  }

  // Painted keys
  const paintFill = snapshot.home.color;
  drawProjectedPolygon(
    ctx,
    [
      [0, 17],
      [19, 17],
      [19, 33],
      [0, 33],
    ],
    paintFill,
    '#fff7ed'
  );
  drawProjectedPolygon(
    ctx,
    [
      [COURT_LEN - 19, 17],
      [COURT_LEN, 17],
      [COURT_LEN, 33],
      [COURT_LEN - 19, 33],
    ],
    paintFill,
    '#fff7ed'
  );

  // Court boundaries & center circle
  drawProjectedPolygon(
    ctx,
    [
      [0, 0],
      [COURT_LEN, 0],
      [COURT_LEN, COURT_WID],
      [0, COURT_WID],
    ],
    undefined,
    '#fff7ed'
  );

  drawProjectedLine(ctx, 47, 0, 47, COURT_WID, '#fff7ed');
  drawProjectedCircle(ctx, 47, 25, 6, '#fff7ed', snapshot.home.color);
  drawProjectedCircle(ctx, 47, 25, 2.2, snapshot.home.altColor);

  drawProjectedCircle(ctx, 19, 25, 6, '#fff7ed');
  drawProjectedCircle(ctx, COURT_LEN - 19, 25, 6, '#fff7ed');
  drawThreePointArc(ctx, 'left', '#fff7ed');
  drawThreePointArc(ctx, 'right', '#fff7ed');

  // Optional Shot Chart overlay
  if (showShotChart) {
    for (const m of state.shotMarkers) {
      const p = projectCourt(m.x, m.y, 0.2);
      const sx = Math.round(p.sx);
      const sy = Math.round(p.sy);
      if (m.made) {
        ctx.fillStyle = '#15803d';
        ctx.fillRect(sx - 2, sy - 2, 5, 5);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      } else {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(sx - 1, sy - 1, 1, 1);
        ctx.fillRect(sx + 1, sy - 1, 1, 1);
        ctx.fillRect(sx, sy, 1, 1);
        ctx.fillRect(sx - 1, sy + 1, 1, 1);
        ctx.fillRect(sx + 1, sy + 1, 1, 1);
      }
    }
  }
}

function drawHoop(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  ripple: number,
  elapsed: number
): void {
  const rim = side === 'left' ? LEFT_RIM : RIGHT_RIM;
  const baseX = side === 'left' ? -1.5 : COURT_LEN + 1.5;
  const boardX = side === 'left' ? 4 : COURT_LEN - 4;

  const base = projectCourt(baseX, 25, 0);
  const stanchionTop = projectCourt(baseX, 25, RIM_HEIGHT_FT + 1.5);
  const boardBot = projectCourt(boardX, 25, RIM_HEIGHT_FT - 0.5);
  const boardTop = projectCourt(boardX, 25, RIM_HEIGHT_FT + 3.8);
  const rimPt = projectCourt(rim.x, rim.y, RIM_HEIGHT_FT);

  ctx.fillStyle = '#334155';
  ctx.fillRect(
    Math.round(base.sx) - 2,
    Math.round(stanchionTop.sy),
    4,
    Math.round(base.sy - stanchionTop.sy)
  );
  ctx.fillStyle = '#475569';
  ctx.fillRect(
    Math.round(base.sx) - 1,
    Math.round(stanchionTop.sy),
    1,
    Math.round(base.sy - stanchionTop.sy)
  );

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(stanchionTop.sx, stanchionTop.sy + 2);
  ctx.lineTo(boardTop.sx, (boardTop.sy + boardBot.sy) * 0.5);
  ctx.stroke();

  const bx = Math.round(boardTop.sx) - 2;
  const by = Math.round(boardTop.sy);
  const bh = Math.max(10, Math.round(boardBot.sy - boardTop.sy));
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.fillRect(bx, by, 4, bh);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, 3, bh - 1);

  ctx.fillStyle = '#ef4444';
  ctx.fillRect(bx + 1, by + bh - 5, 2, 3);

  const rx = Math.round(rimPt.sx);
  const ry = Math.round(rimPt.sy);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(rx - 4, ry, 8, 2);

  const sway = ripple > 0 ? Math.round(Math.sin(elapsed * 32) * ripple * 2.5) : 0;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rx - 3, ry + 2);
  ctx.lineTo(rx - 2 + sway, ry + 7);
  ctx.moveTo(rx, ry + 2);
  ctx.lineTo(rx + sway, ry + 8);
  ctx.moveTo(rx + 3, ry + 2);
  ctx.lineTo(rx + 2 + sway, ry + 7);
  ctx.moveTo(rx - 2 + sway * 0.5, ry + 5);
  ctx.lineTo(rx + 2 + sway * 0.5, ry + 5);
  ctx.stroke();
}

/* ============================================================================
 * PASS 2: CRISP 2x HI-RES HUD & OVERLAYS (768 x 432)
 * Keeps chunky 8-bit sprites while making every word & number razor sharp!
 * ============================================================================ */

function drawCrispLedAndCenterText(
  ctx: CanvasRenderingContext2D,
  snapshot: GameFeedSnapshot,
  state: SimulationState,
  shakeX: number,
  shakeY: number,
  watchedPlayerIds?: Set<string>
): void {
  ctx.save();
  ctx.translate(shakeX * HUD_SCALE, shakeY * HUD_SCALE);

  // Scrolling LED arena ribbon text (y: 120..142)
  const ribbonMsg =
    state.crowdExcitement > 0.65
      ? `*** MAKE SOME NOISE!! ${snapshot.home.name.toUpperCase()} ARENA ***     `
      : `HOOPBIT.TV  •  ${snapshot.away.abbr} @ ${snapshot.home.abbr}  •  ${(
          snapshot.venue ?? '8-BIT ARENA'
        ).toUpperCase()}  •     `;
  const offset = Math.floor(state.elapsed * 46) % 420;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 122, DISPLAY_W, 18);
  ctx.clip();
  ctx.font = `700 11px ${UI_FONT}`;
  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(ribbonMsg + ribbonMsg, -offset, 131);
  ctx.restore();

  // Center-court team monogram
  const center = projectCourt(47, 25, 0);
  ctx.font = `800 13px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(snapshot.home.abbr, Math.round(center.sx * HUD_SCALE) + 1, Math.round(center.sy * HUD_SCALE) + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(snapshot.home.abbr, Math.round(center.sx * HUD_SCALE), Math.round(center.sy * HUD_SCALE));

  // Active & watched/starred player overhead nameplates (crisp, bold, super readable!)
  for (const p of state.players) {
    const isWatched = Boolean(watchedPlayerIds?.has(p.id));
    if (!p.isHighlighted && !p.hasBall && !isWatched) continue;
    const pt = projectCourt(p.x, p.y, p.z);
    const sx = Math.round(pt.sx * HUD_SCALE);
    const sy = Math.round((pt.sy - 20) * HUD_SCALE);

    const lastName = p.shortName.split(' ').slice(-1)[0].toUpperCase();
    const label = `${isWatched ? '★ ' : ''}#${p.jersey} ${lastName}`;
    ctx.font = `700 11px ${UI_FONT}`;
    const tw = Math.ceil(ctx.measureText(label).width);
    const padX = 6;
    const bw = tw + padX * 2;
    const bh = 16;
    const bx = Math.max(4, Math.min(DISPLAY_W - bw - 4, Math.round(sx - bw / 2)));
    const by = Math.max(48, sy - bh);

    ctx.fillStyle = isWatched ? 'rgba(42, 28, 4, 0.94)' : 'rgba(7, 11, 20, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle =
      isWatched || p.hasBall
        ? '#facc15'
        : p.isHome
          ? snapshot.home.color
          : snapshot.away.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

    ctx.fillStyle = isWatched || p.hasBall ? '#fef08a' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
  }

  // Floating callouts (+3 SWISH!, SLAM DUNK!, BLOCKED!) — fast crisp drop shadow instead of expensive strokeText
  for (const c of state.callouts) {
    const sp = projectCourt(c.x, c.y, c.z);
    const cx = Math.max(48, Math.min(DISPLAY_W - 48, Math.round(sp.sx * HUD_SCALE)));
    const cy = Math.max(58, Math.round(sp.sy * HUD_SCALE));
    ctx.font = `700 14px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#070b14';
    ctx.fillText(c.text, cx + 2, cy + 2);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, cx, cy);
  }

  ctx.restore();
}

function drawCrispScorebug(
  ctx: CanvasRenderingContext2D,
  snapshot: GameFeedSnapshot,
  state: SimulationState,
  isLive: boolean
): void {
  const barH = 44;
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, DISPLAY_W, barH);
  ctx.fillStyle = '#253354';
  ctx.fillRect(0, barH - 2, DISPLAY_W, 2);

  // AWAY BLOCK (left)
  ctx.fillStyle = snapshot.away.color;
  ctx.fillRect(10, 7, 10, 28);

  ctx.font = `800 16px ${UI_FONT}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(snapshot.away.abbr, 28, 21);

  if (state.possessionTeamId === snapshot.away.id) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(86, 15);
    ctx.lineTo(95, 21);
    ctx.lineTo(86, 27);
    ctx.closePath();
    ctx.fill();
  }

  // Away score pill
  ctx.fillStyle = state.scoreFlash.away > 0.15 ? '#facc15' : '#131c31';
  ctx.fillRect(104, 5, 74, 32);
  ctx.strokeStyle = state.scoreFlash.away > 0.15 ? '#fef08a' : '#2c3c60';
  ctx.lineWidth = 2;
  ctx.strokeRect(105, 6, 72, 30);

  ctx.font = `800 21px ${UI_FONT}`;
  ctx.fillStyle = state.scoreFlash.away > 0.15 ? '#070b14' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(String(state.awayScore), 141, 22);

  // CENTER CLOCK & QUARTER BOX
  ctx.fillStyle = '#11192c';
  ctx.fillRect(264, 5, 240, 32);
  ctx.strokeStyle = '#33466d';
  ctx.lineWidth = 2;
  ctx.strokeRect(265, 6, 238, 30);

  const qLabel = state.period <= 4 ? `Q${state.period}` : `OT${state.period - 4}`;
  ctx.font = `800 15px ${UI_FONT}`;
  ctx.fillStyle = '#facc15';
  ctx.textAlign = 'left';
  ctx.fillText(qLabel, 278, 22);

  ctx.font = `800 16px ${UI_FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(state.clock || '0:00', 376, 22);

  // Status badge inside center box
  if (isLive) {
    const pulse = Math.floor(state.elapsed * 3) % 2 === 0;
    ctx.fillStyle = pulse ? '#ef4444' : '#991b1b';
    ctx.fillRect(438, 16, 8, 10);
    ctx.font = `800 11px ${UI_FONT}`;
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'left';
    ctx.fillText('LIVE', 450, 22);
  } else if (snapshot.isDemo) {
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(436, 11, 56, 20);
    ctx.font = `800 11px ${UI_FONT}`;
    ctx.fillStyle = '#ecfeff';
    ctx.textAlign = 'center';
    ctx.fillText('DEMO', 464, 22);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(430, 11, 64, 20);
    ctx.font = `800 11px ${UI_FONT}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.fillText('REPLAY', 462, 22);
  }

  // Away team foul dots + BONUS indicator (between score and clock)
  const drawFoulCluster = (
    startX: number,
    fouls: number,
    inBonus: boolean,
    alignRight: boolean
  ) => {
    const dotSize = 6;
    const gap = 3;
    const totalW = 5 * dotSize + 4 * gap;
    const x0 = alignRight ? startX - totalW : startX;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < fouls ? (fouls >= 5 ? '#ef4444' : '#facc15') : '#23304d';
      ctx.fillRect(x0 + i * (dotSize + gap), 10, dotSize, dotSize);
    }
    if (inBonus) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x0, 21, totalW, 14);
      ctx.font = `700 9px ${UI_FONT}`;
      ctx.fillStyle = '#070b14';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BONUS', x0 + totalW / 2, 28);
    } else {
      ctx.font = `700 9px ${UI_FONT}`;
      ctx.fillStyle = '#8fa3c4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`PF ${fouls}`, x0 + totalW / 2, 28);
    }
  };

  drawFoulCluster(188, state.awayFouls, state.awayInBonus, false);
  drawFoulCluster(580, state.homeFouls, state.homeInBonus, true);

  // HOME BLOCK (right)
  ctx.fillStyle = state.scoreFlash.home > 0.15 ? '#facc15' : '#131c31';
  ctx.fillRect(590, 5, 74, 32);
  ctx.strokeStyle = state.scoreFlash.home > 0.15 ? '#fef08a' : '#2c3c60';
  ctx.lineWidth = 2;
  ctx.strokeRect(591, 6, 72, 30);

  ctx.font = `800 21px ${UI_FONT}`;
  ctx.fillStyle = state.scoreFlash.home > 0.15 ? '#070b14' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(String(state.homeScore), 627, 22);

  if (state.possessionTeamId === snapshot.home.id) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(682, 15);
    ctx.lineTo(673, 21);
    ctx.lineTo(682, 27);
    ctx.closePath();
    ctx.fill();
  }

  ctx.font = `800 16px ${UI_FONT}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'right';
  ctx.fillText(snapshot.home.abbr, 740, 21);

  ctx.fillStyle = snapshot.home.color;
  ctx.fillRect(748, 7, 10, 28);
}

function drawCrispBottomTicker(ctx: CanvasRenderingContext2D, state: SimulationState): void {
  const topY = 392;
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, topY, DISPLAY_W, DISPLAY_H - topY);
  ctx.fillStyle = '#253354';
  ctx.fillRect(0, topY, DISPLAY_W, 2);

  ctx.font = `700 14px ${UI_FONT}`;
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxChars = 76;
  const text =
    state.lastPlayText.length > maxChars
      ? state.lastPlayText.slice(0, maxChars - 1) + '…'
      : state.lastPlayText;
  ctx.fillText(text, DISPLAY_W / 2, topY + 21);
}

function drawCrispBanner(ctx: CanvasRenderingContext2D, state: SimulationState): void {
  const b = state.banner;
  if (!b) return;
  const alpha = Math.min(1, b.timer * 3.5, (b.maxTimer - b.timer + 0.15) * 6);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  const bw = 440;
  const bh = 58;
  const bx = Math.round((DISPLAY_W - bw) / 2);
  const by = 56;

  ctx.fillStyle = 'rgba(7, 11, 20, 0.94)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = b.accentColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);

  ctx.font = `800 19px ${UI_FONT}`;
  ctx.fillStyle = b.accentColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(b.title, DISPLAY_W / 2, by + 9);

  ctx.font = `700 13px ${UI_FONT}`;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(b.subtitle.slice(0, 48), DISPLAY_W / 2, by + 34);
  ctx.restore();
}

/**
 * Renders one frame:
 * 1) Chunky 384x216 8-bit court & sprites scaled 2x cleanly onto 768x432
 * 2) Razor-sharp 768x432 scorebug, player nameplates, banners, callouts & play ticker
 */
export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  snapshot: GameFeedSnapshot,
  state: SimulationState,
  options: RenderOptions
): void {
  const shakeX =
    state.shakeTimer > 0 ? Math.round(Math.sin(state.elapsed * 90) * state.shakeTimer * 7) : 0;
  const shakeY =
    state.shakeTimer > 0 ? Math.round(Math.cos(state.elapsed * 75) * state.shakeTimer * 5) : 0;

  const buf = getPixelBuffer();
  const worldCtx = buf ? buf.ctx : ctx;

  // PASS 1: 384x216 pixel-art court & sprites
  worldCtx.imageSmoothingEnabled = false;
  worldCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  worldCtx.save();
  worldCtx.translate(shakeX, shakeY);

  drawBleachers(worldCtx, snapshot, state);

  // Use per-game cached static court (+ shot markers) to avoid redrawing 40+ polygons/arcs every frame
  const nextCacheKey = `${snapshot.id}:${snapshot.home.color}:${options.showShotChart ? state.shotMarkers.length : -1}`;
  const cachedCourt = getOrCreateCourtCache(nextCacheKey, (cCtx) =>
    drawCourt(cCtx, snapshot, state, options.showShotChart)
  );
  if (cachedCourt) {
    worldCtx.drawImage(cachedCourt, 0, 0);
  } else {
    drawCourt(worldCtx, snapshot, state, options.showShotChart);
  }

  type DrawItem =
    | { kind: 'player'; y: number; entity: SimulationState['players'][number] }
    | { kind: 'ball'; y: number };

  const items: DrawItem[] = state.players.map((p) => ({
    kind: 'player',
    y: p.y,
    entity: p,
  }));
  items.push({ kind: 'ball', y: state.ball.y + 0.25 });
  items.sort((a, b) => a.y - b.y);

  // Shadows + highlighted / watched-star floor rings
  for (const p of state.players) {
    const floorPt = projectCourt(p.x, p.y, 0);
    const isWatched = Boolean(options.watchedPlayerIds?.has(p.id));
    worldCtx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    worldCtx.fillRect(Math.round(floorPt.sx) - 4, Math.round(floorPt.sy) - 1, 8, 2);
    if (isWatched) {
      // Glowing gold favorite-player floor halo
      worldCtx.strokeStyle = '#facc15';
      worldCtx.lineWidth = 1;
      worldCtx.strokeRect(Math.round(floorPt.sx) - 6.5, Math.round(floorPt.sy) - 3.5, 13, 7);
    } else if (p.isHighlighted) {
      worldCtx.strokeStyle = p.hasBall ? '#facc15' : '#38bdf8';
      worldCtx.lineWidth = 1;
      worldCtx.strokeRect(Math.round(floorPt.sx) - 5.5, Math.round(floorPt.sy) - 2.5, 11, 5);
    }
  }
  const ballFloor = projectCourt(state.ball.x, state.ball.y, 0);
  worldCtx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  const shadowSize = Math.max(2, Math.round(5 - state.ball.z * 0.14));
  worldCtx.fillRect(
    Math.round(ballFloor.sx - shadowSize / 2),
    Math.round(ballFloor.sy - 1),
    shadowSize,
    2
  );

  // Ball motion trail
  if (state.ball.trail.length > 1) {
    state.ball.trail.forEach((pt, idx) => {
      const sp = projectCourt(pt.x, pt.y, pt.z);
      worldCtx.fillStyle = `rgba(251, 146, 60, ${(idx + 1) / (state.ball.trail.length * 1.8)})`;
      worldCtx.fillRect(Math.round(sp.sx) - 1, Math.round(sp.sy) - 1, 2, 2);
    });
  }

  // Hoops
  drawHoop(worldCtx, 'left', state.netRipple.left, state.elapsed);
  drawHoop(worldCtx, 'right', state.netRipple.right, state.elapsed);

  // Depth-sorted players & ball
  for (const item of items) {
    if (item.kind === 'player') {
      const p = item.entity;
      const pt = projectCourt(p.x, p.y, p.z);
      const jersey = p.isHome ? snapshot.home.color : snapshot.away.color;
      const trim = p.isHome ? snapshot.home.altColor : snapshot.away.altColor;
      drawPixelPlayer(worldCtx, p, pt.sx, pt.sy, jersey, trim, state.elapsed);
    } else {
      const bpt = projectCourt(state.ball.x, state.ball.y, state.ball.z);
      drawPixelBall(worldCtx, bpt.sx, bpt.sy, state.elapsed);
    }
  }

  // Particles
  for (const pt of state.particles) {
    const sp = projectCourt(pt.x, pt.y, pt.z);
    worldCtx.fillStyle = pt.color;
    worldCtx.fillRect(Math.round(sp.sx), Math.round(sp.sy), pt.size, pt.size);
  }

  worldCtx.restore();

  // Blit chunky pixel world 2x onto display canvas
  ctx.clearRect(0, 0, DISPLAY_W, DISPLAY_H);
  if (buf) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf.canvas, 0, 0, DISPLAY_W, DISPLAY_H);
  }

  // PASS 2: Crisp 768x432 text HUD & overlays
  ctx.imageSmoothingEnabled = true;
  drawCrispLedAndCenterText(ctx, snapshot, state, shakeX, shakeY, options.watchedPlayerIds);
  drawCrispScorebug(ctx, snapshot, state, options.isLive);
  drawCrispBottomTicker(ctx, state);
  drawCrispBanner(ctx, state);

  // Pregame waiting overlay when tuned in before live tip-off
  if (!snapshot.isDemo && snapshot.phase === 'pre' && snapshot.plays.length === 0) {
    const bw = 490;
    const bh = 74;
    const bx = Math.round((DISPLAY_W - bw) / 2);
    const by = 166;
    ctx.fillStyle = 'rgba(7, 11, 20, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);

    ctx.font = `800 18px ${UI_FONT}`;
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `PREGAME • ${snapshot.away.abbr} @ ${snapshot.home.abbr}`,
      DISPLAY_W / 2,
      by + 12
    );

    ctx.font = `700 13px ${UI_FONT}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(
      `TIP-OFF: ${snapshot.shortDetail || snapshot.statusText} • AUTO-POLLING ESPN LIVE`,
      DISPLAY_W / 2,
      by + 42
    );
  }
}
