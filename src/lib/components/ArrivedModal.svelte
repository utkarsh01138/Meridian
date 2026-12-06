<script lang="ts">
  import { CheckCircle2, Coffee, ArrowRight } from '@lucide/svelte';
  import { PHASE1_MODES } from '../../modes';
  import { formatDurationMs, journey } from '../stores/journey.svelte';

  const modeCfg = $derived(PHASE1_MODES[journey.selectedMode]);
  const isLayover = $derived(journey.journeyState === 'LAYOVER');
</script>

<section class="arrived-card">
  {#if !isLayover}
    <div class="stamp-badge">
      <CheckCircle2 size={22} />
      <span>ARRIVED · {journey.selectedRoute.destination}</span>
    </div>

    <h2>{journey.selectedRoute.name}</h2>
    <p class="summary">
      Logged <strong>{journey.durationMin} min</strong> ({journey.selectedRoute.distanceKm.toLocaleString()} km)
      under <strong>{journey.selectedTag}</strong>.
    </p>

    <div class="layover-row">
      <span class="layover-label">
        <Coffee size={15} />
        Take {modeCfg?.breakLabel ?? 'Layover'}:
      </span>
      <div class="layover-btns">
        <button class="chip-btn" onclick={() => journey.beginLayover(5)}>5m</button>
        <button class="chip-btn" onclick={() => journey.beginLayover(10)}>10m</button>
        <button class="chip-btn" onclick={() => journey.beginLayover(15)}>15m</button>
      </div>
    </div>

    <button class="primary-btn" onclick={() => journey.resetToIdle()}>
      Finish &amp; Return to Dispatch
    </button>
  {:else}
    <span class="eyebrow">{(modeCfg?.breakLabel ?? 'LAYOVER').toUpperCase()}</span>
    <div class="layover-timer">{formatDurationMs(journey.layoverRemainingMs)}</div>
    <p class="summary">
      Holding at <strong>{journey.selectedRoute.destination}</strong>. Ready for a connecting leg?
    </p>

    <div class="actions">
      <button class="primary-btn" onclick={() => journey.chainConnectingLeg()}>
        <ArrowRight size={16} />
        Board Connecting Leg
      </button>
      <button class="secondary-btn" onclick={() => journey.resetToIdle()}>
        Finish
      </button>
    </div>
  {/if}
</section>

<style>
  .arrived-card {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 460px;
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

  .stamp-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.9rem;
    border: 2px solid var(--accent);
    border-radius: 8px;
    color: var(--accent);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 700;
    letter-spacing: 0.08em;
    font-size: 0.85rem;
  }

  .eyebrow {
    font-size: 0.75rem;
    letter-spacing: 0.14em;
    color: var(--accent);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  h2 {
    margin: 0;
    font-size: 1.25rem;
    color: var(--fg);
  }

  .layover-timer {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 2.25rem;
    font-weight: 700;
    color: var(--fg);
  }

  .summary {
    margin: 0;
    color: var(--fg-muted);
    font-size: 0.9rem;
  }

  .layover-row {
    width: 100%;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 0.75rem 1rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .layover-label {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.84rem;
    color: var(--fg-muted);
  }

  .layover-btns {
    display: flex;
    gap: 0.4rem;
  }

  .chip-btn {
    background: var(--bg-panel);
    border: 1px solid var(--border);
    color: var(--fg);
    padding: 0.3rem 0.65rem;
    border-radius: 6px;
    font-size: 0.82rem;
    cursor: pointer;
  }

  .chip-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .actions {
    width: 100%;
    display: flex;
    gap: 0.6rem;
  }

  .primary-btn,
  .secondary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    padding: 0.65rem 1rem;
    border-radius: 8px;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    border: 1px solid transparent;
  }

  .primary-btn {
    width: 100%;
    background: var(--accent);
    color: #06101c;
  }

  .secondary-btn {
    background: var(--bg-panel);
    border-color: var(--border);
    color: var(--fg);
  }
</style>
