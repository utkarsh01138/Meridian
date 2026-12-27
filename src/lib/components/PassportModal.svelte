<script lang="ts">
  import {
    Award,
    BookOpen,
    ChevronLeft,
    ChevronRight,
    Compass,
    Play,
    Plus,
    Stamp,
    X,
  } from '@lucide/svelte';
  import type { TransportMode } from '../../engine/types';
  import { ALL_MODES, getRankForHours } from '../../modes';
  import { getPolylineRoutes, getSpaceMissions } from '../../modes/routes';
  import { journey } from '../stores/journey.svelte';
  import AvionicsSelect from './AvionicsSelect.svelte';

  let activeModeTab = $state<TransportMode>('flight');
  let pageIndex = $state(0);
  const STAMPS_PER_PAGE = 4;

  // New Voyage form state
  let voyageTitle = $state('');
  let voyageCallsign = $state('MRD-01');
  let voyageMode = $state<TransportMode>('train');
  let voyageRouteId = $state('trn-mow-vvo');
  let voyageDistanceKm = $state(9289);

  const modeTabs: { id: TransportMode; label: string }[] = [
    { id: 'flight', label: 'Flight Passport' },
    { id: 'train', label: 'Train Stickers' },
    { id: 'ship', label: 'Ship Souvenirs' },
    { id: 'car', label: 'Car Plates' },
    { id: 'space', label: 'Space Patches' },
  ];

  const modeStamps = $derived(
    journey.stamps.filter((s) => s.mode === activeModeTab),
  );
  const totalPages = $derived(
    Math.max(1, Math.ceil(modeStamps.length / STAMPS_PER_PAGE)),
  );
  const pagedStamps = $derived(
    modeStamps.slice(
      pageIndex * STAMPS_PER_PAGE,
      (pageIndex + 1) * STAMPS_PER_PAGE,
    ),
  );

  const totalAllDistanceKm = $derived(
    Math.round(
      journey.sessions.reduce((acc, s) => acc + s.distanceCoveredKm, 0),
    ),
  );

  const milestones = [
    { name: 'English Channel Crossing', km: 34 },
    { name: 'Kármán Line (Edge of Space)', km: 100 },
    { name: 'Circumnavigate Earth', km: 40075 },
    { name: 'Reach the Moon', km: 384400 },
  ];

  const voyageRouteOptions = $derived.by(() => {
    if (voyageMode === 'space') {
      return getSpaceMissions().map((m) => ({
        value: m.id,
        label: `${m.name} (${m.distanceKm.toLocaleString()} km)`,
        km: m.distanceKm,
      }));
    }
    if (voyageMode === 'train' || voyageMode === 'ship' || voyageMode === 'car') {
      return getPolylineRoutes(voyageMode).map((r) => ({
        value: r.id,
        label: `${r.name} (${r.distanceKm.toLocaleString()} km)`,
        km: r.distanceKm,
      }));
    }
    return [
      { value: 'flt-custom-marathon', label: 'Global Flight Marathon (Custom km)', km: 10000 },
    ];
  });

  function stampRotation(id: string): number {
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = (hash * 31 + id.charCodeAt(i)) | 0;
    }
    return ((Math.abs(hash) % 11) - 5); // -5 to +5 deg
  }

  async function handleCreateVoyage() {
    await journey.createVoyage({
      title: voyageTitle || 'Long-Haul Expedition',
      callsign: voyageCallsign,
      mode: voyageMode,
      routeId: voyageRouteId,
      totalDistanceKm: voyageDistanceKm,
    });
    voyageTitle = '';
  }

  $effect(() => {
    if (pageIndex >= totalPages) pageIndex = Math.max(0, totalPages - 1);
  });
</script>

{#if journey.passportOpen}
  <div
    class="modal-backdrop"
    role="presentation"
    onclick={() => (journey.passportOpen = false)}
  ></div>

  <div
    class="passport-modal"
    role="dialog"
    aria-modal="true"
    aria-label="Passport, Voyages & Ranks"
  >
    <header class="modal-header">
      <div class="tab-strip" role="tablist">
        <button
          class="tab-btn"
          class:active={journey.passportTab === 'passport'}
          onclick={() => (journey.passportTab = 'passport')}
        >
          <BookOpen size={15} />
          Passport &amp; Collectibles
        </button>
        <button
          class="tab-btn"
          class:active={journey.passportTab === 'voyages'}
          onclick={() => (journey.passportTab = 'voyages')}
        >
          <Compass size={15} />
          Voyages ({journey.voyages.length})
        </button>
        <button
          class="tab-btn"
          class:active={journey.passportTab === 'ranks'}
          onclick={() => (journey.passportTab = 'ranks')}
        >
          <Award size={15} />
          Ranks &amp; Milestones
        </button>
      </div>

      <button
        class="close-btn"
        onclick={() => (journey.passportOpen = false)}
        aria-label="Close modal"
      >
        <X size={18} />
      </button>
    </header>

    <div class="modal-body">
      {#if journey.passportTab === 'passport'}
        <div class="mode-filter-row">
          {#each modeTabs as mt (mt.id)}
            <button
              class="mode-chip"
              class:active={activeModeTab === mt.id}
              onclick={() => {
                activeModeTab = mt.id;
                pageIndex = 0;
              }}
            >
              {mt.label}
            </button>
          {/each}
        </div>

        <div class="booklet">
          <div class="booklet-header">
            <span class="booklet-title">
              MERIDIAN · {modeTabs.find((m) => m.id === activeModeTab)?.label.toUpperCase()}
            </span>
            <span class="booklet-page tabular">
              PAGE {pageIndex + 1} / {totalPages}
            </span>
          </div>

          {#if modeStamps.length === 0}
            <div class="empty-booklet">
              <Stamp size={28} />
              <p>No {activeModeTab} collectibles yet. Complete a journey to ink your first page!</p>
            </div>
          {:else}
            <div class="stamps-page-grid">
              {#each pagedStamps as st (st.id)}
                <div
                  class="ink-stamp"
                  class:patch={activeModeTab === 'space'}
                  class:plate={activeModeTab === 'car'}
                  class:sticker={activeModeTab === 'train'}
                  class:souvenir={activeModeTab === 'ship'}
                  style:transform={`rotate(${stampRotation(st.id)}deg)`}
                >
                  <div class="ink-inner">
                    <span class="ink-top">{activeModeTab.toUpperCase()} · ×{st.visitCount}</span>
                    <span class="ink-code">{st.locationCode}</span>
                    <span class="ink-name">{st.locationName}</span>
                    <span class="ink-date">
                      {new Date(st.firstVisitedAt).toISOString().slice(0, 10)}
                    </span>
                  </div>
                </div>
              {/each}
            </div>
          {/if}

          <div class="booklet-footer">
            <button
              class="page-btn"
              disabled={pageIndex === 0}
              onclick={() => (pageIndex = Math.max(0, pageIndex - 1))}
            >
              <ChevronLeft size={15} />
              Prev Page
            </button>
            <button
              class="page-btn"
              disabled={pageIndex >= totalPages - 1}
              onclick={() => (pageIndex = Math.min(totalPages - 1, pageIndex + 1))}
            >
              Next Page
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      {:else if journey.passportTab === 'voyages'}
        <div class="voyage-creator">
          <h3>New Multi-Session Voyage</h3>
          <div class="creator-grid">
            <input
              type="text"
              class="av-input"
              bind:value={voyageTitle}
              placeholder="Voyage title (e.g. Thesis Trans-Siberian)"
            />
            <input
              type="text"
              class="av-input callsign"
              bind:value={voyageCallsign}
              placeholder="Callsign"
              maxlength="12"
            />
          </div>
          <div class="creator-grid">
            <AvionicsSelect
              compact
              ariaLabel="Voyage Mode"
              value={voyageMode}
              options={[
                { value: 'train', label: 'Train' },
                { value: 'ship', label: 'Ship' },
                { value: 'car', label: 'Car' },
                { value: 'flight', label: 'Flight' },
                { value: 'space', label: 'Space' },
              ]}
              onchange={(val) => {
                voyageMode = val as TransportMode;
                const first = voyageRouteOptions[0];
                if (first) {
                  voyageRouteId = first.value;
                  voyageDistanceKm = first.km;
                }
              }}
            />
            <AvionicsSelect
              compact
              ariaLabel="Voyage Route"
              value={voyageRouteId}
              options={voyageRouteOptions.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
              onchange={(val) => {
                voyageRouteId = val;
                const found = voyageRouteOptions.find((o) => o.value === val);
                if (found) voyageDistanceKm = found.km;
              }}
            />
          </div>
          <button class="create-btn" onclick={handleCreateVoyage}>
            <Plus size={15} />
            Create Voyage ({voyageDistanceKm.toLocaleString()} km)
          </button>
        </div>

        <div class="voyages-list">
          {#if journey.voyages.length === 0}
            <p class="muted">No active voyages yet. Create one above for multi-session projects.</p>
          {:else}
            {#each journey.voyages as v (v.id)}
              {@const pct = Math.min(100, Math.round((v.completedDistanceKm / Math.max(1, v.totalDistanceKm)) * 100))}
              <div class="voyage-card" class:completed={v.status === 'completed'}>
                <div class="voyage-top">
                  <div>
                    <span class="callsign-pill">{v.callsign} · {v.mode.toUpperCase()}</span>
                    <h4>{v.title}</h4>
                  </div>
                  {#if v.status === 'active'}
                    <button class="launch-leg-btn" onclick={() => journey.launchVoyageLeg(v)}>
                      <Play size={13} />
                      Launch Leg
                    </button>
                  {:else}
                    <span class="done-badge">COMPLETED</span>
                  {/if}
                </div>
                <div class="v-track">
                  <div class="v-fill" style:width={`${pct}%`}></div>
                </div>
                <div class="v-meta tabular">
                  <span>{v.completedDistanceKm.toLocaleString()} / {v.totalDistanceKm.toLocaleString()} km ({pct}%)</span>
                  <span>{v.sessionIds.length} legs</span>
                </div>
              </div>
            {/each}
          {/if}
        </div>
      {:else}
        <div class="ranks-grid">
          {#each Object.values(ALL_MODES) as cfg (cfg.mode)}
            {@const stats = journey.statsByMode[cfg.mode]}
            {@const rank = getRankForHours(cfg, stats.hours)}
            <div class="rank-card">
              <div class="rank-top">
                <span class="rank-mode">{cfg.label}</span>
                <span class="rank-hours tabular">{stats.hours.toFixed(1)}h</span>
              </div>
              <div class="rank-title">{rank}</div>
              <div class="rank-km tabular">{Math.round(stats.km).toLocaleString()} km</div>
            </div>
          {/each}
        </div>

        <div class="milestones-box">
          <h3>Cumulative Distance Milestones ({totalAllDistanceKm.toLocaleString()} km)</h3>
          {#each milestones as m (m.name)}
            {@const pct = Math.min(100, Math.round((totalAllDistanceKm / m.km) * 100))}
            <div class="milestone-row">
              <div class="m-top">
                <span>{m.name}</span>
                <span class="tabular">{pct}% ({m.km.toLocaleString()} km)</span>
              </div>
              <div class="v-track">
                <div class="v-fill" style:width={`${pct}%`}></div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.65);
    backdrop-filter: blur(4px);
    z-index: 60;
  }

  .passport-modal {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(760px, 94vw);
    max-height: 86vh;
    background: var(--bg-elevated);
    border: 1px solid var(--border-bright);
    border-radius: 14px;
    z-index: 70;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.7);
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--bg);
    gap: 0.75rem;
  }

  .tab-strip {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .tab-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.42rem 0.75rem;
    border-radius: 7px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--fg-muted);
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
  }

  .tab-btn.active {
    background: var(--accent-dim);
    border-color: var(--accent);
    color: var(--accent);
  }

  .close-btn {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--fg-muted);
    border-radius: 7px;
    padding: 0.32rem;
    display: inline-flex;
    cursor: pointer;
  }

  .modal-body {
    padding: 1.15rem;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .mode-filter-row {
    display: flex;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .mode-chip {
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--fg-muted);
    padding: 0.32rem 0.65rem;
    border-radius: 7px;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .mode-chip.active {
    background: var(--accent-dim);
    border-color: var(--accent);
    color: var(--accent);
    font-weight: 600;
  }

  .booklet {
    background: var(--bg);
    border: 1px solid var(--border-bright);
    border-radius: 12px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .booklet-header,
  .booklet-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .booklet-title,
  .booklet-page {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.72rem;
    letter-spacing: 0.1em;
    color: var(--fg-muted);
  }

  .empty-booklet {
    padding: 2.5rem 1rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.6rem;
    color: var(--fg-muted);
    text-align: center;
  }

  .stamps-page-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
    gap: 1rem;
    padding: 0.5rem 0;
  }

  .ink-stamp {
    padding: 3px;
    border: 2px solid var(--mode-flight);
    border-radius: 10px;
    background: rgba(56, 189, 248, 0.06);
  }

  .ink-stamp.patch {
    border-radius: 50%;
    border-color: var(--mode-space);
    background: rgba(167, 139, 250, 0.07);
    aspect-ratio: 1;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ink-stamp.sticker {
    border-style: dashed;
    border-color: var(--mode-train);
    background: rgba(251, 191, 36, 0.06);
  }

  .ink-stamp.souvenir {
    border-color: var(--mode-ship);
    background: rgba(45, 212, 191, 0.06);
  }

  .ink-stamp.plate {
    border-radius: 5px;
    border-color: var(--mode-car);
    background: rgba(52, 211, 153, 0.06);
  }

  .ink-inner {
    border: 1px dashed color-mix(in srgb, currentColor 45%, transparent);
    border-radius: 7px;
    padding: 0.65rem 0.55rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.15rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--fg);
  }

  .ink-top,
  .ink-date {
    font-size: 0.65rem;
    color: var(--fg-muted);
  }

  .ink-code {
    font-size: 1.35rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    color: var(--accent);
  }

  .ink-name {
    font-size: 0.74rem;
    color: var(--fg);
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .page-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    color: var(--fg);
    padding: 0.35rem 0.7rem;
    border-radius: 7px;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .page-btn:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .voyage-creator {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  h3 {
    margin: 0;
    font-size: 0.84rem;
    color: var(--fg-muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .creator-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  .av-input {
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    color: var(--fg);
    border-radius: 8px;
    padding: 0.48rem 0.65rem;
    font-size: 0.84rem;
  }

  .create-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    background: var(--accent);
    color: #050a12;
    border: none;
    border-radius: 8px;
    padding: 0.55rem 0.9rem;
    font-size: 0.84rem;
    font-weight: 600;
    cursor: pointer;
  }

  .voyages-list {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .voyage-card {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .voyage-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .callsign-pill {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.68rem;
    color: var(--accent);
    letter-spacing: 0.08em;
  }

  h4 {
    margin: 0.15rem 0 0;
    font-size: 0.95rem;
    color: var(--fg);
  }

  .launch-leg-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    background: var(--accent-dim);
    border: 1px solid var(--accent);
    color: var(--accent);
    padding: 0.32rem 0.65rem;
    border-radius: 7px;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
  }

  .done-badge {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.7rem;
    color: #34d399;
    font-weight: 700;
  }

  .v-track {
    width: 100%;
    height: 6px;
    background: var(--bg-panel);
    border-radius: 999px;
    overflow: hidden;
  }

  .v-fill {
    height: 100%;
    background: var(--accent);
  }

  .v-meta {
    display: flex;
    justify-content: space-between;
    font-size: 0.76rem;
    color: var(--fg-muted);
  }

  .ranks-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 0.55rem;
  }

  .rank-card {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 0.65rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .rank-top {
    display: flex;
    justify-content: space-between;
    font-size: 0.74rem;
    color: var(--fg-muted);
  }

  .rank-title {
    font-size: 0.92rem;
    font-weight: 700;
    color: var(--accent);
  }

  .rank-km {
    font-size: 0.74rem;
    color: var(--fg-muted);
  }

  .milestones-box {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .milestone-row {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  .m-top {
    display: flex;
    justify-content: space-between;
    font-size: 0.8rem;
    color: var(--fg);
  }

  .muted {
    margin: 0;
    font-size: 0.84rem;
    color: var(--fg-muted);
  }
</style>
