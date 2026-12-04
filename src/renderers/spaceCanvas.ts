import { hohmannTransferPoint } from '../engine/pathMath';
import type { SpaceMission } from '../modes/routes';
import { prepareCanvas, readThemeColors } from './themeColors';

export interface SpaceRenderOptions {
  mission: SpaceMission | null;
  progress: number;
}

export function renderSpaceCanvas(
  canvas: HTMLCanvasElement,
  options: SpaceRenderOptions,
): void {
  const prep = prepareCanvas(canvas);
  if (!prep) return;
  const { ctx, width, height } = prep;
  const colors = readThemeColors(canvas);

  // 1. Deep space background
  ctx.fillStyle = colors.mapOcean;
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.min(width, height) * 0.44;

  // 2. Mission Control radar crosshairs & range rings
  ctx.strokeStyle = colors.border;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(cx - maxR * 1.15, cy);
  ctx.lineTo(cx + maxR * 1.15, cy);
  ctx.moveTo(cx, cy - maxR * 1.15);
  ctx.lineTo(cx, cy + maxR * 1.15);
  for (const frac of [0.25, 0.5, 0.75, 1]) {
    ctx.moveTo(cx + maxR * frac, cy);
    ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  const mission = options.mission;
  if (!mission) return;

  const r1 = mission.r1 * maxR;
  const r2 = mission.r2 * maxR;

  // 3. Departure & Destination circular orbits
  ctx.strokeStyle = colors.fgMuted;
  ctx.globalAlpha = 0.38;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r1, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Central body (Earth/Sun)
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(7, maxR * 0.08), 0, Math.PI * 2);
  ctx.fillStyle = colors.modeFlight;
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;

  // 4. Dotted Hohmann transfer ellipse (theta: 0 -> pi)
  ctx.save();
  ctx.strokeStyle = colors.fgMuted;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  const segments = 64;
  for (let i = 0; i <= segments; i++) {
    const pt = hohmannTransferPoint(r1, r2, i / segments);
    const sx = cx + pt.x;
    const sy = cy - pt.y;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  ctx.restore();

  // 5. Completed transfer arc
  const t = Math.min(1, Math.max(0, options.progress));
  if (t > 0) {
    const steps = Math.max(2, Math.round(t * 64));
    ctx.strokeStyle = colors.modeSpace;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const pt = hohmannTransferPoint(r1, r2, (i / steps) * t);
      const sx = cx + pt.x;
      const sy = cy - pt.y;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  // Departure & Intercept markers
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = colors.fg;
  ctx.beginPath();
  ctx.arc(cx + r1, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText(mission.origin, cx + r1 + 8, cy + 4);

  ctx.beginPath();
  ctx.arc(cx - r2, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = colors.modeSpace;
  ctx.fill();
  ctx.fillStyle = colors.fg;
  ctx.fillText(mission.destination, cx - r2 - 48, cy + 4);

  // 6. Spacecraft chevron oriented along transfer tangent
  const cur = hohmannTransferPoint(r1, r2, t);
  const next = hohmannTransferPoint(r1, r2, Math.min(1, t + 0.01));
  const sx = cx + cur.x;
  const sy = cy - cur.y;
  const angle = Math.atan2(-(next.y - cur.y), next.x - cur.x);

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle + Math.PI / 2);

  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.strokeStyle = colors.modeSpace;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = colors.modeSpace;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
