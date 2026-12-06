<script lang="ts">
  import {
    Crosshair,
    Eye,
    EyeOff,
    Maximize2,
    Pause,
    Play,
    Square,
    Volume2,
    VolumeX,
    ZoomIn,
    ZoomOut,
  } from '@lucide/svelte';
  import { hohmannTransferPoint, slerpGreatCircle } from '../../engine/pathMath';
  import { renderEarthCanvas } from '../../renderers/earthCanvas';
  import { renderSpaceCanvas } from '../../renderers/spaceCanvas';
  import { formatDurationMs, journey } from '../stores/journey.svelte';

  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let dragging = $state(false);
  let lastPointer = { x: 0, y: 0 };

  const isPaused = $derived(journey.journeyState === 'PAUSED');
  const pctText = $derived(`${Math.round(journey.progress * 100)}%`);
  const distanceCovered = $derived(
    Math.round(journey.selectedRoute.distanceKm * journey.progress),
  );

  // Realistic climb/cruise/descent + subtle atmospheric/wind fluctuations
  const flightTelemetry = $derived.by(() => {
    const p = journey.progress;
    const wps = journey.selectedRoute.waypoints;
    const pt =
      wps.length >= 2
        ? slerpGreatCircle(wps[0], wps[wps.length - 1], p)
        : { bearingDeg: 0 };
    const hdg = String(Math.round(pt.bearingDeg)).padStart(3, '0');

    // Smooth deterministic wave based on progress
    const waveA = Math.sin(p * Math.PI * 28);
    const waveB = Math.cos(p * Math.PI * 19);

    let altFt: number;
    let speedKts: number;

    if (p < 0.1) {
      const climbT = p / 0.1;
      altFt = 1500 + climbT * 34500 + waveA * 40;
      speedKts = 230 + climbT * 245 + waveB * 6;
    } else if (p > 0.9) {
      const descT = (1 - p) / 0.1;
      altFt = 1200 + descT * 34800 + waveA * 40;
      speedKts = 195 + descT * 280 + waveB * 6;
    } else {
      altFt = 36000 + waveA * 85 + waveB * 35;
      speedKts = 480 + waveA * 12 + waveB * 7;
    }

    return {
      heading: `${hdg}°`,
      speed: `${Math.round(speedKts)} kts`,
      altitude: `${Math.round(altFt / 10) * 10}`.replace(
        /\B(?=(\d{3})+(?!\d))/g,
        ',',
      ) + ' ft',
    };
  });

  const spaceTelemetry = $derived.by(() => {
    const mission = journey.activeSpaceMission;
    if (!mission) {
      return { phase: 'Coast', velocity: '7.66 km/s' };
    }
    const pt = hohmannTransferPoint(mission.r1, mission.r2, journey.progress);
    const phaseIdx = Math.min(
      mission.phases.length - 1,
      Math.floor(journey.progress * mission.phases.length),
    );
    const microDrift = Math.sin(journey.progress * Math.PI * 22) * 0.04;
    const vel = Math.max(0.5, 7.66 * pt.velocityNorm + microDrift).toFixed(2);
    return {
      phase: mission.phases[phaseIdx] ?? 'Coast',
      velocity: `${vel} km/s`,
    };
  });

  function draw() {
    if (!canvasEl || journey.viewLayer === 'pure') return;
    if (journey.selectedMode === 'space') {
      renderSpaceCanvas(canvasEl, {
        mission: journey.activeSpaceMission,
        progress: journey.progress,
      });
    } else {
      renderEarthCanvas(canvasEl, {
        route: journey.selectedRoute,
        progress: journey.progress,
        atlasRoutes: journey.showAtlasOnMap ? journey.completedFlightRoutes : [],
        mapStyle: journey.mapStyle,
        frameMode: journey.frameMode,
        zoomMultiplier: journey.zoomMultiplier,
        panOffset: { dx: journey.panX, dy: journey.panY },
        onTileLoad: () => draw(),
      });
    }
  }

  $effect(() => {
    void journey.progress;
    void journey.selectedRoute;
    void journey.theme;
    void journey.viewLayer;
    void journey.mapStyle;
    void journey.frameMode;
    void journey.zoomMultiplier;
    void journey.panX;
    void journey.panY;
    void journey.showAtlasOnMap;
    draw();
  });

  function handleWheel(e: WheelEvent) {
    if (journey.selectedMode !== 'flight') return;
    e.preventDefault();
    if (e.deltaY < 0) journey.zoomIn();
    else journey.zoomOut();
  }

  function handlePointerDown(e: PointerEvent) {
    if (journey.selectedMode !== 'flight') return;
    dragging = true;
    lastPointer = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragging || !canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const dxPx = e.clientX - lastPointer.x;
    const dyPx = e.clientY - lastPointer.y;
    lastPointer = { x: e.clientX, y: e.clientY };

    // Scale drag speed to current zoom level
    const sens = 1 / (Math.max(1, rect.width) * journey.zoomMultiplier * 1.4);
    journey.panX -= dxPx * sens;
    journey.panY -= dyPx * sens;
  }

  function handlePointerUp(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
  }

  $effect(() => {
    if (!canvasEl) return;
    const observer = new ResizeObserver(() => draw());
    observer.observe(canvasEl);
    return () => observer.disconnect();
  });

  function toggleFullscreen() {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  }
</script>

<section class="hud-shell" class:pure={journey.viewLayer === 'pure'}>
  {#if journey.viewLayer === 'map'}
    <div
      class="canvas-wrap"
      class:dragging
      role="application"
      aria-label="Interactive Map Viewport"
      onwheel={handleWheel}
      onpointerdown={handlePointerDown}
      onpointermove={handlePointerMove}
      onpointerup={handlePointerUp}
      onpointercancel={handlePointerUp}
    >
      <canvas bind:this={canvasEl} class="telemetry-canvas"></canvas>

      {#if journey.selectedMode === 'flight'}
        <div class="map-overlay-controls">
          <div class="cam-segmented" role="group" aria-label="Camera Mode">
            <button
              class="cam-btn"
              class:active={journey.frameMode === 'framed'}
              onclick={() => {
                journey.frameMode = 'framed';
                journey.resetCamera();
              }}
            >
              Route
            </button>
            <button
              class="cam-btn"
              class:active={journey.frameMode === 'follow'}
              onclick={() => {
                journey.frameMode = 'follow';
                journey.resetCamera();
              }}
            >
              Track
            </button>
            <button
              class="cam-btn"
              class:active={journey.frameMode === 'world'}
              onclick={() => {
                journey.frameMode = 'world';
                journey.resetCamera();
              }}
            >
              Globe
            </button>
          </div>

          <div class="zoom-group">
            <button
              class="map-icon-btn"
              onclick={() => journey.zoomIn()}
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn size={14} />
            </button>
            <button
              class="map-icon-btn"
              onclick={() => journey.zoomOut()}
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut size={14} />
            </button>
            {#if journey.panX !== 0 || journey.panY !== 0 || journey.zoomMultiplier !== 1}
              <button
                class="map-icon-btn"
                onclick={() => journey.resetCamera()}
                title="Recenter camera"
                aria-label="Recenter camera"
              >
                <Crosshair size={14} />
              </button>
            {/if}
          </div>
        </div>
      {/if}

      {#if isPaused}
        <div class="paused-badge">PAUSED</div>
      {/if}
    </div>
  {/if}

  <div class="hud-bar">
    <div class="hud-primary">
      <div class="route-pill">
        <span class="code">{journey.selectedRoute.origin}</span>
        <span class="arrow">→</span>
        <span class="code">{journey.selectedRoute.destination}</span>
        <span class="tag-pill">{journey.selectedTag}</span>
      </div>
      <div class="countdown">{formatDurationMs(journey.remainingMs)}</div>
    </div>

    <div class="progress-track" aria-label="Journey progress">
      <div class="progress-fill" style:width={pctText}></div>
    </div>

    <div class="telemetry-grid">
      {#if journey.selectedMode === 'space'}
        <div class="stat">
          <span class="stat-label">PHASE</span>
          <span class="stat-val">{spaceTelemetry.phase}</span>
        </div>
        <div class="stat">
          <span class="stat-label">VELOCITY</span>
          <span class="stat-val">{spaceTelemetry.velocity}</span>
        </div>
      {:else}
        <div class="stat">
          <span class="stat-label">ALTITUDE</span>
          <span class="stat-val">{flightTelemetry.altitude}</span>
        </div>
        <div class="stat">
          <span class="stat-label">SPEED</span>
          <span class="stat-val">{flightTelemetry.speed}</span>
        </div>
        <div class="stat">
          <span class="stat-label">HEADING</span>
          <span class="stat-val">{flightTelemetry.heading}</span>
        </div>
      {/if}
      <div class="stat">
        <span class="stat-label">DISTANCE</span>
        <span class="stat-val">
          {distanceCovered.toLocaleString()} / {journey.selectedRoute.distanceKm.toLocaleString()} km
        </span>
      </div>
    </div>

    <div class="controls-row">
      <button
        class="ctrl-btn primary"
        onclick={() => journey.togglePause()}
        title="Space: Pause / Resume"
      >
        {#if isPaused}
          <Play size={16} />
          Resume
        {:else}
          <Pause size={16} />
          Pause
        {/if}
      </button>

      <button
        class="ctrl-btn"
        onclick={() => journey.toggleMute()}
        title="M: Mute / Unmute Audio"
        aria-label="Mute or Unmute Audio"
      >
        {#if journey.muted}
          <VolumeX size={16} />
        {:else}
          <Volume2 size={16} />
        {/if}
      </button>

      {#if journey.audioBlocked}
        <button
          class="ctrl-btn audio-pill"
          onclick={() => journey.resumeBlockedAudio()}
        >
          Click to resume audio
        </button>
      {/if}

      <button
        class="ctrl-btn"
        onclick={() => journey.toggleViewLayer()}
        title="V: Toggle Pure Mode"
      >
        {#if journey.viewLayer === 'pure'}
          <Eye size={16} />
          Map
        {:else}
          <EyeOff size={16} />
          Pure
        {/if}
      </button>

      <button
        class="ctrl-btn hide-mini"
        onclick={toggleFullscreen}
        title="F: Fullscreen"
      >
        <Maximize2 size={16} />
      </button>

      <button
        class="ctrl-btn danger"
        onclick={() => journey.abortJourney()}
        title="End journey early"
      >
        <Square size={15} />
        End
      </button>
    </div>
  </div>
</section>

<style>
  .hud-shell {
    width: 100%;
    max-width: min(1320px, 96vw);
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .hud-shell.pure {
    max-width: 480px;
  }

  .canvas-wrap {
    position: relative;
    width: 100%;
    height: min(68vh, 720px);
    min-height: 260px;
    background: var(--map-ocean);
    border: 1px solid var(--border);
    border-radius: 14px;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
  }

  .canvas-wrap.dragging {
    cursor: grabbing;
  }

  .telemetry-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .paused-badge {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    padding: 0.25rem 0.6rem;
    border-radius: 6px;
    background: rgba(11, 15, 23, 0.82);
    border: 1px solid var(--accent);
    color: var(--accent);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .map-overlay-controls {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    display: flex;
    align-items: center;
    gap: 0.45rem;
    z-index: 5;
  }

  .cam-segmented,
  .zoom-group {
    display: flex;
    align-items: center;
    background: rgba(11, 15, 23, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 2px;
    gap: 2px;
  }

  .cam-btn {
    background: transparent;
    border: none;
    color: var(--fg-muted);
    padding: 0.28rem 0.55rem;
    border-radius: 6px;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
  }

  .cam-btn.active {
    background: var(--accent-dim);
    color: var(--accent);
    font-weight: 600;
  }

  .map-icon-btn {
    background: transparent;
    border: none;
    color: var(--fg-muted);
    padding: 0.28rem 0.4rem;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    cursor: pointer;
  }

  .map-icon-btn:hover,
  .cam-btn:hover {
    color: var(--fg);
  }

  .hud-bar {
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 1rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }

  .hud-primary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .route-pill {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 1rem;
    font-weight: 700;
  }

  .arrow {
    color: var(--accent);
  }

  .tag-pill {
    font-family: inherit;
    font-size: 0.75rem;
    font-weight: 500;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    background: var(--accent-dim);
    color: var(--accent);
  }

  .countdown {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 1.75rem;
    font-weight: 700;
    color: var(--fg);
    letter-spacing: 0.03em;
  }

  .progress-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: var(--bg);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: var(--accent);
    transition: width 0.3s linear;
  }

  .telemetry-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 0.6rem;
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }

  .stat-label {
    font-size: 0.68rem;
    letter-spacing: 0.08em;
    color: var(--fg-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .stat-val {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--fg);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .controls-row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .ctrl-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.8rem;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg-panel);
    color: var(--fg);
    font-size: 0.84rem;
    font-weight: 500;
    cursor: pointer;
  }

  .ctrl-btn.primary {
    background: var(--accent);
    color: #06101c;
    border-color: transparent;
    font-weight: 600;
  }

  .ctrl-btn.danger {
    margin-left: auto;
    color: #fca5a5;
  }

  .ctrl-btn.audio-pill {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-dim);
  }

  /* Tiling WM Mini-HUD / narrow split support */
  @media (max-width: 420px) {
    .telemetry-grid,
    .hide-mini {
      display: none;
    }
    .countdown {
      font-size: 1.4rem;
    }
  }
</style>
