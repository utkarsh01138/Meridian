<script lang="ts">
  import { Car, PlaneTakeoff, Rocket, Ship, TrainFront, Zap, X } from '@lucide/svelte';
  import { PHASE1_MODES } from '../../modes';
  import { journey } from '../stores/journey.svelte';

  let switchArmed = $state(false);
  let countdownText = $state('');

  const modeCfg = $derived(PHASE1_MODES[journey.selectedMode]);

  function handleRitualTrigger() {
    if (switchArmed) return;
    switchArmed = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      void journey.completeBoarding();
      return;
    }

    if (journey.selectedMode === 'space') {
      countdownText = 'T-3...';
      setTimeout(() => (countdownText = 'T-2...'), 450);
      setTimeout(() => (countdownText = 'T-1... LIFTOFF'), 900);
      setTimeout(() => void journey.completeBoarding(), 1350);
    } else if (journey.selectedMode === 'train') {
      countdownText = 'TICKET PUNCHED · ALL ABOARD';
      setTimeout(() => void journey.completeBoarding(), 800);
    } else if (journey.selectedMode === 'ship') {
      countdownText = 'LINES CAST OFF · DEPARTING PORT';
      setTimeout(() => void journey.completeBoarding(), 800);
    } else if (journey.selectedMode === 'car') {
      countdownText = 'ENGINE STARTED · IN DRIVE';
      setTimeout(() => void journey.completeBoarding(), 800);
    } else {
      countdownText = 'CABIN DOORS CLOSED';
      setTimeout(() => void journey.completeBoarding(), 800);
    }
  }
</script>

<section class="boarding-card">
  <div class="ticket-header">
    <span class="eyebrow">
      {#if journey.selectedMode === 'space'}
        PRE-LAUNCH SEQUENCE
      {:else if journey.selectedMode === 'train'}
        RAILWAY TICKET
      {:else if journey.selectedMode === 'ship'}
        MARITIME MANIFEST
      {:else if journey.selectedMode === 'car'}
        ROAD TRIP DISPATCH
      {:else}
        BOARDING PASS
      {/if}
    </span>
    <span class="tag-badge">{journey.selectedTag}</span>
  </div>

  <div class="route-banner">
    <span class="code">{journey.selectedRoute.origin}</span>
    <span class="dash">───</span>
    <span class="code">{journey.selectedRoute.destination}</span>
  </div>

  <p class="route-name">{journey.selectedRoute.name}</p>

  <div class="perforation" aria-hidden="true">
    <span class="notch left"></span>
    <span class="perf-line"></span>
    <span class="notch right"></span>
  </div>

  <div class="ticket-specs">
    <div class="spec">
      <span class="spec-lbl">DURATION</span>
      <span class="spec-val">{journey.durationMin}m</span>
    </div>
    <div class="spec">
      <span class="spec-lbl">DISTANCE</span>
      <span class="spec-val">{journey.selectedRoute.distanceKm.toLocaleString()} km</span>
    </div>
    <div class="spec">
      <span class="spec-lbl">MODE</span>
      <span class="spec-val">{journey.selectedMode.toUpperCase()}</span>
    </div>
  </div>

  <button
    class="ritual-btn"
    disabled={switchArmed}
    onclick={handleRitualTrigger}
  >
    {#if journey.selectedMode === 'space'}
      <Rocket size={18} />
    {:else if journey.selectedMode === 'train'}
      <TrainFront size={18} />
    {:else if journey.selectedMode === 'ship'}
      <Ship size={18} />
    {:else if journey.selectedMode === 'car'}
      <Car size={18} />
    {:else}
      <PlaneTakeoff size={18} />
    {/if}
    <span>{countdownText || modeCfg?.ritualLabel || 'Depart'}</span>
  </button>

  <div class="sub-actions">
    <button class="ghost-btn" onclick={() => journey.completeBoarding()}>
      <Zap size={14} />
      Skip &amp; Launch Now
    </button>
    <button class="ghost-btn" onclick={() => journey.resetToIdle()}>
      <X size={14} />
      Cancel
    </button>
  </div>
</section>

<style>
  .boarding-card {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 460px;
    background: color-mix(in srgb, var(--bg-elevated) 90%, transparent);
    backdrop-filter: blur(16px);
    border: 1px solid var(--border-bright);
    border-radius: 14px;
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.9rem;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
  }

  .ticket-header {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .eyebrow {
    font-size: 0.7rem;
    letter-spacing: 0.14em;
    color: var(--fg-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .tag-badge {
    font-size: 0.72rem;
    font-weight: 600;
    padding: 0.18rem 0.55rem;
    border-radius: 999px;
    background: var(--accent-dim);
    color: var(--accent);
    border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
  }

  .route-banner {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 2rem;
    font-weight: 700;
    color: var(--fg);
    margin-top: 0.25rem;
  }

  .dash {
    color: var(--accent);
    font-size: 1.1rem;
  }

  .route-name {
    margin: 0;
    font-size: 0.88rem;
    color: var(--fg-muted);
  }

  .perforation {
    position: relative;
    width: calc(100% + 3rem);
    display: flex;
    align-items: center;
    margin: 0.2rem 0;
  }

  .perf-line {
    flex: 1;
    border-top: 1px dashed var(--border-bright);
  }

  .notch {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--bg);
    border: 1px solid var(--border-bright);
  }

  .notch.left {
    margin-left: -7px;
  }

  .notch.right {
    margin-right: -7px;
  }

  .ticket-specs {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 0.6rem 0.5rem;
  }

  .spec {
    display: flex;
    flex-direction: column;
    gap: 0.12rem;
  }

  .spec-lbl {
    font-size: 0.65rem;
    letter-spacing: 0.1em;
    color: var(--fg-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .spec-val {
    font-size: 0.86rem;
    font-weight: 700;
    color: var(--fg);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .ritual-btn {
    width: 100%;
    padding: 0.9rem 1.25rem;
    border-radius: 10px;
    border: 1px dashed var(--accent);
    background: var(--accent-dim);
    color: var(--accent);
    font-size: 0.98rem;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    cursor: pointer;
    box-shadow: 0 0 20px var(--accent-dim);
    transition: transform 0.15s ease, box-shadow 0.15s ease;
  }

  .ritual-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 0 28px var(--accent-glow);
  }

  .ritual-btn:disabled {
    opacity: 0.85;
    cursor: default;
  }

  .sub-actions {
    display: flex;
    gap: 1rem;
  }

  .ghost-btn {
    background: transparent;
    border: none;
    color: var(--fg-muted);
    font-size: 0.82rem;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    cursor: pointer;
  }

  .ghost-btn:hover {
    color: var(--fg);
  }
</style>
