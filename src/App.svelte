<script lang="ts">
  import { Compass, Menu } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import ActiveHUD from './lib/components/ActiveHUD.svelte';
  import ArrivedModal from './lib/components/ArrivedModal.svelte';
  import BoardingRitual from './lib/components/BoardingRitual.svelte';
  import CheckIn from './lib/components/CheckIn.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import { journey } from './lib/stores/journey.svelte';

  onMount(() => {
    void journey.init();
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
      <span class="hotkey-hint">Space · V · F · A</span>
    {/if}
  </header>

  <main class="stage">
    {#if journey.journeyState === 'IDLE'}
      <CheckIn />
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
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5rem 1rem;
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
