<script lang="ts">
  import { Compass, Crosshair, Menu, ZoomIn, ZoomOut } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import ActiveHUD from './lib/components/ActiveHUD.svelte';
  import ArrivedModal from './lib/components/ArrivedModal.svelte';
  import BoardingRitual from './lib/components/BoardingRitual.svelte';
  import CheckIn from './lib/components/CheckIn.svelte';
  import PassportModal from './lib/components/PassportModal.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import { journey } from './lib/stores/journey.svelte';
  import { getAirportByIata, getReachableAirports } from './modes/routes';
  import { renderEarthCanvas, type ReachPreview } from './renderers/earthCanvas';
  import { MapInteractionController } from './renderers/mapInteraction';
  import { renderSpaceCanvas } from './renderers/spaceCanvas';

  let bgCanvas = $state<HTMLCanvasElement | null>(null);
  let bgDragging = $state(false);
  const bgCtrl = new MapInteractionController();

  onMount(() => {
    void journey.init();
  });

  const showBackdropCanvas = $derived(
    journey.journeyState === 'IDLE' ||
      journey.journeyState === 'BOARDING' ||
      journey.journeyState === 'ARRIVED' ||
      journey.journeyState === 'LAYOVER',
  );

  function drawIdleBg() {
    if (!bgCanvas || !showBackdropCanvas) return;
    const isArrived =
      journey.journeyState === 'ARRIVED' || journey.journeyState === 'LAYOVER';
    const isBoarding = journey.journeyState === 'BOARDING';
    if (journey.selectedMode === 'space') {
      renderSpaceCanvas(bgCanvas, {
        mission: journey.activeSpaceMission,
        progress: isArrived ? 1 : 0,
      });
    } else {
      let reachPreview: ReachPreview | null = null;
      if (
        journey.journeyState === 'IDLE' &&
        journey.selectedMode === 'flight' &&
        journey.timeFilterEnabled
      ) {
        const originCode =
          journey.continuousTravel && journey.currentLocationCode
            ? journey.currentLocationCode
            : journey.selectedRoute.origin;
        const originApt = getAirportByIata(originCode);
        if (originApt) {
          const reachable = getReachableAirports(
            originCode,
            journey.rangeMinMin,
            journey.rangeMaxMin,
          );
          const minKm = Math.max(
            0,
            Math.round(((journey.rangeMinMin - 15) / 60) * 880),
          );
          const maxKm =
            journey.rangeMaxMin >= 1200
              ? 20050
              : Math.max(
                  400,
                  Math.round(((journey.rangeMaxMin - 15) / 60) * 880),
                );
          reachPreview = {
            origin: { lat: originApt.lat, lon: originApt.lon },
            minKm,
            maxKm,
            targets: reachable.map((r) => r.airport),
          };
        }
      }

      renderEarthCanvas(bgCanvas, {
        route: journey.selectedRoute,
        progress: isArrived ? 1 : 0,
        frameMode: isArrived || isBoarding ? 'framed' : 'world',
        mapStyle: journey.mapStyle,
        zoomMultiplier: journey.exploreAtlasOnly ? journey.zoomMultiplier : 1,
        panOffset: journey.exploreAtlasOnly
          ? { dx: journey.panX, dy: journey.panY }
          : undefined,
        atlasRoutes: journey.showAtlasOnMap ? journey.completedFlightRoutes : [],
        reachPreview,
        onTileLoad: () => drawIdleBg(),
      });
    }
  }

  $effect(() => {
    void journey.journeyState;
    void journey.selectedMode;
    void journey.selectedRoute;
    void journey.theme;
    void journey.mapStyle;
    void journey.showAtlasOnMap;
    void journey.rangeMinMin;
    void journey.rangeMaxMin;
    void journey.timeFilterEnabled;
    void journey.exploreAtlasOnly;
    void journey.zoomMultiplier;
    void journey.panX;
    void journey.panY;
    drawIdleBg();
  });

  function handleBgWheel(e: WheelEvent) {
    if (!journey.exploreAtlasOnly || journey.selectedMode === 'space') return;
    bgCtrl.onWheel(e, journey);
  }

  function handleBgPointerDown(e: PointerEvent) {
    if (!journey.exploreAtlasOnly || journey.selectedMode === 'space') return;
    bgCtrl.onPointerDown(e);
    bgDragging = bgCtrl.isDragging;
  }

  function handleBgPointerMove(e: PointerEvent) {
    bgCtrl.onPointerMove(e, bgCanvas, journey);
  }

  function handleBgPointerUp(e: PointerEvent) {
    bgCtrl.onPointerUp(e);
    bgDragging = bgCtrl.isDragging;
  }

  $effect(() => {
    if (!bgCanvas) return;
    const obs = new ResizeObserver(() => drawIdleBg());
    obs.observe(bgCanvas);
    return () => obs.disconnect();
  });

  function handleKeydown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (e.code === 'Space') {
      if (
        journey.journeyState === 'IN_TRANSIT' ||
        journey.journeyState === 'PAUSED'
      ) {
        e.preventDefault();
        void journey.togglePause();
      }
    } else if (e.key === 'm' || e.key === 'M') {
      journey.toggleMute();
    } else if (e.key === 'v' || e.key === 'V') {
      journey.toggleViewLayer();
    } else if (e.key === 'a' || e.key === 'A') {
      journey.sidebarOpen = !journey.sidebarOpen;
    } else if (e.key === 'p' || e.key === 'P') {
      journey.passportOpen = !journey.passportOpen;
    } else if (e.key === 'f' || e.key === 'F') {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.();
      } else {
        void document.exitFullscreen?.();
      }
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="app-shell">
  <header class="topbar">
    <div class="topbar-left">
      <button
        class="menu-btn"
        onclick={() => (journey.sidebarOpen = true)}
        aria-label="Open Atlas and Settings"
        title="A: Open Living Atlas & Settings"
      >
        <Menu size={16} />
        <span class="menu-lbl">LOGBOOK</span>
      </button>
    </div>

    <div class="brand">
      <Compass size={16} />
      <span>MERIDIAN</span>
      <span
        class="status-dot"
        class:live={journey.journeyState === 'IN_TRANSIT'}
        class:paused={journey.journeyState === 'PAUSED'}
        title={journey.journeyState}
      ></span>
    </div>

    <div class="topbar-right">
      {#if journey.timeScale > 1}
        <span class="dev-pill">{journey.timeScale}× DEV</span>
      {:else}
        <span class="hotkey-hint">
          <kbd>Space</kbd> <kbd>M</kbd> <kbd>V</kbd> <kbd>F</kbd> <kbd>A</kbd> <kbd>P</kbd>
        </span>
      {/if}
    </div>
  </header>

  <main class="stage">
    {#if showBackdropCanvas}
      <canvas
        bind:this={bgCanvas}
        class="idle-bg-canvas"
        class:full-view={journey.exploreAtlasOnly && journey.journeyState === 'IDLE'}
        class:dragging={bgDragging}
        onwheel={handleBgWheel}
        onpointerdown={handleBgPointerDown}
        onpointermove={handleBgPointerMove}
        onpointerup={handleBgPointerUp}
        onpointercancel={handleBgPointerUp}
      ></canvas>
    {/if}

    {#if journey.journeyState === 'IDLE'}
      {#if journey.exploreAtlasOnly}
        <div class="explore-controls">
          <button
            class="explore-icon-btn"
            onclick={() => journey.zoomIn()}
            title="Zoom In"
            aria-label="Zoom In"
          >
            <ZoomIn size={16} />
          </button>
          <button
            class="explore-icon-btn"
            onclick={() => journey.zoomOut()}
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <ZoomOut size={16} />
          </button>
          {#if journey.panX !== 0 || journey.panY !== 0 || journey.zoomMultiplier !== 1}
            <button
              class="explore-icon-btn"
              onclick={() => journey.resetCamera()}
              title="Recenter"
              aria-label="Recenter"
            >
              <Crosshair size={16} />
            </button>
          {/if}
          <button
            class="floating-dispatch-btn"
            onclick={() => {
              journey.resetCamera();
              journey.exploreAtlasOnly = false;
            }}
          >
            Show Dispatch
          </button>
        </div>
      {:else}
        <CheckIn />
      {/if}
    {:else if journey.journeyState === 'BOARDING'}
      <BoardingRitual />
    {:else if journey.journeyState === 'IN_TRANSIT' || journey.journeyState === 'PAUSED'}
      <ActiveHUD />
    {:else if journey.journeyState === 'ARRIVED' || journey.journeyState === 'LAYOVER'}
      <ArrivedModal />
    {/if}
  </main>

  <Sidebar />
  <PassportModal />
</div>

<style>
  .app-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .topbar {
    height: 46px;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: 0 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--bg-elevated);
    z-index: 20;
  }

  .topbar-left {
    display: flex;
    align-items: center;
  }

  .topbar-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }

  .menu-btn {
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--fg);
    border-radius: 7px;
    padding: 0.32rem 0.65rem;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    cursor: pointer;
    transition: border-color 0.15s ease, color 0.15s ease;
  }

  .menu-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 700;
    letter-spacing: 0.18em;
    font-size: 0.86rem;
    color: var(--fg);
  }

  .status-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--fg-muted);
    opacity: 0.45;
  }

  .status-dot.live {
    background: var(--accent);
    opacity: 1;
    box-shadow: 0 0 8px var(--accent);
  }

  .status-dot.paused {
    background: #fbbf24;
    opacity: 1;
  }

  .hotkey-hint {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .hotkey-hint kbd {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.68rem;
    color: var(--fg-muted);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 0.1rem 0.35rem;
  }

  @media (max-width: 520px) {
    .menu-lbl {
      display: none;
    }
  }

  .dev-pill {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.2rem 0.5rem;
    border-radius: 6px;
    background: var(--accent-dim);
    color: var(--accent);
  }

  .stage {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5rem 1rem;
    overflow: hidden;
  }

  .idle-bg-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0.36;
    pointer-events: none;
    transition: opacity 0.25s ease;
  }

  .idle-bg-canvas.full-view {
    opacity: 1;
    pointer-events: auto;
    cursor: grab;
    touch-action: none;
  }

  .idle-bg-canvas.full-view.dragging {
    cursor: grabbing;
  }

  .explore-controls {
    position: fixed;
    bottom: 1.5rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.35rem;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: color-mix(in srgb, var(--bg-elevated) 90%, transparent);
    backdrop-filter: blur(10px);
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
  }

  .explore-icon-btn {
    background: transparent;
    border: none;
    color: var(--fg-muted);
    padding: 0.45rem;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    cursor: pointer;
  }

  .explore-icon-btn:hover {
    color: var(--fg);
    background: var(--bg-panel);
  }

  .floating-dispatch-btn {
    padding: 0.45rem 1.05rem;
    border-radius: 999px;
    border: 1px solid var(--accent);
    background: var(--accent-dim);
    color: var(--accent);
    font-weight: 600;
    font-size: 0.86rem;
    cursor: pointer;
  }

  @media (max-width: 420px) {
    .hotkey-hint {
      display: none;
    }
    .stage {
      padding: 0.75rem;
    }
  }
</style>
