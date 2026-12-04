import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldTopoRaw from '../../data/maps/world-110m.topojson?raw';
import {
  getSubsolarPoint,
  sampleGreatCircle,
  slerpGreatCircle,
  toRadians,
} from '../engine/pathMath';
import type { Route, Waypoint } from '../engine/types';
import { prepareCanvas, readThemeColors } from './themeColors';

export interface EarthRenderOptions {
  route: Route | null;
  progress: number;
  now?: Date;
  showTerminator?: boolean;
  atlasRoutes?: Route[];
}

type Ring = number[][];

let cachedLandRings: Ring[] | null = null;

function getLandRings(): Ring[] {
  if (cachedLandRings) return cachedLandRings;

  const topology = JSON.parse(worldTopoRaw) as Topology<{
    land: GeometryCollection;
  }>;
  const geo = feature(topology, topology.objects.land);
  const rings: Ring[] = [];

  const extractCoords = (geom: GeoJSON.Geometry) => {
    if (geom.type === 'Polygon') {
      for (const ring of geom.coordinates) rings.push(ring);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        for (const ring of poly) rings.push(ring);
      }
    } else if (geom.type === 'GeometryCollection') {
      for (const child of geom.geometries) extractCoords(child);
    }
  };

  for (const f of geo.features) {
    if (f.geometry) extractCoords(f.geometry);
  }

  cachedLandRings = rings;
  return rings;
}

function project(
  lon: number,
  lat: number,
  width: number,
  height: number,
): [number, number] {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return [x, y];
}

function drawPolylineWithAntimeridian(
  ctx: CanvasRenderingContext2D,
  points: Waypoint[],
  width: number,
  height: number,
): void {
  if (points.length < 2) return;
  ctx.beginPath();
  let [prevX, prevY] = project(points[0].lon, points[0].lat, width, height);
  ctx.moveTo(prevX, prevY);

  for (let i = 1; i < points.length; i++) {
    const [x, y] = project(points[i].lon, points[i].lat, width, height);
    if (Math.abs(points[i].lon - points[i - 1].lon) > 180) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
    prevX = x;
    prevY = y;
  }
  ctx.stroke();
}

function drawDayNightTerminator(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  now: Date,
): void {
  const sun = getSubsolarPoint(now);
  const sunLat = toRadians(sun.lat);
  const sunLon = toRadians(sun.lon);

  const cols = 72;
  const rows = 36;
  const cellW = width / cols;
  const cellH = height / rows;

  ctx.fillStyle = 'rgba(2, 6, 14, 0.34)';
  for (let c = 0; c < cols; c++) {
    const lon = toRadians(((c + 0.5) / cols) * 360 - 180);
    for (let r = 0; r < rows; r++) {
      const lat = toRadians(90 - ((r + 0.5) / rows) * 180);
      const cosZenith =
        Math.sin(lat) * Math.sin(sunLat) +
        Math.cos(lat) * Math.cos(sunLat) * Math.cos(lon - sunLon);
      if (cosZenith < 0) {
        ctx.fillRect(c * cellW, r * cellH, cellW + 0.5, cellH + 0.5);
      }
    }
  }
}

function drawPlaneIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bearingDeg: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((bearingDeg * Math.PI) / 180);

  // Subtle radar ring around aircraft
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Crisp vector aircraft pointing up (0 deg = North)
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(2, -2);
  ctx.lineTo(8, 2);
  ctx.lineTo(8, 4);
  ctx.lineTo(2, 2);
  ctx.lineTo(2, 6);
  ctx.lineTo(4, 8);
  ctx.lineTo(4, 9);
  ctx.lineTo(0, 8);
  ctx.lineTo(-4, 9);
  ctx.lineTo(-4, 8);
  ctx.lineTo(-2, 6);
  ctx.lineTo(-2, 2);
  ctx.lineTo(-8, 4);
  ctx.lineTo(-8, 2);
  ctx.lineTo(-2, -2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function renderEarthCanvas(
  canvas: HTMLCanvasElement,
  options: EarthRenderOptions,
): void {
  const prep = prepareCanvas(canvas);
  if (!prep) return;
  const { ctx, width, height } = prep;
  const colors = readThemeColors(canvas);

  // 1. Ocean background
  ctx.fillStyle = colors.mapOcean;
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle graticule (30-degree grid)
  ctx.strokeStyle = colors.border;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = project(lon, 0, width, height);
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = project(0, lat, width, height);
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 3. Natural Earth Landmasses
  const rings = getLandRings();
  ctx.fillStyle = colors.mapLand;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 0.6;
  for (const ring of rings) {
    if (ring.length < 3) continue;
    ctx.beginPath();
    const [x0, y0] = project(ring[0][0], ring[0][1], width, height);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < ring.length; i++) {
      const [x, y] = project(ring[i][0], ring[i][1], width, height);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 4. Live offline UTC Day/Night Terminator
  if (options.showTerminator !== false) {
    drawDayNightTerminator(ctx, width, height, options.now ?? new Date());
  }

  // 5. Living Atlas historical routes (if provided)
  if (options.atlasRoutes && options.atlasRoutes.length > 0) {
    ctx.strokeStyle = colors.mapLine;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.25;
    for (const r of options.atlasRoutes) {
      if (r.waypoints.length >= 2) {
        const arc = sampleGreatCircle(r.waypoints[0], r.waypoints[1], 40);
        drawPolylineWithAntimeridian(ctx, arc, width, height);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 6. Active Route
  const route = options.route;
  if (!route || route.waypoints.length < 2) return;

  const origin = route.waypoints[0];
  const dest = route.waypoints[route.waypoints.length - 1];
  const fullArc = sampleGreatCircle(origin, dest, 72);

  // Planned route (dashed)
  ctx.save();
  ctx.strokeStyle = colors.fgMuted;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  drawPolylineWithAntimeridian(ctx, fullArc, width, height);
  ctx.restore();

  // Completed progress arc
  const t = Math.min(1, Math.max(0, options.progress));
  if (t > 0) {
    const steps = Math.max(2, Math.round(t * 72));
    const completedArc: Waypoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const p = slerpGreatCircle(origin, dest, (i / steps) * t);
      completedArc.push({ lat: p.lat, lon: p.lon });
    }
    ctx.strokeStyle = colors.modeFlight;
    ctx.lineWidth = 2.4;
    drawPolylineWithAntimeridian(ctx, completedArc, width, height);
  }

  // Origin & Destination markers + IATA labels
  const endpoints = [
    { wp: origin, code: route.origin },
    { wp: dest, code: route.destination },
  ];
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const ep of endpoints) {
    const [px, py] = project(ep.wp.lon, ep.wp.lat, width, height);
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = colors.fg;
    ctx.fill();

    ctx.fillStyle = colors.fg;
    ctx.fillText(ep.code, px + 7, py + 4);
  }

  // Current aircraft position
  const current = slerpGreatCircle(origin, dest, t);
  const [ax, ay] = project(current.lon, current.lat, width, height);
  drawPlaneIcon(ctx, ax, ay, current.bearingDeg, colors.modeFlight);
}
