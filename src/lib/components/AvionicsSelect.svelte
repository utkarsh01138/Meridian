<script lang="ts">
  import { Check, ChevronDown } from '@lucide/svelte';

  export interface SelectOption {
    value: string;
    label: string;
  }

  let {
    options,
    value,
    onchange,
    ariaLabel = 'Select option',
    compact = false,
  }: {
    options: SelectOption[];
    value: string;
    onchange: (val: string) => void;
    ariaLabel?: string;
    compact?: boolean;
  } = $props();

  let open = $state(false);
  let rootEl = $state<HTMLDivElement | null>(null);

  const selectedLabel = $derived(
    options.find((o) => o.value === value)?.label ?? value ?? '—',
  );

  function pick(val: string) {
    open = false;
    if (val !== value) {
      onchange(val);
    }
  }

  function handleWindowClick(e: MouseEvent) {
    if (!open || !rootEl) return;
    if (!rootEl.contains(e.target as Node)) {
      open = false;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      open = false;
    }
  }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleKeydown} />

<div class="av-select" class:compact bind:this={rootEl}>
  <button
    type="button"
    class="av-trigger"
    class:open
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-label={ariaLabel}
    onclick={() => (open = !open)}
  >
    <span class="av-label">{selectedLabel}</span>
    <span class="av-chevron" class:rotated={open}>
      <ChevronDown size={14} />
    </span>
  </button>

  {#if open}
    <div class="av-menu" role="listbox" aria-label={ariaLabel}>
      {#each options as opt (opt.value)}
        <button
          type="button"
          class="av-option"
          class:selected={opt.value === value}
          role="option"
          aria-selected={opt.value === value}
          onclick={() => pick(opt.value)}
        >
          <span class="av-opt-text">{opt.label}</span>
          {#if opt.value === value}
            <Check size={13} />
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .av-select {
    position: relative;
    width: 100%;
  }

  .av-trigger {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--fg);
    border-radius: 8px;
    padding: 0.52rem 0.72rem;
    font-size: 0.86rem;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.15s ease, background 0.15s ease;
  }

  .av-select.compact .av-trigger {
    padding: 0.44rem 0.62rem;
    font-size: 0.82rem;
  }

  .av-trigger:hover,
  .av-trigger.open {
    border-color: var(--accent);
  }

  .av-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .av-chevron {
    color: var(--fg-muted);
    display: inline-flex;
    flex-shrink: 0;
    transition: transform 0.15s ease, color 0.15s ease;
  }

  .av-chevron.rotated {
    transform: rotate(180deg);
    color: var(--accent);
  }

  .av-menu {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    max-height: 220px;
    overflow-y: auto;
    background: var(--bg-elevated);
    border: 1px solid var(--border-bright);
    border-radius: 9px;
    padding: 4px;
    z-index: 60;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .av-option {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    background: transparent;
    border: none;
    color: var(--fg-muted);
    padding: 0.44rem 0.6rem;
    border-radius: 6px;
    font-size: 0.83rem;
    text-align: left;
    cursor: pointer;
    transition: background 0.1s ease, color 0.1s ease;
  }

  .av-option:hover {
    background: var(--bg-panel);
    color: var(--fg);
  }

  .av-option.selected {
    background: var(--accent-dim);
    color: var(--accent);
    font-weight: 600;
  }

  .av-opt-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
