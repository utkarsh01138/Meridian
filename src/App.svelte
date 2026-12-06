<script lang="ts">
  import { Compass, Crosshair, Menu, ZoomIn, ZoomOut } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import ActiveHUD from './lib/components/ActiveHUD.svelte';
  import ArrivedModal from './lib/components/ArrivedModal.svelte';
  import BoardingRitual from './lib/components/BoardingRitual.svelte';
  import CheckIn from './lib/components/CheckIn.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import { journey } from './lib/stores/journey.svelte';
  import { getAirportByIata, getReachableAirports } from './modes/routes';
  import { renderEarthCanvas, type ReachPreview } from './renderers/earthCanvas';
  import { renderSpaceCanvas } from './renderers/spaceCanvas';

  let bgCanvas = $state<HTMLCanvasElement | null>(null);
  let bgDragging = $state(false);
  let bgLastPointer = { x: 0, y: 0 };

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
          const maxKm = Math.max(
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
    if (!journey.exploreAtlasOnly || journey.selectedMode !== 'flight') return;
    e.preventDefault();
    if (e.deltaY < 0) journey.zoomIn();
    else journey.zoomOut();
  }

  function handleBgPointerDown(e: PointerEvent) {
    if (!journey.exploreAtlasOnly || journey.selectedMode !== 'flight') return;
    bgDragging = true;
    bgLastPointer = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handleBgPointerMove(e: PointerEvent) {
    if (!bgDragging || !bgCanvas) return;
    const rect = bgCanvas.getBoundingClientRect();
    const dxPx = e.clientX - bgLastPointer.x;
    const dyPx = e.clientY - bgLastPointer.y;
    bgLastPointer = { x: e.clientX, y: e.clientY };
    const sens = 1 / (Math.max(1, rect.width) * journey.zoomMultiplier * 1.4);
    journey.panX -= dxPx * sens;
    journey.panY -= dyPx * sens;
  }

  function handleBgPointerUp(e: PointerEvent) {
    if (!bgDragging) return;
    bgDragging = false;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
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
    <button
      class="menu-btn"
      onclick={() => (journey.sidebarOpen = true)}
      aria-label="Open Atlas and Settings"
      title="A: Open Living Atlas & Settings"
    >
      <Menu size={18} />
    </button>

    <div class="brand">
      <Compass size={18} />
      <span>MERIDIAN</span>
    </div>

    {#if journey.timeScale > 1}
      <span class="dev-pill">{journey.timeScale}× DEV</span>
    {:else}
      <span class="hotkey-hint">Space · M · V · F · A</span>
    {/if}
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
</div>

<style>
  .app-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.75rem 1.25rem;
    border-bottom: 1px solid var(--border);
    background: var(--bg-elevated);
  }

  .menu-btn {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--fg);
    border-radius: 8px;
    padding: 0.4rem 0.5rem;
    display: inline-flex;
    align-items: center;
    cursor: pointer;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 700;
    letter-spacing: 0.14em;
    font-size: 0.9rem;
    color: var(--fg);
  }

  .hotkey-hint {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.75rem;
    color: var(--fg-muted);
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
