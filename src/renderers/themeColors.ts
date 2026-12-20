export interface ThemeColors {
  bg: string;
  fg: string;
  fgMuted: string;
  border: string;
  accent: string;
  mapLand: string;
  mapOcean: string;
  mapLine: string;
  modeFlight: string;
  modeSpace: string;
  modeTrain: string;
  modeShip: string;
  modeCar: string;
}

export function readThemeColors(el: HTMLElement): ThemeColors {
  const s = getComputedStyle(el);
  const get = (prop: string, fallback: string): string =>
    s.getPropertyValue(prop).trim() || fallback;

  return {
    bg: get('--bg', '#0b0f17'),
    fg: get('--fg', '#e6edf7'),
    fgMuted: get('--fg-muted', '#8b9bb4'),
    border: get('--border', '#253147'),
    accent: get('--accent', '#38bdf8'),
    mapLand: get('--map-land', '#162033'),
    mapOcean: get('--map-ocean', '#090d14'),
    mapLine: get('--map-line', '#38bdf8'),
    modeFlight: get('--mode-flight', '#38bdf8'),
    modeSpace: get('--mode-space', '#a78bfa'),
    modeTrain: get('--mode-train', '#fbbf24'),
    modeShip: get('--mode-ship', '#2dd4bf'),
    modeCar: get('--mode-car', '#34d399'),
  };
}

/**
 * Resizes a canvas backing store to match its CSS display size * devicePixelRatio.
 * Returns the logical CSS width and height and sets the 2D context transform.
 */
export function prepareCanvas(
  canvas: HTMLCanvasElement,
): { ctx: CanvasRenderingContext2D; width: number; height: number } | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width || canvas.width));
  const height = Math.max(1, Math.floor(rect.height || canvas.height));

  const targetW = Math.floor(width * dpr);
  const targetH = Math.floor(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}
