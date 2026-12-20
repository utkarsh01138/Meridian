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

  <div class="route-banner">
    <span class="code">{journey.selectedRoute.origin}</span>
    <span class="dash">───</span>
    <span class="code">{journey.selectedRoute.destination}</span>
  </div>

  <p class="meta">
    {journey.selectedRoute.name} · {journey.durationMin}m · Tag: <strong>{journey.selectedTag}</strong>
  </p>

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
    max-width: 440px;
    background: color-mix(in srgb, var(--bg-elevated) 88%, transparent);
    backdrop-filter: blur(14px);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 1.75rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 1rem;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  }

  .eyebrow {
    font-size: 0.72rem;
    letter-spacing: 0.14em;
    color: var(--fg-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .route-banner {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 1.75rem;
    font-weight: 700;
    color: var(--fg);
  }

  .dash {
    color: var(--accent);
    font-size: 1.1rem;
  }

  .meta {
    margin: 0;
    font-size: 0.88rem;
    color: var(--fg-muted);
  }

  .ritual-btn {
    width: 100%;
    padding: 0.9rem 1.25rem;
    border-radius: 10px;
    border: 1px dashed var(--accent);
    background: var(--accent-dim);
    color: var(--accent);
    font-size: 1rem;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    cursor: pointer;
    transition: transform 0.15s ease;
  }

  .ritual-btn:hover:not(:disabled) {
    transform: translateY(-1px);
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
