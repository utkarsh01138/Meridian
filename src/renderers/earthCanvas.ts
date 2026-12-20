import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldTopoRaw from '../../data/maps/world-110m.topojson?raw';
import {
  computeCumulativeDistances,
  destinationPoint,
  getSubsolarPoint,
  interpolatePolyline,
  sampleGreatCircle,
  slerpGreatCircle,
  toDegrees,
  toRadians,
} from '../engine/pathMath';
import type { Route, TransportMode, Waypoint } from '../engine/types';
import { getAirports, type Airport } from '../modes/routes';
import { prepareCanvas, readThemeColors, type ThemeColors } from './themeColors';

export type MapStyle = 'satellite' | 'vector';
export type FrameMode = 'follow' | 'framed' | 'world';

export interface ReachPreview {
  origin: Waypoint;
  minKm?: number;
  maxKm: number;
  targets: Airport[];
}

export interface EarthRenderOptions {
  route: Route | null;
  progress: number;
  now?: Date;
  showTerminator?: boolean;
  atlasRoutes?: Route[];
  mapStyle?: MapStyle;
  frameMode?: FrameMode;
  zoomMultiplier?: number;
  panOffset?: { dx: number; dy: number };
  reachPreview?: ReachPreview | null;
  onTileLoad?: () => void;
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

// --- Web Mercator helpers for Satellite tiles + Journey Framing ---
const MAX_MERC_LAT = 85.0511;

function clampLat(lat: number): number {
  return Math.max(-MAX_MERC_LAT, Math.min(MAX_MERC_LAT, lat));
}

function lonToMercX(lon: number): number {
  return (lon + 180) / 360;
}

function latToMercY(lat: number): number {
  const rad = toRadians(clampLat(lat));
  return (
    (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2
  );
}

interface Viewport {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  zoom: number;
}

function computeViewport(
  route: Route | null,
  progress: number,
  frameMode: FrameMode,
  zoomMultiplier: number,
  width: number,
  height: number,
  dpr: number,
  reachPreview?: ReachPreview | null,
): Viewport {
  const aspect = width / Math.max(1, height);
  const zMult = Math.max(0.25, Math.min(8, zoomMultiplier));

  if (reachPreview && reachPreview.maxKm < 14000) {
    // Frame around origin + max reachability radius so the map shrinks to reachable places
    const latDeg = Math.min(75, Math.max(6, (reachPreview.maxKm / 111.32) * 1.35));
    const cosLat = Math.max(0.25, Math.cos(toRadians(reachPreview.origin.lat)));
    const lonDeg = Math.min(175, latDeg / cosLat);

    let spanX = (lonDeg * 2) / 360;
    let spanY = spanX / aspect;
    const minSpanY =
      latToMercY(clampLat(reachPreview.origin.lat - latDeg)) -
      latToMercY(clampLat(reachPreview.origin.lat + latDeg));
    if (spanY < minSpanY) {
      spanY = minSpanY;
      spanX = spanY * aspect;
    }
    if (spanX > 1) {
      spanX = 1;
      spanY = spanX / aspect;
    }
    const cx = lonToMercX(reachPreview.origin.lon);
    const cy = Math.max(
      spanY / 2,
      Math.min(1 - spanY / 2, latToMercY(reachPreview.origin.lat)),
    );
    const zoom = Math.max(
      3,
      Math.min(9, Math.ceil(Math.log2(((width * dpr) / 256) * (1 / spanX)))),
    );
    return {
      minX: cx - spanX / 2,
      maxX: cx + spanX / 2,
      minY: cy - spanY / 2,
      maxY: cy + spanY / 2,
      zoom,
    };
  }

  if (frameMode === 'world' || !route || route.waypoints.length < 2) {
    // Full world Mercator centered — supports zoomMultiplier & pan when exploring
    const spanX = Math.min(1, Math.max(0.03, 1 / zMult));
    const spanY = spanX / aspect;
    const cx = 0.5;
    const cy = Math.max(spanY / 2, Math.min(1 - spanY / 2, 0.5));
    const zoom = Math.max(
      3,
      Math.min(10, Math.ceil(Math.log2(((width * dpr) / 256) * (1 / spanX)))),
    );
    return {
      minX: cx - spanX / 2,
      maxX: cx + spanX / 2,
      minY: cy - spanY / 2,
      maxY: cy + spanY / 2,
      zoom,
    };
  }

  const origin = route.waypoints[0];
  const dest = route.waypoints[route.waypoints.length - 1];

  if (frameMode === 'follow') {
    const t = Math.min(1, Math.max(0, progress));
    const cur =
      route.geometryType === 'polyline'
        ? interpolatePolyline(route.waypoints, t)
        : slerpGreatCircle(origin, dest, t);
    const cx = lonToMercX(cur.lon);
    const cy = latToMercY(cur.lat);
    const spanX = Math.min(0.6, Math.max(0.008, 0.035 / zMult));
    const spanY = spanX / aspect;
    const clampedCy = Math.max(spanY / 2, Math.min(1 - spanY / 2, cy));
    const zoom = Math.max(
      4,
      Math.min(12, Math.ceil(Math.log2(((width * dpr) / 256) * (1 / spanX)))),
    );
    return {
      minX: cx - spanX / 2,
      maxX: cx + spanX / 2,
      minY: clampedCy - spanY / 2,
      maxY: clampedCy + spanY / 2,
      zoom,
    };
  }

  const arc =
    route.geometryType === 'polyline'
      ? route.waypoints
      : sampleGreatCircle(origin, dest, 48);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  // Handle antimeridian if route crosses 180 deg
  const crossesAntimeridian = Math.abs(dest.lon - origin.lon) > 180;
  for (const pt of arc) {
    let x = lonToMercX(pt.lon);
    if (crossesAntimeridian && x < 0.5) x += 1;
    const y = latToMercY(pt.lat);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  // Add generous padding & enforce minimum span (~12 degrees)
  const rawW = Math.max(0.05, maxX - minX);
  const rawH = Math.max(0.04, maxY - minY);
  const padW = rawW * 0.45;
  const padH = rawH * 0.45;

  let spanX = (rawW + padW * 2) / zMult;
  let spanY = (rawH + padH * 2) / zMult;

  if (spanX / spanY > aspect) {
    spanY = spanX / aspect;
  } else {
    spanX = spanY * aspect;
  }

  // Cap span so we don't zoom out past full world
  if (spanX > 1) {
    spanX = 1;
    spanY = spanX / aspect;
  }

  const cx = (minX + maxX) / 2;
  let cy = (minY + maxY) / 2;
  cy = Math.max(spanY / 2, Math.min(1 - spanY / 2, cy));

  const worldTiles = Math.max(1, 1 / spanX);
  const zoom = Math.max(
    2,
    Math.min(11, Math.ceil(Math.log2(((width * dpr) / 256) * worldTiles))),
  );

  return {
    minX: cx - spanX / 2,
    maxX: cx + spanX / 2,
    minY: cy - spanY / 2,
    maxY: cy + spanY / 2,
    zoom,
  };
}

function projectToViewport(
  lon: number,
  lat: number,
  vp: Viewport,
  width: number,
  height: number,
): [number, number] {
  let mx = lonToMercX(lon);
  // Wrap to viewport center if antimeridian-shifted
  const vpCenter = (vp.minX + vp.maxX) / 2;
  if (mx - vpCenter > 0.5) mx -= 1;
  if (vpCenter - mx > 0.5) mx += 1;

  const my = latToMercY(lat);
  const x = ((mx - vp.minX) / (vp.maxX - vp.minX)) * width;
  const y = ((my - vp.minY) / (vp.maxY - vp.minY)) * height;
  return [x, y];
}

// --- Satellite Tile Cache (Esri World Imagery, no API key needed) ---
type TileEntry =
  | { status: 'loading' }
  | { status: 'ready'; img: HTMLImageElement }
  | { status: 'error' };

const tileCache = new Map<string, TileEntry>();

function drawTileLayer(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  width: number,
  height: number,
  layerKey: string,
  urlBuilder: (z: number, x: number, y: number) => string,
  onTileLoad?: () => void,
  alpha = 1,
): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  const z = vp.zoom;
  const n = Math.pow(2, z);

  const txStart = Math.floor(vp.minX * n);
  const txEnd = Math.floor(vp.maxX * n);
  const tyStart = Math.max(0, Math.floor(vp.minY * n));
  const tyEnd = Math.min(n - 1, Math.floor(vp.maxY * n));

  let drewAny = false;
  ctx.save();
  ctx.globalAlpha = alpha;

  for (let ty = tyStart; ty <= tyEnd; ty++) {
    for (let txRaw = txStart; txRaw <= txEnd; txRaw++) {
      const tx = ((txRaw % n) + n) % n;
      const key = `${layerKey}:${z}/${ty}/${tx}`;
      let entry = tileCache.get(key);

      if (!entry) {
        entry = { status: 'loading' };
        tileCache.set(key, entry);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          tileCache.set(key, { status: 'ready', img });
          onTileLoad?.();
        };
        img.onerror = () => {
          tileCache.set(key, { status: 'error' });
        };
        img.src = urlBuilder(z, tx, ty);
      }

      if (entry.status === 'ready') {
        const x0 = ((txRaw / n - vp.minX) / (vp.maxX - vp.minX)) * width;
        const x1 = (((txRaw + 1) / n - vp.minX) / (vp.maxX - vp.minX)) * width;
        const y0 = ((ty / n - vp.minY) / (vp.maxY - vp.minY)) * height;
        const y1 = (((ty + 1) / n - vp.minY) / (vp.maxY - vp.minY)) * height;
        ctx.drawImage(entry.img, x0, y0, x1 - x0 + 0.6, y1 - y0 + 0.6);
        drewAny = true;
      }
    }
  }

  ctx.restore();
  return drewAny;
}

function drawPolylineWithAntimeridian(
  ctx: CanvasRenderingContext2D,
  points: Waypoint[],
  vp: Viewport,
  width: number,
  height: number,
): void {
  if (points.length < 2) return;
  ctx.beginPath();
  const [x0, y0] = projectToViewport(points[0].lon, points[0].lat, vp, width, height);
  ctx.moveTo(x0, y0);

  for (let i = 1; i < points.length; i++) {
    const [x, y] = projectToViewport(points[i].lon, points[i].lat, vp, width, height);
    if (Math.abs(points[i].lon - points[i - 1].lon) > 180) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
}

/**
 * Smooth continuous solar day/night terminator polygon (replaces blocky grid).
 */
function drawDayNightTerminator(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  width: number,
  height: number,
  now: Date,
): void {
  const sun = getSubsolarPoint(now);
  const decl = toRadians(sun.lat);
  if (Math.abs(decl) < 1e-4) return;

  const steps = 120;
  const vpMinLon = vp.minX * 360 - 180;
  const vpMaxLon = vp.maxX * 360 - 180;

  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 16, 0.36)';
  ctx.beginPath();

  for (let i = 0; i <= steps; i++) {
    const lon = vpMinLon + (i / steps) * (vpMaxLon - vpMinLon);
    const dLon = toRadians(lon - sun.lon);
    const termLat = toDegrees(Math.atan(-Math.cos(dLon) / Math.tan(decl)));
    const [px, py] = projectToViewport(lon, termLat, vp, width, height);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }

  // Extend well past the top or bottom edge of the canvas regardless of panOffset
  const edgeY = sun.lat >= 0 ? height * 3 : -height * 2;
  ctx.lineTo(width + 20, edgeY);
  ctx.lineTo(-20, edgeY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function modeColor(mode: TransportMode, colors: ThemeColors): string {
  if (mode === 'train') return colors.modeTrain;
  if (mode === 'ship') return colors.modeShip;
  if (mode === 'car') return colors.modeCar;
  if (mode === 'space') return colors.modeSpace;
  return colors.modeFlight;
}

function drawVehicleIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bearingDeg: number,
  color: string,
  mode: TransportMode,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((bearingDeg * Math.PI) / 180);

  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = color;
  if (mode === 'flight') {
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(2.2, -2);
    ctx.lineTo(9, 2.5);
    ctx.lineTo(9, 4.5);
    ctx.lineTo(2.2, 2.2);
    ctx.lineTo(2.2, 6.5);
    ctx.lineTo(4.5, 8.5);
    ctx.lineTo(4.5, 9.5);
    ctx.lineTo(0, 8.2);
    ctx.lineTo(-4.5, 9.5);
    ctx.lineTo(-4.5, 8.5);
    ctx.lineTo(-2.2, 6.5);
    ctx.lineTo(-2.2, 2.2);
    ctx.lineTo(-9, 4.5);
    ctx.lineTo(-9, 2.5);
    ctx.lineTo(-2.2, -2);
    ctx.closePath();
    ctx.fill();
  } else if (mode === 'ship') {
    // Hull silhouette pointing up
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(4.5, -2);
    ctx.lineTo(4.5, 7);
    ctx.lineTo(0, 9);
    ctx.lineTo(-4.5, 7);
    ctx.lineTo(-4.5, -2);
    ctx.closePath();
    ctx.fill();
  } else if (mode === 'train') {
    // Streamlined locomotive nose
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(4, -4);
    ctx.lineTo(4, 8);
    ctx.lineTo(-4, 8);
    ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();
  } else {
    // Car chevron
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
  }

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

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const frameMode = options.frameMode ?? 'framed';
  const mapStyle = options.mapStyle ?? 'satellite';
  const baseVp = computeViewport(
    options.route,
    options.progress,
    frameMode,
    options.zoomMultiplier ?? 1,
    width,
    height,
    dpr,
    options.reachPreview,
  );

  // Apply interactive pan offset (clamped vertically to Mercator [0, 1])
  const pan = options.panOffset;
  const spanY = baseVp.maxY - baseVp.minY;
  let minY = baseVp.minY + (pan?.dy ?? 0);
  if (minY < 0) minY = 0;
  if (minY + spanY > 1) minY = Math.max(0, 1 - spanY);
  const vp: Viewport = pan
    ? {
        ...baseVp,
        minX: baseVp.minX + pan.dx,
        maxX: baseVp.maxX + pan.dx,
        minY,
        maxY: minY + spanY,
      }
    : baseVp;

  // 1. Ocean background
  ctx.fillStyle = colors.mapOcean;
  ctx.fillRect(0, 0, width, height);

  // 2. Vector Landmasses (always drawn as base / offline fallback)
  const rings = getLandRings();
  ctx.fillStyle = colors.mapLand;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 0.7;
  for (const ring of rings) {
    if (ring.length < 3) continue;
    ctx.beginPath();
    const [x0, y0] = projectToViewport(ring[0][0], ring[0][1], vp, width, height);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < ring.length; i++) {
      const [x, y] = projectToViewport(ring[i][0], ring[i][1], vp, width, height);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 3. Satellite Tile Overlay + CartoDB Place Labels (when online & satellite mode selected)
  if (mapStyle === 'satellite') {
    const hasTiles = drawTileLayer(
      ctx,
      vp,
      width,
      height,
      'esri-sat',
      (z, x, y) =>
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
      options.onTileLoad,
    );
    if (hasTiles) {
      // Subtle dark-mode grade so cyan/white HUD lines remain crisp
      ctx.fillStyle = 'rgba(5, 10, 20, 0.25)';
      ctx.fillRect(0, 0, width, height);

      // Real geographic boundaries & place labels overlay (softer in Globe mode)
      drawTileLayer(
        ctx,
        vp,
        width,
        height,
        'esri-labels',
        (z, x, y) =>
          `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`,
        options.onTileLoad,
        frameMode === 'world' ? 0.42 : 0.88,
      );
    }
  }

  // 4. Subtle graticule (30-degree grid)
  ctx.strokeStyle = colors.border;
  ctx.globalAlpha = mapStyle === 'satellite' ? 0.16 : 0.25;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = projectToViewport(lon, 0, vp, width, height);
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = projectToViewport(0, lat, vp, width, height);
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 5. Smooth UTC Day/Night Terminator
  if (options.showTerminator !== false) {
    drawDayNightTerminator(ctx, vp, width, height, options.now ?? new Date());
  }

  // 5.5 Offline Airport City Labels (when zoomed in)
  if (frameMode !== 'world' && vp.zoom >= 3) {
    const airports = getAirports();
    const placed: [number, number][] = [];
    const minSpacing = 105;
    const originCode = options.route?.origin;
    const destCode = options.route?.destination;

    ctx.font = '600 12.5px Inter, system-ui, sans-serif';
    for (const apt of airports) {
      if (apt.iata === originCode || apt.iata === destCode) continue;
      const [px, py] = projectToViewport(apt.lon, apt.lat, vp, width, height);
      if (px < 12 || px > width - 70 || py < 16 || py > height - 12) continue;

      const tooClose = placed.some(
        ([ox, oy]) => Math.hypot(px - ox, py - oy) < minSpacing,
      );
      if (tooClose) continue;

      placed.push([px, py]);
      ctx.fillStyle = colors.fg;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = 'rgba(4, 8, 16, 0.92)';
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeText(apt.city, px + 7, py + 4);
      ctx.fillText(apt.city, px + 7, py + 4);
      if (placed.length >= 24) break;
    }
    ctx.globalAlpha = 1;
  }

  // 6. Living Atlas historical routes
  if (options.atlasRoutes && options.atlasRoutes.length > 0) {
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1.4;
    for (const r of options.atlasRoutes) {
      if (r.waypoints.length >= 2) {
        ctx.strokeStyle = modeColor(r.mode, colors);
        const arc =
          r.geometryType === 'polyline'
            ? r.waypoints
            : sampleGreatCircle(r.waypoints[0], r.waypoints[1], 40);
        drawPolylineWithAntimeridian(ctx, arc, vp, width, height);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 6.5 Reachability translucent ring & target dots (when browsing by time range in IDLE)
  if (options.reachPreview) {
    const { origin, minKm = 0, maxKm, targets } = options.reachPreview;

    const sampleRing = (km: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let b = 0; b <= 72; b++) {
        const wp = destinationPoint(origin, (b / 72) * 360, km);
        pts.push(projectToViewport(wp.lon, wp.lat, vp, width, height));
      }
      return pts;
    };

    const traceRing = (pts: [number, number][], reverse = false) => {
      const len = pts.length;
      if (len === 0) return;
      const start = reverse ? pts[len - 1] : pts[0];
      ctx.moveTo(start[0], start[1]);
      for (let i = 1; i < len; i++) {
        const idx = reverse ? len - 1 - i : i;
        const prevIdx = reverse ? len - i : i - 1;
        if (Math.abs(pts[idx][0] - pts[prevIdx][0]) > width * 0.45) {
          ctx.moveTo(pts[idx][0], pts[idx][1]);
        } else {
          ctx.lineTo(pts[idx][0], pts[idx][1]);
        }
      }
    };

    const outerPts = sampleRing(maxKm);
    const innerPts = minKm > 50 ? sampleRing(minKm) : [];

    // Translucent annulus fill between minKm and maxKm
    ctx.save();
    ctx.beginPath();
    traceRing(outerPts, false);
    if (innerPts.length > 0) {
      traceRing(innerPts, true);
    }
    ctx.fillStyle = colors.accent;
    ctx.globalAlpha = 0.1;
    ctx.fill('evenodd');

    // Crisp dashed outer & inner range borders
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    traceRing(outerPts, false);
    ctx.stroke();

    if (innerPts.length > 0) {
      ctx.globalAlpha = 0.38;
      ctx.beginPath();
      traceRing(innerPts, false);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = colors.accent;
    for (const apt of targets) {
      const [rx, ry] = projectToViewport(apt.lon, apt.lat, vp, width, height);
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 7. Active Route
  const route = options.route;
  if (!route || route.waypoints.length < 2) return;

  const origin = route.waypoints[0];
  const dest = route.waypoints[route.waypoints.length - 1];
  const isPolyline = route.geometryType === 'polyline';
  const activeColor = modeColor(route.mode, colors);
  const fullArc = isPolyline
    ? route.waypoints
    : sampleGreatCircle(origin, dest, 72);

  // Planned route (dashed)
  ctx.save();
  ctx.strokeStyle = colors.fg;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  drawPolylineWithAntimeridian(ctx, fullArc, vp, width, height);
  ctx.restore();

  // Completed progress arc
  const t = Math.min(1, Math.max(0, options.progress));
  if (t > 0) {
    const completedArc: Waypoint[] = [];
    if (isPolyline) {
      const cum = computeCumulativeDistances(route.waypoints);
      const totalDist = cum[cum.length - 1] || 0;
      const targetDist = t * totalDist;
      completedArc.push(route.waypoints[0]);
      for (let i = 1; i < route.waypoints.length; i++) {
        if (cum[i] < targetDist) {
          completedArc.push(route.waypoints[i]);
        } else {
          const p = interpolatePolyline(route.waypoints, t, cum);
          completedArc.push({ lat: p.lat, lon: p.lon });
          break;
        }
      }
    } else {
      const steps = Math.max(2, Math.round(t * 72));
      for (let i = 0; i <= steps; i++) {
        const p = slerpGreatCircle(origin, dest, (i / steps) * t);
        completedArc.push({ lat: p.lat, lon: p.lon });
      }
    }
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 2.6;
    drawPolylineWithAntimeridian(ctx, completedArc, vp, width, height);
  }

  // Intermediate milestone nodes along polylines
  if (isPolyline && route.waypoints.length > 2) {
    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
    for (let i = 1; i < route.waypoints.length - 1; i++) {
      const wp = route.waypoints[i];
      const [wx, wy] = projectToViewport(wp.lon, wp.lat, vp, width, height);
      ctx.beginPath();
      ctx.arc(wx, wy, 3, 0, Math.PI * 2);
      ctx.fillStyle = activeColor;
      ctx.fill();
      if (wp.name && frameMode !== 'world') {
        ctx.strokeStyle = 'rgba(4, 8, 16, 0.9)';
        ctx.lineWidth = 3;
        ctx.strokeText(wp.name, wx + 6, wy + 3);
        ctx.fillStyle = colors.fg;
        ctx.fillText(wp.name, wx + 6, wy + 3);
      }
    }
  }

  // Origin & Destination markers + codes
  const endpoints = [
    { wp: origin, code: route.origin },
    { wp: dest, code: route.destination },
  ];
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const ep of endpoints) {
    const [px, py] = projectToViewport(ep.wp.lon, ep.wp.lat, vp, width, height);
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fillStyle = colors.fg;
    ctx.fill();

    ctx.fillStyle = colors.fg;
    ctx.fillText(ep.code, px + 8, py + 4);
  }

  // Current vehicle position
  const current = isPolyline
    ? interpolatePolyline(route.waypoints, t)
    : slerpGreatCircle(origin, dest, t);
  const [ax, ay] = projectToViewport(current.lon, current.lat, vp, width, height);
  drawVehicleIcon(ctx, ax, ay, current.bearingDeg, activeColor, route.mode);
}
