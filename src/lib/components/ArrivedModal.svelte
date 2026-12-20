<script lang="ts">
  import { Coffee, ArrowRight } from '@lucide/svelte';
  import { PHASE1_MODES } from '../../modes';
  import { formatDurationMs, journey } from '../stores/journey.svelte';

  const modeCfg = $derived(PHASE1_MODES[journey.selectedMode]);
  const isLayover = $derived(journey.journeyState === 'LAYOVER');
</script>

<section class="arrived-card">
  {#if !isLayover}
    <div class="stamp-seal">
      <div class="stamp-inner">
        <span class="stamp-top">ARRIVED · {journey.selectedMode.toUpperCase()}</span>
        <span class="stamp-code">{journey.selectedRoute.destination}</span>
        <span class="stamp-date">{new Date().toISOString().slice(0, 10)}</span>
      </div>
    </div>

    <h2>{journey.selectedRoute.name}</h2>

    <div class="arrived-metrics">
      <div class="metric">
        <span class="m-lbl">FOCUSED</span>
        <span class="m-val">{journey.durationMin}m</span>
      </div>
      <div class="metric">
        <span class="m-lbl">DISTANCE</span>
        <span class="m-val">{journey.selectedRoute.distanceKm.toLocaleString()} km</span>
      </div>
      <div class="metric">
        <span class="m-lbl">TAG</span>
        <span class="m-val">{journey.selectedTag}</span>
      </div>
    </div>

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

  .stamp-seal {
    transform: rotate(-3deg);
    padding: 3px;
    border: 2px solid var(--accent);
    border-radius: 10px;
    background: var(--accent-dim);
    box-shadow: 0 0 24px var(--accent-dim);
  }

  .stamp-inner {
    border: 1px dashed color-mix(in srgb, var(--accent) 65%, transparent);
    border-radius: 7px;
    padding: 0.45rem 1.2rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--accent);
  }

  .stamp-top {
    font-size: 0.65rem;
    letter-spacing: 0.14em;
    opacity: 0.85;
  }

  .stamp-code {
    font-size: 1.55rem;
    font-weight: 800;
    letter-spacing: 0.12em;
  }

  .stamp-date {
    font-size: 0.68rem;
    opacity: 0.8;
  }

  .arrived-metrics {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 0.6rem 0.5rem;
  }

  .metric {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }

  .m-lbl {
    font-size: 0.65rem;
    letter-spacing: 0.1em;
    color: var(--fg-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .m-val {
    font-size: 0.88rem;
    font-weight: 700;
    color: var(--fg);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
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
