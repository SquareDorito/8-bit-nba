import type { CourtPoint } from '../data/types';

export const CANVAS_W = 384;
export const CANVAS_H = 216;

export const COURT_LEN = 94; // feet (x: 0..94)
export const COURT_WID = 50; // feet (y: 0..50)

export const LEFT_RIM: CourtPoint = { x: 5.25, y: 25 };
export const RIGHT_RIM: CourtPoint = { x: 88.75, y: 25 };
export const RIM_HEIGHT_FT = 10;

// 2.5D trapezoidal projection bounds in native 384x216 pixels
export const COURT_TOP_Y = 74;
export const COURT_BOT_Y = 191;
export const COURT_TOP_LEFT_X = 38;
export const COURT_TOP_RIGHT_X = 346;
export const COURT_BOT_LEFT_X = 12;
export const COURT_BOT_RIGHT_X = 372;

export interface ScreenPoint {
  sx: number;
  sy: number;
  scale: number;
}

/**
 * Projects a 3D court coordinate (x in 0..94 ft, y in 0..50 ft, z in feet above floor)
 * into our 2.5D broadcast pixel coordinates on the 384x216 canvas.
 */
export function projectCourt(x: number, y: number, z = 0): ScreenPoint {
  const ty = Math.max(-0.15, Math.min(1.15, y / COURT_WID));
  const tx = Math.max(-0.08, Math.min(1.08, x / COURT_LEN));

  const leftX = COURT_TOP_LEFT_X + (COURT_BOT_LEFT_X - COURT_TOP_LEFT_X) * ty;
  const rightX = COURT_TOP_RIGHT_X + (COURT_BOT_RIGHT_X - COURT_TOP_RIGHT_X) * ty;
  const floorY = COURT_TOP_Y + (COURT_BOT_Y - COURT_TOP_Y) * ty;

  const scale = 0.86 + ty * 0.22;
  const sx = leftX + (rightX - leftX) * tx;
  const sy = floorY - z * 3.05 * scale;

  return { sx, sy, scale };
}

export function getRimForSide(side: 'left' | 'right'): CourtPoint {
  return side === 'left' ? LEFT_RIM : RIGHT_RIM;
}

/**
 * Generates realistic 5-out / 4-out-1-in offensive formation spots attacking a given hoop.
 */
export function getOffensiveFormation(side: 'left' | 'right'): CourtPoint[] {
  const dir = side === 'left' ? 1 : -1;
  const rimX = side === 'left' ? LEFT_RIM.x : RIGHT_RIM.x;
  return [
    { x: rimX + dir * 29, y: 25 }, // PG top of key
    { x: rimX + dir * 21, y: 9 },  // SG far wing
    { x: rimX + dir * 21, y: 41 }, // SF near wing
    { x: rimX + dir * 5, y: 4.5 }, // PF corner
    { x: rimX + dir * 11, y: 31 }, // C dunker / high post
  ];
}

/**
 * Computes man-to-man defensive anchor slightly sagging toward the basket.
 */
export function getDefensiveAnchor(offSpot: CourtPoint, side: 'left' | 'right'): CourtPoint {
  const rim = getRimForSide(side);
  const dx = rim.x - offSpot.x;
  const dy = rim.y - offSpot.y;
  const dist = Math.hypot(dx, dy) || 1;
  const sag = Math.min(4.8, dist * 0.25);
  return {
    x: offSpot.x + (dx / dist) * sag,
    y: offSpot.y + (dy / dist) * sag,
  };
}

/**
 * Free throw lane lineup anchors for shooter + 4 rebounders + guards at the arc.
 */
export function getFreeThrowFormation(
  side: 'left' | 'right'
): { shooter: CourtPoint; offense: CourtPoint[]; defense: CourtPoint[] } {
  const dir = side === 'left' ? 1 : -1;
  const rimX = side === 'left' ? LEFT_RIM.x : RIGHT_RIM.x;
  return {
    shooter: { x: rimX + dir * 13.75, y: 25 },
    offense: [
      { x: rimX + dir * 13.75, y: 25 },
      { x: rimX + dir * 6.5, y: 17 },
      { x: rimX + dir * 6.5, y: 33 },
      { x: rimX + dir * 23, y: 18 },
      { x: rimX + dir * 23, y: 32 },
    ],
    defense: [
      { x: rimX + dir * 3.5, y: 17 },
      { x: rimX + dir * 3.5, y: 33 },
      { x: rimX + dir * 9.5, y: 17 },
      { x: rimX + dir * 9.5, y: 33 },
      { x: rimX + dir * 21, y: 25 },
    ],
  };
}

export function getTipoffFormation(): { away: CourtPoint[]; home: CourtPoint[] } {
  return {
    away: [
      { x: 35, y: 14 },
      { x: 35, y: 36 },
      { x: 42, y: 17 },
      { x: 42, y: 33 },
      { x: 45.2, y: 25 },
    ],
    home: [
      { x: 59, y: 14 },
      { x: 59, y: 36 },
      { x: 52, y: 17 },
      { x: 52, y: 33 },
      { x: 48.8, y: 25 },
    ],
  };
}
