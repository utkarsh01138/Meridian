export interface MapCameraTarget {
  zoomMultiplier: number;
  panX: number;
  panY: number;
}

/**
 * Shared pointer + wheel + 2-finger pinch controller for interactive Earth canvases.
 */
export class MapInteractionController {
  private pointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;
  private lastSingle: { x: number; y: number } | null = null;

  get isDragging(): boolean {
    return this.pointers.size > 0;
  }

  onWheel(e: WheelEvent, target: MapCameraTarget): void {
    e.preventDefault();
    // Trackpad pinch sets ctrlKey=true with smooth deltaY; mouse wheel uses discrete steps
    const factor = e.ctrlKey
      ? Math.exp(-e.deltaY * 0.01)
      : e.deltaY < 0
        ? 1.18
        : 1 / 1.18;

    target.zoomMultiplier = Math.max(
      0.4,
      Math.min(12, Number((target.zoomMultiplier * factor).toFixed(3))),
    );
  }

  onPointerDown(e: PointerEvent): void {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (this.pointers.size === 1) {
      this.lastSingle = { x: e.clientX, y: e.clientY };
      this.lastPinchDist = null;
    } else if (this.pointers.size === 2) {
      this.lastSingle = null;
      this.lastPinchDist = this.getPinchDist();
    }
  }

  onPointerMove(
    e: PointerEvent,
    canvasEl: HTMLCanvasElement | null,
    target: MapCameraTarget,
  ): void {
    if (!this.pointers.has(e.pointerId) || !canvasEl) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size === 2) {
      const dist = this.getPinchDist();
      if (this.lastPinchDist && dist && this.lastPinchDist > 0) {
        const ratio = dist / this.lastPinchDist;
        target.zoomMultiplier = Math.max(
          0.4,
          Math.min(12, Number((target.zoomMultiplier * ratio).toFixed(3))),
        );
      }
      this.lastPinchDist = dist;
      return;
    }

    if (this.pointers.size === 1 && this.lastSingle) {
      const rect = canvasEl.getBoundingClientRect();
      const dxPx = e.clientX - this.lastSingle.x;
      const dyPx = e.clientY - this.lastSingle.y;
      this.lastSingle = { x: e.clientX, y: e.clientY };

      const sens = 1 / (Math.max(1, rect.width) * target.zoomMultiplier * 1.4);
      target.panX -= dxPx * sens;
      target.panY -= dyPx * sens;
    }
  }

  onPointerUp(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    if (this.pointers.size === 1) {
      const remaining = Array.from(this.pointers.values())[0];
      this.lastSingle = { ...remaining };
      this.lastPinchDist = null;
    } else if (this.pointers.size === 0) {
      this.lastSingle = null;
      this.lastPinchDist = null;
    }
  }

  private getPinchDist(): number | null {
    const pts = Array.from(this.pointers.values());
    if (pts.length < 2) return null;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }
}
