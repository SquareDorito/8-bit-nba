import type { CourtPlayerEntity } from '../engine/choreographer';

const SKIN_TONES = ['#f6c8a8', '#e0a57c', '#c68658', '#9c6139', '#704224'];
const HAIR_COLORS = ['#18181b', '#27272a', '#451a03', '#713f12', '#1c1917'];

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Draws a crisp 8-bit pixel basketball player anchored at feet `(px, py)` (integer pixels).
 */
export function drawPixelPlayer(
  ctx: CanvasRenderingContext2D,
  player: CourtPlayerEntity,
  px: number,
  py: number,
  jerseyColor: string,
  trimColor: string,
  elapsed: number
): void {
  const x = Math.round(px);
  const y = Math.round(py);
  const h = hashId(player.id);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
  const hasHeadband = h % 5 === 0;

  const stride =
    player.pose === 'run' || player.pose === 'dribble'
      ? Math.round(Math.sin(player.animPhase) * 1.4)
      : 0;
  const bob = player.pose === 'dribble' ? (Math.sin(player.animPhase * 1.3) > 0 ? 1 : 0) : 0;
  const topY = y - 16 + bob;

  // On-fire pixel aura (NBA Jam homage for 3+ consecutive makes!)
  if (player.onFire) {
    const flick = Math.floor(elapsed * 14) % 2;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(x - 5, topY + 2 + flick, 2, 7);
    ctx.fillRect(x + 3, topY + 1 + (1 - flick), 2, 7);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x - 4, topY + 4, 1, 5);
    ctx.fillRect(x + 3, topY + 3, 1, 5);
  }

  // Highlighted indicator ring on floor is drawn before shadow, here draw crisp pixel outline
  // Sneakers
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x - 3 + stride, y - 2, 3, 2);
  ctx.fillRect(x + 1 - stride, y - 2, 3, 2);
  ctx.fillStyle = trimColor;
  ctx.fillRect(x - 3 + stride, y - 1, 2, 1);
  ctx.fillRect(x + 2 - stride, y - 1, 2, 1);

  // Legs
  ctx.fillStyle = skin;
  ctx.fillRect(x - 2 + stride, y - 5, 2, 3);
  ctx.fillRect(x + 1 - stride, y - 5, 2, 3);

  // Shorts
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 4, y - 8, 8, 4);
  ctx.fillStyle = jerseyColor;
  ctx.fillRect(x - 3, y - 8, 6, 3);
  ctx.fillStyle = trimColor;
  ctx.fillRect(x - 3, y - 6, 1, 1);
  ctx.fillRect(x + 2, y - 6, 1, 1);

  // Torso / Jersey
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 4, topY + 4, 8, 6);
  ctx.fillStyle = jerseyColor;
  ctx.fillRect(x - 3, topY + 5, 6, 4);
  // Jersey trim collar / stripe
  ctx.fillStyle = trimColor;
  ctx.fillRect(x - 1, topY + 5, 2, 1);
  ctx.fillRect(x - 2, topY + 7, 4, 1);

  // Arms by pose
  ctx.fillStyle = skin;
  if (player.pose === 'shoot' || player.pose === 'celebrate') {
    // Both arms raised high
    ctx.fillRect(x - 4, topY + 1, 1, 5);
    ctx.fillRect(x + 3, topY + 1, 1, 5);
  } else if (player.pose === 'dunk') {
    // One arm extended high toward rim
    const slamX = player.facing >= 0 ? x + 3 : x - 4;
    const offX = player.facing >= 0 ? x - 4 : x + 3;
    ctx.fillRect(slamX, topY - 2, 2, 7);
    ctx.fillRect(offX, topY + 5, 1, 4);
  } else if (player.pose === 'defend') {
    // Wide defensive stance
    ctx.fillRect(x - 5, topY + 4, 2, 2);
    ctx.fillRect(x + 3, topY + 4, 2, 2);
  } else {
    // Standard / dribble arms
    ctx.fillRect(x - 4, topY + 5, 1, 4);
    ctx.fillRect(x + 3, topY + 5 + (player.hasBall ? 1 : 0), 1, 4);
  }

  // Head
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 3, topY - 1, 6, 6);
  ctx.fillStyle = skin;
  ctx.fillRect(x - 2, topY + 1, 4, 3);
  // Hair
  ctx.fillStyle = hair;
  ctx.fillRect(x - 2, topY, 4, 1);
  if (hasHeadband) {
    ctx.fillStyle = trimColor;
    ctx.fillRect(x - 2, topY + 1, 4, 1);
  }
  // Tiny directional eye dot
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(player.facing >= 0 ? x + 1 : x - 2, topY + 2, 1, 1);
}

/**
 * Draws the 8-bit basketball at screen coordinates `(bx, by)`.
 */
export function drawPixelBall(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  spinPhase: number
): void {
  const x = Math.round(bx);
  const y = Math.round(by);

  // Dark 1px outline
  ctx.fillStyle = '#1c0f06';
  ctx.fillRect(x - 2, y - 3, 4, 6);
  ctx.fillRect(x - 3, y - 2, 6, 4);

  // Basketball orange fill
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(x - 2, y - 2, 4, 4);

  // Highlight pixel
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(x - 2, y - 2, 2, 2);

  // Animated seam pixel
  ctx.fillStyle = '#431407';
  const seam = Math.floor(spinPhase * 10) % 2;
  ctx.fillRect(x - 2, y + (seam ? 0 : -1), 4, 1);
  ctx.fillRect(x, y - 2, 1, 4);
}
