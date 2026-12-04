<script lang="ts">
  import { Eye, EyeOff, Maximize2, Pause, Play, Square } from '@lucide/svelte';
  import { hohmannTransferPoint, slerpGreatCircle } from '../../engine/pathMath';
  import { renderEarthCanvas } from '../../renderers/earthCanvas';
  import { renderSpaceCanvas } from '../../renderers/spaceCanvas';
  import { formatDurationMs, journey } from '../stores/journey.svelte';

  let canvasEl = $state<HTMLCanvasElement | null>(null);

  const isPaused = $derived(journey.journeyState === 'PAUSED');
  const pctText = $derived(`${Math.round(journey.progress * 100)}%`);
  const distanceCovered = $derived(
    Math.round(journey.selectedRoute.distanceKm * journey.progress),
  );

  // Compute live mode-specific telemetry
  const flightTelemetry = $derived.by(() => {
    const wps = journey.selectedRoute.waypoints;
    if (wps.length < 2) {
      return { heading: '000°', speed: '480 kts', altitude: 'FL360' };
    }
    const pt = slerpGreatCircle(wps[0], wps[wps.length - 1], journey.progress);
    const hdg = String(Math.round(pt.bearingDeg)).padStart(3, '0');
    const alt =
      journey.progress < 0.08 || journey.progress > 0.92
        ? '18,000 ft'
        : '36,000 ft';
    return { heading: `${hdg}°`, speed: '480 kts', altitude: alt };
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
    const vel = (7.66 * pt.velocityNorm).toFixed(2);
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
        atlasRoutes: journey.completedFlightRoutes,
      });
    }
  }

  $effect(() => {
    // Re-run whenever progress, route, theme, or viewLayer changes
    void journey.progress;
    void journey.selectedRoute;
    void journey.theme;
    void journey.viewLayer;
    draw();
  });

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
    <div class="canvas-wrap">
      <canvas bind:this={canvasEl} class="telemetry-canvas"></canvas>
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
    max-width: 980px;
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
    aspect-ratio: 16 / 9;
    min-height: 220px;
    background: var(--map-ocean);
    border: 1px solid var(--border);
    border-radius: 14px;
    overflow: hidden;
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
