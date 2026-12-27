<script lang="ts">
  import {
    CloudRain,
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
  import {
    hohmannTransferPoint,
    interpolatePolyline,
    slerpGreatCircle,
  } from '../../engine/pathMath';
  import { renderCockpitCanvas } from '../../renderers/cockpitCanvas';
  import { renderEarthCanvas } from '../../renderers/earthCanvas';
  import { MapInteractionController } from '../../renderers/mapInteraction';
  import { renderSpaceCanvas } from '../../renderers/spaceCanvas';
  import { formatDurationMs, journey } from '../stores/journey.svelte';

  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let dragging = $state(false);
  let animTimeSec = 0;
  const mapCtrl = new MapInteractionController();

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

  const polylineTelemetry = $derived.by(() => {
    const p = journey.progress;
    const wps = journey.selectedRoute.waypoints;
    const pt = interpolatePolyline(wps, p);
    const hdg = `${String(Math.round(pt.bearingDeg)).padStart(3, '0')}°`;
    const wave = Math.sin(p * Math.PI * 24);

    // Find next named waypoint ahead of current progress
    let nextStop = journey.selectedRoute.destination;
    if (wps.length > 2) {
      const idx = Math.min(
        wps.length - 1,
        Math.floor(p * (wps.length - 1)) + 1,
      );
      nextStop = wps[idx]?.name ?? journey.selectedRoute.destination;
    }

    if (journey.selectedMode === 'train') {
      const speedKmh = Math.round(165 + wave * 18);
      return {
        col1Label: 'SPEED',
        col1Val: `${speedKmh} km/h`,
        col2Label: 'NEXT STOP',
        col2Val: nextStop,
        col3Label: 'HEADING',
        col3Val: hdg,
      };
    }
    if (journey.selectedMode === 'ship') {
      const speedKts = (18.5 + wave * 1.4).toFixed(1);
      return {
        col1Label: 'SPEED',
        col1Val: `${speedKts} kts`,
        col2Label: 'NEXT PORT',
        col2Val: nextStop,
        col3Label: 'HEADING',
        col3Val: hdg,
      };
    }
    // Car
    const speedKmh = Math.round(88 + wave * 9);
    return {
      col1Label: 'SPEED',
      col1Val: `${speedKmh} km/h`,
      col2Label: 'NEXT WAYPOINT',
      col2Val: nextStop,
      col3Label: 'HEADING',
      col3Val: hdg,
    };
  });

  function draw() {
    if (!canvasEl || journey.viewLayer === 'pure') return;

    if (journey.viewLayer === 'cockpit') {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      renderCockpitCanvas(canvasEl, {
        mode: journey.selectedMode,
        route: journey.selectedRoute,
        progress: journey.progress,
        animTimeSec,
        showRain: journey.cockpitRain,
        reducedMotion,
      });
      return;
    }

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
    void journey.cockpitRain;
    draw();
  });

  // Low-CPU (~30fps) animation loop strictly for active First-Person Cockpit view
  $effect(() => {
    if (
      journey.viewLayer !== 'cockpit' ||
      journey.journeyState !== 'IN_TRANSIT'
    ) {
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    let lastTs = performance.now();
    let accum = 0;

    const step = (ts: number) => {
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      accum += dt;
      if (accum >= 0.033) {
        animTimeSec += accum;
        accum = 0;
        draw();
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  });

  function handleWheel(e: WheelEvent) {
    if (journey.viewLayer !== 'map' || journey.selectedMode === 'space') return;
    mapCtrl.onWheel(e, journey);
  }

  function handlePointerDown(e: PointerEvent) {
    if (journey.viewLayer !== 'map' || journey.selectedMode === 'space') return;
    mapCtrl.onPointerDown(e);
    dragging = mapCtrl.isDragging;
  }

  function handlePointerMove(e: PointerEvent) {
    mapCtrl.onPointerMove(e, canvasEl, journey);
  }

  function handlePointerUp(e: PointerEvent) {
    mapCtrl.onPointerUp(e);
    dragging = mapCtrl.isDragging;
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
  {#if journey.viewLayer !== 'pure'}
    <div
      class="canvas-wrap"
      class:dragging
      class:cockpit-mode={journey.viewLayer === 'cockpit'}
      role="application"
      aria-label={journey.viewLayer === 'cockpit'
        ? 'First-Person Window Viewport'
        : 'Interactive Map Viewport'}
      onwheel={handleWheel}
    >
      <canvas
        bind:this={canvasEl}
        class="telemetry-canvas"
        onpointerdown={handlePointerDown}
        onpointermove={handlePointerMove}
        onpointerup={handlePointerUp}
        onpointercancel={handlePointerUp}
      ></canvas>

      <div class="map-overlay-controls">
        <div class="cam-segmented" role="group" aria-label="View Layer">
          <button
            class="cam-btn"
            class:active={journey.viewLayer === 'map'}
            onclick={() => (journey.viewLayer = 'map')}
          >
            Map
          </button>
          <button
            class="cam-btn"
            class:active={journey.viewLayer === 'cockpit'}
            onclick={() => (journey.viewLayer = 'cockpit')}
          >
            Window
          </button>
        </div>

        {#if journey.viewLayer === 'map' && journey.selectedMode !== 'space'}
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
        {:else if journey.viewLayer === 'cockpit' && journey.selectedMode === 'car'}
          <button
            class="rain-chip"
            class:active={journey.cockpitRain}
            onclick={() => (journey.cockpitRain = !journey.cockpitRain)}
            title="Toggle rain on windshield"
          >
            <CloudRain size={13} />
            Rain
          </button>
        {/if}
      </div>

      {#if isPaused}
        <div class="paused-badge">PAUSED</div>
      {/if}
    </div>
  {/if}

  <div class="hud-bar">
    <div class="hud-primary">
      <div class="route-pill">
        <span class="mode-tag">{journey.selectedMode.toUpperCase()}</span>
        <span class="code">{journey.selectedRoute.origin}</span>
        <span class="arrow">→</span>
        <span class="code">{journey.selectedRoute.destination}</span>
        <span class="tag-pill">{journey.selectedTag}</span>
      </div>
      <div class="countdown-group">
        <span class="pct-pill">{pctText}</span>
        <div class="countdown">{formatDurationMs(journey.remainingMs)}</div>
      </div>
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
      {:else if journey.selectedMode === 'flight'}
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
      {:else}
        <div class="stat">
          <span class="stat-label">{polylineTelemetry.col1Label}</span>
          <span class="stat-val">{polylineTelemetry.col1Val}</span>
        </div>
        <div class="stat">
          <span class="stat-label">{polylineTelemetry.col2Label}</span>
          <span class="stat-val">{polylineTelemetry.col2Val}</span>
        </div>
        <div class="stat">
          <span class="stat-label">{polylineTelemetry.col3Label}</span>
          <span class="stat-val">{polylineTelemetry.col3Val}</span>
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
        title="V: Cycle View (Map → Window → Pure)"
      >
        {#if journey.viewLayer === 'pure'}
          <Eye size={16} />
          Map
        {:else if journey.viewLayer === 'cockpit'}
          <EyeOff size={16} />
          Pure
        {:else}
          <Eye size={16} />
          Window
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
    border: 1px solid var(--border-bright);
    border-radius: 12px;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
  }

  .canvas-wrap.dragging {
    cursor: grabbing;
  }

  .canvas-wrap.cockpit-mode {
    cursor: default;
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
    padding: 0.25rem 0.65rem;
    border-radius: 6px;
    background: rgba(7, 11, 18, 0.88);
    border: 1px solid #fbbf24;
    color: #fbbf24;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.1em;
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
    background: rgba(7, 11, 18, 0.82);
    backdrop-filter: blur(10px);
    border: 1px solid var(--border-bright);
    border-radius: 8px;
    padding: 2px;
    gap: 2px;
  }

  .cam-btn {
    background: transparent;
    border: none;
    color: var(--fg-muted);
    padding: 0.28rem 0.58rem;
    border-radius: 6px;
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
  }

  .cam-btn.active {
    background: var(--accent-dim);
    color: var(--accent);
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

  .rain-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: rgba(7, 11, 18, 0.82);
    backdrop-filter: blur(10px);
    border: 1px solid var(--border-bright);
    border-radius: 8px;
    color: var(--fg-muted);
    padding: 0.3rem 0.6rem;
    font-size: 0.74rem;
    font-weight: 600;
    cursor: pointer;
  }

  .rain-chip.active {
    border-color: var(--accent);
    background: var(--accent-dim);
    color: var(--accent);
  }

  .hud-bar {
    background: var(--bg-elevated);
    border: 1px solid var(--border-bright);
    border-radius: 12px;
    padding: 0.95rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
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

  .mode-tag {
    font-size: 0.68rem;
    letter-spacing: 0.1em;
    padding: 0.15rem 0.45rem;
    border-radius: 5px;
    background: var(--bg);
    border: 1px solid var(--border-bright);
    color: var(--fg-muted);
  }

  .arrow {
    color: var(--accent);
  }

  .tag-pill {
    font-family: inherit;
    font-size: 0.74rem;
    font-weight: 600;
    padding: 0.15rem 0.55rem;
    border-radius: 999px;
    background: var(--accent-dim);
    color: var(--accent);
  }

  .countdown-group {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
  }

  .pct-pill {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.76rem;
    font-weight: 700;
    color: var(--accent);
  }

  .countdown {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 1.85rem;
    font-weight: 700;
    color: var(--fg);
    letter-spacing: 0.04em;
  }

  .progress-track {
    width: 100%;
    height: 5px;
    border-radius: 999px;
    background: var(--bg);
    border: 1px solid var(--border);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: var(--accent);
    box-shadow: 0 0 10px var(--accent-glow);
    transition: width 0.3s linear;
  }

  .telemetry-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 0.5rem;
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.45rem 0.65rem;
  }

  .stat-label {
    font-size: 0.64rem;
    letter-spacing: 0.1em;
    color: var(--fg-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .stat-val {
    font-size: 0.88rem;
    font-weight: 700;
    color: var(--fg);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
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
