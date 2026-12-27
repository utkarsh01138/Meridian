<script lang="ts">
  import { BookOpen, Download, Globe, Layers, Palette, Stamp, Trash2, Upload, Volume2, X } from '@lucide/svelte';
  import AvionicsSelect from './AvionicsSelect.svelte';
  import { renderEarthCanvas } from '../../renderers/earthCanvas';
  import { journey, TIME_SCALES, type ThemeId } from '../stores/journey.svelte';

  let atlasCanvas = $state<HTMLCanvasElement | null>(null);
  let confirmWipe = $state(false);
  let importStatus = $state('');
  let fileInputEl = $state<HTMLInputElement | null>(null);

  async function handleImportFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const res = await journey.importBackupFile(file);
      importStatus = `Imported ${res.sessions} sessions, ${res.stamps} stamps, ${res.voyages} voyages.`;
    } catch (err) {
      importStatus = err instanceof Error ? err.message : 'Invalid backup file.';
    }
  }
  const flightStamps = $derived(journey.stamps.filter((s) => s.mode === 'flight'));
  const trainStamps = $derived(journey.stamps.filter((s) => s.mode === 'train'));
  const shipStamps = $derived(journey.stamps.filter((s) => s.mode === 'ship'));
  const carStamps = $derived(journey.stamps.filter((s) => s.mode === 'car'));
  const spaceStamps = $derived(journey.stamps.filter((s) => s.mode === 'space'));

  const themes: { id: ThemeId; label: string; dot: string }[] = [
    { id: 'default', label: 'Default Dark', dot: '#38bdf8' },
    { id: 'radar-green', label: 'Radar Green', dot: '#22c55e' },
    { id: 'amber-crt', label: 'Amber CRT', dot: '#f59e0b' },
    { id: 'nautical-blueprint', label: 'Blueprint', dot: '#38e8ff' },
    { id: 'minimal-monochrome', label: 'Monochrome', dot: '#e5e5e5' },
  ];

  const totalHours = $derived(
    (
      journey.sessions.reduce((acc, s) => acc + s.actualDurationMs, 0) /
      3_600_000
    ).toFixed(1),
  );

  const totalKm = $derived(
    Math.round(
      journey.sessions.reduce((acc, s) => acc + s.distanceCoveredKm, 0),
    ),
  );

  $effect(() => {
    if (!journey.sidebarOpen || !atlasCanvas) return;
    void journey.completedFlightRoutes;
    void journey.theme;
    renderEarthCanvas(atlasCanvas, {
      route: null,
      progress: 0,
      showTerminator: false,
      mapStyle: 'vector',
      frameMode: 'world',
      atlasRoutes: journey.showAtlasOnMap ? journey.completedFlightRoutes : [],
    });
  });
</script>

{#if journey.sidebarOpen}
  <div
    class="backdrop"
    role="presentation"
    onclick={() => (journey.sidebarOpen = false)}
  ></div>

  <aside class="drawer" aria-label="Atlas, Passport & Settings">
    <header class="drawer-header">
      <div class="title-row">
        <Globe size={18} />
        <h2>Living Atlas &amp; Logbook</h2>
      </div>
      <button
        class="icon-btn"
        onclick={() => (journey.sidebarOpen = false)}
        aria-label="Close sidebar"
      >
        <X size={18} />
      </button>
    </header>

    <div class="stats-row">
      <div class="stat-box">
        <span class="val">{journey.sessions.length}</span>
        <span class="lbl">Sessions</span>
      </div>
      <div class="stat-box">
        <span class="val">{totalHours}h</span>
        <span class="lbl">Focused</span>
      </div>
      <div class="stat-box">
        <span class="val">{journey.currentLocationCode ?? '—'}</span>
        <span class="lbl">Location</span>
      </div>
    </div>

    <div class="mode-stats">
      <div class="mode-stat-line">
        <span>Flight</span>
        <span>
          {journey.statsByMode.flight.hours.toFixed(1)}h · {Math.round(journey.statsByMode.flight.km).toLocaleString()} km
        </span>
      </div>
      <div class="mode-stat-line">
        <span>Train</span>
        <span>
          {journey.statsByMode.train.hours.toFixed(1)}h · {Math.round(journey.statsByMode.train.km).toLocaleString()} km
        </span>
      </div>
      <div class="mode-stat-line">
        <span>Ship</span>
        <span>
          {journey.statsByMode.ship.hours.toFixed(1)}h · {Math.round(journey.statsByMode.ship.km).toLocaleString()} km
        </span>
      </div>
      <div class="mode-stat-line">
        <span>Car</span>
        <span>
          {journey.statsByMode.car.hours.toFixed(1)}h · {Math.round(journey.statsByMode.car.km).toLocaleString()} km
        </span>
      </div>
      <div class="mode-stat-line">
        <span>Space</span>
        <span>
          {journey.statsByMode.space.hours.toFixed(1)}h · {Math.round(journey.statsByMode.space.km).toLocaleString()} km
        </span>
      </div>
    </div>

    <div class="atlas-preview">
      <canvas bind:this={atlasCanvas} class="atlas-canvas"></canvas>
    </div>

    <div class="drawer-section">
      <div class="section-head-row">
        <h3><Stamp size={15} /> Collectibles ({journey.stamps.length})</h3>
        <button
          class="open-passport-btn"
          onclick={() => {
            journey.sidebarOpen = false;
            journey.passportTab = 'passport';
            journey.passportOpen = true;
          }}
        >
          <BookOpen size={13} />
          Open Passport
        </button>
      </div>
      {#if journey.stamps.length === 0}
        <p class="muted">Complete a journey to earn your first stamp or patch.</p>
      {:else}
        {#if flightStamps.length > 0}
          <div class="collectible-group">
            <span class="group-lbl">Flight · Passport Stamps</span>
            <div class="stamps-grid">
              {#each flightStamps as st (st.id)}
                <div class="stamp-chip">
                  <span class="stamp-code">{st.locationCode}</span>
                  <span class="stamp-count">×{st.visitCount}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
        {#if trainStamps.length > 0}
          <div class="collectible-group">
            <span class="group-lbl">Train · Railway Stickers</span>
            <div class="stamps-grid">
              {#each trainStamps as st (st.id)}
                <div class="stamp-chip">
                  <span class="stamp-code">{st.locationCode}</span>
                  <span class="stamp-count">×{st.visitCount}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
        {#if shipStamps.length > 0}
          <div class="collectible-group">
            <span class="group-lbl">Ship · Port Souvenirs</span>
            <div class="stamps-grid">
              {#each shipStamps as st (st.id)}
                <div class="stamp-chip">
                  <span class="stamp-code">{st.locationCode}</span>
                  <span class="stamp-count">×{st.visitCount}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
        {#if carStamps.length > 0}
          <div class="collectible-group">
            <span class="group-lbl">Car · Route Plates</span>
            <div class="stamps-grid">
              {#each carStamps as st (st.id)}
                <div class="stamp-chip">
                  <span class="stamp-code">{st.locationCode}</span>
                  <span class="stamp-count">×{st.visitCount}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
        {#if spaceStamps.length > 0}
          <div class="collectible-group">
            <span class="group-lbl">Space · Mission Patches</span>
            <div class="stamps-grid">
              {#each spaceStamps as st (st.id)}
                <div class="stamp-chip patch">
                  <span class="stamp-code">{st.locationCode}</span>
                  <span class="stamp-count">×{st.visitCount}</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      {/if}
    </div>

    <div class="drawer-section">
      <h3><Palette size={15} /> HUD Skin</h3>
      <AvionicsSelect
        ariaLabel="HUD Skin"
        value={journey.theme}
        options={themes.map((t) => ({ value: t.id, label: t.label }))}
        onchange={(val) => journey.setTheme(val as ThemeId)}
      />
    </div>

    <div class="drawer-section">
      <h3><Layers size={15} /> Map &amp; Flight Paths</h3>
      <div class="segmented">
        <button
          class="seg-btn"
          class:active={journey.mapStyle === 'satellite'}
          onclick={() => (journey.mapStyle = 'satellite')}
        >
          Satellite Map
        </button>
        <button
          class="seg-btn"
          class:active={journey.mapStyle === 'vector'}
          onclick={() => (journey.mapStyle = 'vector')}
        >
          Vector Map
        </button>
      </div>

      <button
        class="setting-row"
        role="switch"
        aria-checked={journey.showAtlasOnMap}
        onclick={() => (journey.showAtlasOnMap = !journey.showAtlasOnMap)}
      >
        <div class="setting-text">
          <span class="setting-title">Show Past Flight Paths</span>
          <span class="setting-desc">Overlay completed routes on the map</span>
        </div>
        <span class="toggle-pill" class:on={journey.showAtlasOnMap}>
          <span class="toggle-knob"></span>
        </span>
      </button>

      {#if journey.sessions.length > 0}
        <div class="wipe-row">
          {#if !confirmWipe}
            <button
              class="wipe-btn"
              onclick={() => (confirmWipe = true)}
            >
              <Trash2 size={13} />
              Clear Saved Flight Paths
            </button>
          {:else}
            <button
              class="wipe-btn confirm"
              onclick={() => {
                void journey.clearHistory();
                confirmWipe = false;
              }}
            >
              Confirm Clear?
            </button>
            <button
              class="theme-btn"
              onclick={() => (confirmWipe = false)}
            >
              Cancel
            </button>
          {/if}
        </div>
      {/if}
    </div>

    <div class="drawer-section">
      <h3>Travel Rules</h3>
      <div class="settings-stack">
        <button
          class="setting-row"
          role="switch"
          aria-checked={journey.continuousTravel}
          onclick={() => {
            journey.continuousTravel = !journey.continuousTravel;
            journey.syncOriginToCurrentLocation();
          }}
        >
          <div class="setting-text">
            <span class="setting-title">Continuous Journey</span>
            <span class="setting-desc">Start each trip from where you last landed</span>
          </div>
          <span class="toggle-pill" class:on={journey.continuousTravel}>
            <span class="toggle-knob"></span>
          </span>
        </button>
      </div>
    </div>

    <div class="drawer-section">
      <h3><Volume2 size={15} /> Audio</h3>
      <div class="audio-sliders">
        <label class="slider-row">
          <span>Ambient ({Math.round(journey.ambientVolume * 100)}%)</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={journey.ambientVolume}
            oninput={(e) =>
              journey.setAmbientVolume(
                Number((e.currentTarget as HTMLInputElement).value),
              )}
          />
        </label>
        <label class="slider-row">
          <span>Chimes ({Math.round(journey.chimeVolume * 100)}%)</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={journey.chimeVolume}
            oninput={(e) =>
              journey.setChimeVolume(
                Number((e.currentTarget as HTMLInputElement).value),
              )}
          />
        </label>
      </div>
    </div>

    <div class="drawer-section">
      <h3>Dev Time Scale</h3>
      <div class="scale-row">
        {#each TIME_SCALES as scale (scale)}
          <button
            class="scale-btn"
            class:active={journey.timeScale === scale}
            onclick={() => journey.setTimeScale(scale)}
          >
            {scale}×
          </button>
        {/each}
      </div>
    </div>

    <div class="drawer-section export-col">
      <div class="export-row">
        <button class="export-btn" onclick={() => journey.exportCsv()}>
          <Download size={14} />
          Export CSV
        </button>
        <button class="export-btn" onclick={() => journey.exportJson()}>
          <Download size={14} />
          Backup JSON
        </button>
        <button class="export-btn" onclick={() => fileInputEl?.click()}>
          <Upload size={14} />
          Import
        </button>
      </div>
      <input
        bind:this={fileInputEl}
        type="file"
        accept=".json,application/json"
        class="hidden-file"
        onchange={handleImportFile}
      />
      {#if importStatus}
        <p class="import-status">{importStatus}</p>
      {/if}
    </div>
  </aside>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
    z-index: 40;
  }

  .drawer {
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    width: min(370px, 92vw);
    background: var(--bg-elevated);
    border-right: 1px solid var(--border-bright);
    z-index: 50;
    padding: 1.25rem;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1.15rem;
    box-shadow: 16px 0 48px rgba(0, 0, 0, 0.55);
  }

  .drawer-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--fg);
  }

  h2 {
    margin: 0;
    font-size: 1.05rem;
  }

  h3 {
    margin: 0 0 0.5rem;
    font-size: 0.82rem;
    color: var(--fg-muted);
    display: flex;
    align-items: center;
    gap: 0.4rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .icon-btn {
    background: transparent;
    border: none;
    color: var(--fg-muted);
    cursor: pointer;
    padding: 0.25rem;
  }

  .stats-row {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
  }

  .mode-stats {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.5rem 0.7rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.76rem;
    color: var(--fg-muted);
  }

  .mode-stat-line {
    display: flex;
    justify-content: space-between;
  }

  .stat-box {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.55rem;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .val {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 700;
    font-size: 1rem;
    color: var(--fg);
  }

  .lbl {
    font-size: 0.72rem;
    color: var(--fg-muted);
  }

  .atlas-preview {
    width: 100%;
    aspect-ratio: 2 / 1;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--border);
    background: var(--map-ocean);
  }

  .atlas-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .muted {
    margin: 0;
    font-size: 0.82rem;
    color: var(--fg-muted);
  }

  .stamps-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .collectible-group {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin-bottom: 0.6rem;
  }

  .group-lbl {
    font-size: 0.72rem;
    color: var(--fg-muted);
  }

  .stamp-chip.patch {
    border-style: dashed;
    border-color: var(--mode-space);
    color: var(--mode-space);
  }

  .stamp-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.25rem 0.55rem;
    border: 1px solid var(--accent);
    border-radius: 6px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.78rem;
    color: var(--accent);
  }

  .stamp-count {
    color: var(--fg-muted);
  }

  .scale-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .theme-btn,
  .scale-btn {
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--fg-muted);
    padding: 0.35rem 0.65rem;
    border-radius: 7px;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .scale-btn.active {
    background: var(--accent-dim);
    border-color: var(--accent);
    color: var(--accent);
  }

  .segmented {
    display: grid;
    grid-template-columns: 1fr 1fr;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 3px;
    gap: 3px;
    margin-bottom: 0.55rem;
  }

  .seg-btn {
    background: transparent;
    border: none;
    color: var(--fg-muted);
    padding: 0.38rem 0.5rem;
    border-radius: 6px;
    font-size: 0.78rem;
    font-weight: 500;
    cursor: pointer;
  }

  .seg-btn.active {
    background: var(--accent-dim);
    color: var(--accent);
    font-weight: 600;
  }

  .settings-stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .setting-row {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 0.55rem 0.7rem;
    cursor: pointer;
    text-align: left;
  }

  .setting-text {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }

  .setting-title {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--fg);
  }

  .setting-desc {
    font-size: 0.71rem;
    color: var(--fg-muted);
  }

  .toggle-pill {
    width: 34px;
    height: 18px;
    border-radius: 999px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    position: relative;
    flex-shrink: 0;
    transition: background 0.15s ease, border-color 0.15s ease;
  }

  .toggle-pill.on {
    background: var(--accent-dim);
    border-color: var(--accent);
  }

  .toggle-knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--fg-muted);
    transition: transform 0.15s ease, background 0.15s ease;
  }

  .toggle-pill.on .toggle-knob {
    transform: translateX(16px);
    background: var(--accent);
  }

  .export-row {
    display: flex;
    gap: 0.5rem;
    margin-top: auto;
  }

  .export-btn {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    padding: 0.55rem 0.75rem;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg-panel);
    color: var(--fg);
    font-size: 0.82rem;
    cursor: pointer;
  }

  .wipe-row {
    display: flex;
    gap: 0.4rem;
    margin-top: 0.5rem;
  }

  .wipe-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    background: var(--bg);
    border: 1px solid var(--border);
    color: #fca5a5;
    padding: 0.35rem 0.65rem;
    border-radius: 7px;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .wipe-btn.confirm {
    background: rgba(239, 68, 68, 0.18);
    border-color: #ef4444;
    font-weight: 600;
  }

  .audio-sliders {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .slider-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.8rem;
    color: var(--fg-muted);
  }

  .slider-row input[type='range'] {
    width: 130px;
    accent-color: var(--accent);
  }

  .section-head-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.45rem;
  }

  .section-head-row h3 {
    margin: 0;
  }

  .open-passport-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: var(--accent-dim);
    border: 1px solid var(--accent);
    color: var(--accent);
    border-radius: 6px;
    padding: 0.22rem 0.5rem;
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
  }

  .export-col {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    margin-top: auto;
  }

  .hidden-file {
    display: none;
  }

  .import-status {
    margin: 0;
    font-size: 0.75rem;
    color: var(--accent);
  }
</style>
