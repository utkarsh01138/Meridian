import {
  getSubsolarPoint,
  interpolatePolyline,
  slerpGreatCircle,
  toRadians,
} from '../engine/pathMath';
import type { Route, TransportMode } from '../engine/types';
import { prepareCanvas, readThemeColors, type ThemeColors } from './themeColors';

export interface CockpitRenderOptions {
  mode: TransportMode;
  route: Route | null;
  progress: number;
  animTimeSec: number;
  now?: Date;
  showRain?: boolean;
  reducedMotion?: boolean;
}

interface SkyPalette {
  top: string;
  mid: string;
  horizon: string;
  starAlpha: number;
  isNight: boolean;
  cosZenith: number;
}

function getSkyPalette(
  route: Route | null,
  progress: number,
  now: Date,
): SkyPalette {
  let lat = 35;
  let lon = 10;

  if (route && route.waypoints.length >= 2) {
    const t = Math.min(1, Math.max(0, progress));
    const wp =
      route.geometryType === 'polyline'
        ? interpolatePolyline(route.waypoints, t)
        : slerpGreatCircle(
            route.waypoints[0],
            route.waypoints[route.waypoints.length - 1],
            t,
          );
    lat = wp.lat;
    lon = wp.lon;
  }

  const sun = getSubsolarPoint(now);
  const cosZenith =
    Math.sin(toRadians(lat)) * Math.sin(toRadians(sun.lat)) +
    Math.cos(toRadians(lat)) *
      Math.cos(toRadians(sun.lat)) *
      Math.cos(toRadians(lon - sun.lon));

  if (cosZenith > 0.22) {
    // Crisp high-altitude / daylight
    return {
      top: '#0c274d',
      mid: '#1d4f8a',
      horizon: '#7bb5e8',
      starAlpha: 0,
      isNight: false,
      cosZenith,
    };
  }
  if (cosZenith >= -0.14) {
    // Golden hour / twilight transition
    return {
      top: '#0a1229',
      mid: '#2b254a',
      horizon: '#d97742',
      starAlpha: 0.35,
      isNight: true,
      cosZenith,
    };
  }
  // Deep night
  return {
    top: '#03060f',
    mid: '#070f24',
    horizon: '#122244',
    starAlpha: 0.85,
    isNight: true,
    cosZenith,
  };
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alpha: number,
  driftX = 0,
  driftY = 0,
  count = 90,
): void {
  if (alpha <= 0.02) return;
  let seed = 13379;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const baseX = rand() * w;
    const baseY = rand() * h;
    const depth = 0.3 + rand() * 0.7;
    const x = (((baseX - driftX * depth) % w) + w) % w;
    const y = (((baseY + driftY * depth) % h) + h) % h;
    const r = rand() < 0.82 ? 0.9 : 1.7;
    const a = alpha * (0.35 + rand() * 0.65);
    ctx.fillStyle = `rgba(226, 236, 255, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawBezelFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  colors: ThemeColors,
  marginX: number,
  marginY: number,
  radius: number,
): void {
  // Outer cabin wall mask via evenodd rule
  ctx.save();
  ctx.fillStyle = '#05080f';
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  const innerW = Math.max(40, w - marginX * 2);
  const innerH = Math.max(40, h - marginY * 2);
  const r = Math.min(radius, innerW / 2, innerH / 2);
  ctx.moveTo(marginX + r, marginY);
  ctx.lineTo(marginX + innerW - r, marginY);
  ctx.quadraticCurveTo(marginX + innerW, marginY, marginX + innerW, marginY + r);
  ctx.lineTo(marginX + innerW, marginY + innerH - r);
  ctx.quadraticCurveTo(
    marginX + innerW,
    marginY + innerH,
    marginX + innerW - r,
    marginY + innerH,
  );
  ctx.lineTo(marginX + r, marginY + innerH);
  ctx.quadraticCurveTo(marginX, marginY + innerH, marginX, marginY + innerH - r);
  ctx.lineTo(marginX, marginY + r);
  ctx.quadraticCurveTo(marginX, marginY, marginX + r, marginY);
  ctx.closePath();
  ctx.fill('evenodd');

  // Crisp inner window bezel rim
  drawRoundedRectPath(ctx, marginX, marginY, innerW, innerH, r);
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 4;
  ctx.stroke();

  drawRoundedRectPath(ctx, marginX + 2, marginY + 2, innerW - 4, innerH - 4, r);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function renderFlightWindow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  sky: SkyPalette,
  colors: ThemeColors,
): void {
  // Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stars above horizon
  drawStars(ctx, w, h * 0.6, sky.starAlpha, t * 2, 0, 75);

  // Distant Earth below horizon
  const horizonY = h * 0.62;
  const earthGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  earthGrad.addColorStop(0, sky.isNight ? '#0a1529' : '#1b365d');
  earthGrad.addColorStop(1, '#040812');
  ctx.fillStyle = earthGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Subtle curved horizon atmospheric glow
  const glow = ctx.createLinearGradient(0, horizonY - 18, 0, horizonY + 18);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(0.5, sky.isNight ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255, 255, 255, 0.3)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, horizonY - 18, w, 36);

  // Multi-layer drifting cloud banks
  const cloudLayers = [
    { y: horizonY + 8, speed: 9, count: 9, scale: 1, alpha: sky.isNight ? 0.14 : 0.32 },
    { y: horizonY + 42, speed: 18, count: 7, scale: 1.45, alpha: sky.isNight ? 0.18 : 0.45 },
    { y: horizonY + 86, speed: 32, count: 6, scale: 2.0, alpha: sky.isNight ? 0.22 : 0.58 },
  ];

  for (let l = 0; l < cloudLayers.length; l++) {
    const layer = cloudLayers[l];
    ctx.fillStyle = sky.isNight ? '#8ab4e8' : '#f1f6fc';
    ctx.globalAlpha = layer.alpha;
    for (let i = 0; i < layer.count; i++) {
      const spacing = (w + 300) / layer.count;
      const cx =
        ((((i * spacing - t * layer.speed + l * 90) % (w + 300)) + (w + 300)) %
          (w + 300)) -
        150;
      const cy = layer.y + Math.sin(i * 2.1 + l) * 10;
      const rx = 58 * layer.scale;
      const ry = 14 * layer.scale;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - rx * 0.45, cy + 4, rx * 0.65, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * 0.42, cy + 5, rx * 0.6, ry * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Subtle wing silhouette & blinking nav strobe at lower-right
  ctx.save();
  ctx.fillStyle = '#0a0f18';
  ctx.beginPath();
  ctx.moveTo(w * 0.58, h);
  ctx.lineTo(w * 0.82, h * 0.72);
  ctx.lineTo(w * 0.87, h * 0.67);
  ctx.lineTo(w * 0.9, h * 0.68);
  ctx.lineTo(w * 0.85, h * 0.76);
  ctx.lineTo(w, h * 0.84);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Wingtip strobe pulse
  const strobe = Math.sin(t * 4.2) > 0.85 ? 1 : 0.25;
  ctx.fillStyle = `rgba(56, 189, 248, ${strobe})`;
  ctx.beginPath();
  ctx.arc(w * 0.875, h * 0.68, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Cabin oval/rounded window bezel
  drawBezelFrame(ctx, w, h, colors, w * 0.08, h * 0.06, Math.min(w, h) * 0.14);
}

function renderSpaceCupola(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  progress: number,
  t: number,
  route: Route | null,
  colors: ThemeColors,
): void {
  // Deep cosmos
  ctx.fillStyle = '#02040a';
  ctx.fillRect(0, 0, w, h);

  // Subtle cosmic nebula wash
  const neb = ctx.createRadialGradient(w * 0.35, h * 0.35, 10, w * 0.35, h * 0.35, w * 0.7);
  neb.addColorStop(0, 'rgba(139, 92, 246, 0.13)');
  neb.addColorStop(1, 'rgba(2, 4, 10, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, w, h);

  // Slow-drifting parallax starfield
  drawStars(ctx, w, h, 0.95, t * 4, t * 1.2, 140);

  // Curved Earth below (recedes subtly on Lunar/Mars missions)
  const isDeepSpace =
    route?.id === 'space-lunar' || route?.id === 'space-mars';
  const earthScale = isDeepSpace ? 1 - progress * 0.45 : 1;
  const earthR = Math.max(w, h) * 0.85 * earthScale;
  const earthCx = w * 0.5;
  const earthCy = h * 0.78 + earthR;

  ctx.save();
  // Atmospheric halo
  const halo = ctx.createRadialGradient(
    earthCx,
    earthCy,
    earthR * 0.97,
    earthCx,
    earthCy,
    earthR * 1.05,
  );
  halo.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
  halo.addColorStop(0.5, 'rgba(59, 130, 246, 0.22)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(earthCx, earthCy, earthR * 1.06, 0, Math.PI * 2);
  ctx.fill();

  // Planet body
  const planetGrad = ctx.createRadialGradient(
    earthCx - earthR * 0.2,
    earthCy - earthR * 0.9,
    earthR * 0.05,
    earthCx,
    earthCy,
    earthR,
  );
  planetGrad.addColorStop(0, '#1d4ed8');
  planetGrad.addColorStop(0.45, '#0b254f');
  planetGrad.addColorStop(1, '#030816');
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(earthCx, earthCy, earthR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Destination body ahead for Lunar / Mars missions
  if (isDeepSpace) {
    const isMars = route?.id === 'space-mars';
    const targetR = 14 + progress * 34;
    const tx = w * 0.72;
    const ty = h * 0.28;
    ctx.beginPath();
    ctx.arc(tx, ty, targetR, 0, Math.PI * 2);
    ctx.fillStyle = isMars ? '#c2593f' : '#cbd5e1';
    ctx.fill();
  }

  // Cupola viewport structural struts
  ctx.save();
  ctx.strokeStyle = '#0c121e';
  ctx.lineWidth = Math.max(10, Math.min(w, h) * 0.032);
  ctx.beginPath();
  // Outer ring & angled cupola ribs
  ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.44, 0, Math.PI * 2);
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3 + Math.PI / 6;
    ctx.moveTo(w * 0.5 + Math.cos(ang) * Math.min(w, h) * 0.44, h * 0.5 + Math.sin(ang) * Math.min(w, h) * 0.44);
    ctx.lineTo(w * 0.5 + Math.cos(ang) * w, h * 0.5 + Math.sin(ang) * h);
  }
  ctx.stroke();

  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function renderTrainWindow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  sky: SkyPalette,
  colors: ThemeColors,
): void {
  const horizonY = h * 0.62;
  const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.6, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, horizonY + 10);

  drawStars(ctx, w, horizonY * 0.8, sky.starAlpha, t * 3, 0, 65);

  // Far mountain ridge parallax
  ctx.fillStyle = sky.isNight ? '#0c162b' : '#2a415e';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  const step = 40;
  for (let x = 0; x <= w + step; x += step) {
    const worldX = x + t * 22;
    const ridge =
      Math.sin(worldX * 0.008) * 28 +
      Math.cos(worldX * 0.021) * 16 +
      24;
    ctx.lineTo(x, horizonY - ridge);
  }
  ctx.lineTo(w, horizonY + 4);
  ctx.closePath();
  ctx.fill();

  // Midground hills
  ctx.fillStyle = sky.isNight ? '#070e1c' : '#1b2e45';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    const worldX = x + t * 65;
    const hill = Math.sin(worldX * 0.015) * 14 + 18;
    ctx.lineTo(x, horizonY + 16 - hill);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Ground ballast & warm night city lights
  ctx.fillStyle = '#050811';
  ctx.fillRect(0, horizonY + 20, w, h - horizonY);

  if (sky.isNight) {
    const lightSpacing = 95;
    for (let i = 0; i < 14; i++) {
      const lx =
        ((((i * lightSpacing - t * 85) % (w + 100)) + (w + 100)) % (w + 100)) -
        50;
      const ly = horizonY + 26 + (i % 3) * 8;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 191, 36, 0.75)' : 'rgba(248, 250, 252, 0.55)';
      ctx.beginPath();
      ctx.arc(lx, ly, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Overhead catenary wire & fast-passing power-line poles
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.28);
  ctx.lineTo(w, h * 0.28);
  ctx.stroke();

  const poleGap = 280;
  const poleCount = Math.ceil(w / poleGap) + 2;
  ctx.fillStyle = '#111827';
  for (let i = 0; i < poleCount; i++) {
    const px =
      ((((i * poleGap - t * 240) % (poleCount * poleGap)) +
        poleCount * poleGap) %
        (poleCount * poleGap)) -
      60;
    ctx.fillRect(px, h * 0.08, 7, h * 0.85);
    ctx.fillRect(px - 10, h * 0.27, 26, 4);
  }

  drawBezelFrame(ctx, w, h, colors, w * 0.05, h * 0.06, 20);
}

function renderShipPorthole(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  sky: SkyPalette,
  colors: ThemeColors,
): void {
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.min(w, h) * 0.41;

  // Bulkhead background
  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  // Gentle ocean swell roll
  const roll = Math.sin(t * 0.65) * 0.045;
  const bob = Math.cos(t * 0.9) * 6;
  ctx.translate(cx, cy + bob);
  ctx.rotate(roll);
  ctx.translate(-cx, -(cy + bob));

  const horizonY = cy + bob;
  const grad = ctx.createLinearGradient(0, cy - radius, 0, horizonY);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.65, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - radius * 1.4, cy - radius * 1.4, radius * 2.8, radius * 1.5);

  drawStars(ctx, w, h * 0.55, sky.starAlpha, t * 1.5, 0, 50);

  // Ocean surface
  const seaGrad = ctx.createLinearGradient(0, horizonY, 0, cy + radius * 1.3);
  seaGrad.addColorStop(0, sky.isNight ? '#0a223d' : '#0f4c75');
  seaGrad.addColorStop(1, '#040c18');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(cx - radius * 1.4, horizonY, radius * 2.8, radius * 1.5);

  // Rolling swell wave crests
  for (let row = 0; row < 5; row++) {
    const wy = horizonY + 14 + row * (radius * 0.17);
    ctx.strokeStyle = colors.modeShip;
    ctx.globalAlpha = 0.18 + row * 0.06;
    ctx.lineWidth = 1.5 + row * 0.3;
    ctx.beginPath();
    for (let x = cx - radius * 1.2; x <= cx + radius * 1.2; x += 12) {
      const yOff = Math.sin(x * 0.03 + t * (1.2 + row * 0.25) + row) * (3 + row * 1.2);
      if (x === cx - radius * 1.2) ctx.moveTo(x, wy + yOff);
      else ctx.lineTo(x, wy + yOff);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Porthole steel/brass rim & bolts
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 14;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius - 6, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Porthole bolts
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = colors.fgMuted;
    ctx.fill();
  }
  ctx.restore();
}

function renderCarWindshield(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  sky: SkyPalette,
  colors: ThemeColors,
  showRain: boolean,
): void {
  const horizonY = h * 0.52;

  // Sky
  const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.6, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, horizonY + 4);

  drawStars(ctx, w, horizonY, sky.starAlpha, 0, 0, 55);

  // Horizon hills
  ctx.fillStyle = '#090e1a';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (let x = 0; x <= w; x += 30) {
    ctx.lineTo(x, horizonY - 8 - Math.sin(x * 0.014) * 10);
  }
  ctx.lineTo(w, horizonY + 10);
  ctx.closePath();
  ctx.fill();

  // Terrain & perspective highway
  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, horizonY, w, h - horizonY);

  const vpX = w * 0.5;
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(vpX - 18, horizonY);
  ctx.lineTo(vpX + 18, horizonY);
  ctx.lineTo(w * 0.88, h);
  ctx.lineTo(w * 0.12, h);
  ctx.closePath();
  ctx.fill();

  // Road shoulder glow
  ctx.strokeStyle = colors.modeCar;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(vpX - 16, horizonY);
  ctx.lineTo(w * 0.15, h);
  ctx.moveTo(vpX + 16, horizonY);
  ctx.lineTo(w * 0.85, h);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Perspective center lane dashes rushing toward viewer
  ctx.fillStyle = '#fde047';
  const numDashes = 9;
  for (let i = 0; i < numDashes; i++) {
    const phase = ((i / numDashes + t * 0.75) % 1);
    const p1 = phase * phase; // Perspective foreshortening
    const p2 = Math.min(1, (phase + 0.055) * (phase + 0.055));
    const y1 = horizonY + p1 * (h - horizonY);
    const y2 = horizonY + p2 * (h - horizonY);
    const halfW1 = 1 + p1 * 4;
    const halfW2 = 1 + p2 * 4.5;
    ctx.globalAlpha = 0.25 + p1 * 0.7;
    ctx.beginPath();
    ctx.moveTo(vpX - halfW1, y1);
    ctx.lineTo(vpX + halfW1, y1);
    ctx.lineTo(vpX + halfW2, y2);
    ctx.lineTo(vpX - halfW2, y2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Optional rain streaks on windshield
  if (showRain) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 73 + t * 40) % w);
      const ry = ((i * 119 + t * 380) % h);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 3, ry + 16);
      ctx.stroke();
    }
  }

  // Subtle dashboard hood at bottom
  const dashGrad = ctx.createLinearGradient(0, h * 0.84, 0, h);
  dashGrad.addColorStop(0, '#090d16');
  dashGrad.addColorStop(1, '#03050a');
  ctx.fillStyle = dashGrad;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.9);
  ctx.quadraticCurveTo(w * 0.5, h * 0.82, w, h * 0.9);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = colors.modeCar;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.15, h * 0.875);
  ctx.quadraticCurveTo(w * 0.5, h * 0.825, w * 0.85, h * 0.875);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function renderCockpitCanvas(
  canvas: HTMLCanvasElement,
  options: CockpitRenderOptions,
): void {
  const prep = prepareCanvas(canvas);
  if (!prep) return;
  const { ctx, width, height } = prep;
  const colors = readThemeColors(canvas);

  const t = options.reducedMotion ? 0 : options.animTimeSec;
  const now = options.now ?? new Date();
  const sky = getSkyPalette(options.route, options.progress, now);

  switch (options.mode) {
    case 'space':
      renderSpaceCupola(ctx, width, height, options.progress, t, options.route, colors);
      break;
    case 'train':
      renderTrainWindow(ctx, width, height, t, sky, colors);
      break;
    case 'ship':
      renderShipPorthole(ctx, width, height, t, sky, colors);
      break;
    case 'car':
      renderCarWindshield(
        ctx,
        width,
        height,
        t,
        sky,
        colors,
        options.showRain ?? false,
      );
      break;
    default:
      renderFlightWindow(ctx, width, height, t, sky, colors);
      break;
  }
}
