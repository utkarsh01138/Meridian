<script lang="ts">
  import { Eye, Plane, Rocket, Shuffle, Zap, Play } from '@lucide/svelte';
  import {
    CONTINENTS,
    getContinentForCountry,
    getCountryName,
    type Continent,
  } from '../../modes/geoRegions';
  import {
    buildFlightRoute,
    getAirports,
    getCuratedFlightRoutes,
    getSpaceMissions,
  } from '../../modes/routes';
  import { journey } from '../stores/journey.svelte';

  const curatedFlights = getCuratedFlightRoutes();
  const spaceMissions = getSpaceMissions();
  const airports = getAirports();

  let routeMode = $state<'curated' | 'custom'>('curated');
  let customOrigin = $state('DEL');
  let customDest = $state('LHR');
  let destContinent = $state<Continent>('Europe');
  let destCountry = $state('GB');
  let customError = $state('');

  const originLocked = $derived(
    journey.continuousTravel &&
      journey.selectedMode === 'flight' &&
      journey.currentLocationCode !== null
      ? journey.currentLocationCode
      : null,
  );

  const availableFlights = $derived(
    originLocked
      ? curatedFlights.filter((r) => r.origin === originLocked)
      : curatedFlights,
  );

  const countriesInContinent = $derived.by(() => {
    const codes = new Set<string>();
    for (const a of airports) {
      if (getContinentForCountry(a.country) === destContinent) {
        codes.add(a.country);
      }
    }
    return Array.from(codes)
      .map((code) => ({ code, name: getCountryName(code) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  const airportsInCountry = $derived(
    airports
      .filter((a) => a.country === destCountry)
      .sort((a, b) => a.city.localeCompare(b.city)),
  );

  const durationPresets = [15, 25, 45, 60, 90, 120];
  const tagPresets = ['Coding', 'Study', 'Reading', 'Writing', 'Research'];

  function applyCustomFlight() {
    customError = '';
    const orig = originLocked ?? customOrigin;
    const built = buildFlightRoute(orig, customDest, journey.durationMin);
    if (!built) {
      customError = 'Enter two distinct valid 3-letter IATA codes (e.g. DEL -> LHR).';
      return;
    }
    journey.setRoute(built, false);
  }
</script>

<section class="checkin-card">
  <header class="checkin-header">
    <div>
      <span class="eyebrow">
        {#if originLocked}
          CURRENT LOCATION · {originLocked}
        {:else}
          FLIGHT PLAN &amp; DISPATCH
        {/if}
      </span>
      <h1>New Focus Journey</h1>
    </div>
    <div class="header-right">
      <button
        class="text-btn"
        onclick={() => (journey.exploreAtlasOnly = true)}
        title="Hide dispatch to view full map"
      >
        <Eye size={14} />
        View Map
      </button>
      <div class="mode-pills" role="tablist" aria-label="Travel Mode">
      <button
        class="mode-pill"
        class:active={journey.selectedMode === 'flight'}
        onclick={() => {
          journey.setMode('flight');
          routeMode = 'curated';
        }}
      >
        <Plane size={16} />
        Flight
      </button>
      <button
        class="mode-pill"
        class:active={journey.selectedMode === 'space'}
        onclick={() => {
          journey.setMode('space');
          routeMode = 'curated';
        }}
      >
        <Rocket size={16} />
        Space
      </button>
    </div>
    </div>
  </header>

  <div class="section-block">
    <div class="label-row">
      <span class="field-label">Route</span>
      <div class="route-actions">
        {#if journey.selectedMode === 'flight'}
          <button
            class="text-btn"
            class:active={routeMode === 'curated'}
            onclick={() => (routeMode = 'curated')}
          >
            Curated
          </button>
          <button
            class="text-btn"
            class:active={routeMode === 'custom'}
            onclick={() => (routeMode = 'custom')}
          >
            Custom A→B
          </button>
        {/if}
        <button
          class="icon-text-btn"
          onclick={() => {
            routeMode = 'curated';
            journey.pickRandomRoute(true);
          }}
          title="Pick a random route matching your selected duration"
        >
          <Shuffle size={14} />
          Random
        </button>
      </div>
    </div>

    {#if journey.selectedMode === 'flight' && (routeMode === 'custom' || (originLocked && availableFlights.length === 0))}
      <div class="custom-picker">
        <div class="region-row">
          <select
            class="select-input compact"
            value={destContinent}
            onchange={(e) => {
              destContinent = (e.currentTarget as HTMLSelectElement).value as Continent;
              const firstCountry = countriesInContinent[0]?.code;
              if (firstCountry) {
                destCountry = firstCountry;
                const firstApt = airports.find((a) => a.country === firstCountry);
                if (firstApt) customDest = firstApt.iata;
              }
            }}
            aria-label="Destination Continent"
          >
            {#each CONTINENTS as c (c)}
              <option value={c}>{c}</option>
            {/each}
          </select>

          <select
            class="select-input compact"
            value={destCountry}
            onchange={(e) => {
              destCountry = (e.currentTarget as HTMLSelectElement).value;
              const firstApt = airports.find((a) => a.country === destCountry);
              if (firstApt) customDest = firstApt.iata;
            }}
            aria-label="Destination Country"
          >
            {#each countriesInContinent as c (c.code)}
              <option value={c.code}>{c.name}</option>
            {/each}
          </select>
        </div>

        <select
          class="select-input"
          value={customDest}
          onchange={(e) => {
            customDest = (e.currentTarget as HTMLSelectElement).value;
            applyCustomFlight();
          }}
          aria-label="Destination Airport"
        >
          {#each airportsInCountry as a (a.iata)}
            <option value={a.iata}>{a.city} ({a.iata}) — {a.name}</option>
          {/each}
        </select>

        <div class="custom-iata-row">
          <input
            class="iata-input"
            maxlength="3"
            value={originLocked ?? customOrigin}
            disabled={originLocked !== null}
            oninput={(e) => (customOrigin = (e.currentTarget as HTMLInputElement).value.toUpperCase())}
            placeholder="DEL"
            aria-label="Origin IATA"
          />
          <span class="arrow">→</span>
          <input
            class="iata-input"
            maxlength="3"
            bind:value={customDest}
            oninput={(e) => (customDest = (e.currentTarget as HTMLInputElement).value.toUpperCase())}
            placeholder="LHR"
            aria-label="Destination IATA"
          />
          <button class="secondary-btn" onclick={applyCustomFlight}>Set Route</button>
        </div>
      </div>
      {#if customError}
        <p class="error-text">{customError}</p>
      {/if}
    {:else if journey.selectedMode === 'flight'}
      <select
        class="select-input"
        value={journey.selectedRoute.id}
        onchange={(e) => {
          const found = availableFlights.find(
            (r) => r.id === (e.currentTarget as HTMLSelectElement).value,
          );
          if (found) journey.setRoute(found, true);
        }}
      >
        {#each availableFlights as r (r.id)}
          <option value={r.id}>
            {r.origin} → {r.destination} · {r.name} ({r.distanceKm.toLocaleString()} km · {r.band})
          </option>
        {/each}
        {#if !availableFlights.some((r) => r.id === journey.selectedRoute.id)}
          <option value={journey.selectedRoute.id}>
            {journey.selectedRoute.origin} → {journey.selectedRoute.destination} · {journey.selectedRoute.name} ({journey.selectedRoute.distanceKm.toLocaleString()} km)
          </option>
        {/if}
      </select>
    {:else}
      <select
        class="select-input"
        value={journey.selectedRoute.id}
        onchange={(e) => {
          const found = spaceMissions.find(
            (m) => m.id === (e.currentTarget as HTMLSelectElement).value,
          );
          if (found) journey.setRoute(found, true);
        }}
      >
        {#each spaceMissions as m (m.id)}
          <option value={m.id}>
            {m.origin} → {m.destination} · {m.name} ({m.distanceKm.toLocaleString()} km)
          </option>
        {/each}
      </select>
    {/if}

    <div class="route-summary">
      <span class="code-badge">{journey.selectedRoute.origin}</span>
      <span class="summary-line"></span>
      <span class="summary-meta">
        {journey.selectedRoute.distanceKm.toLocaleString()} km
        {#if journey.durationMin !== journey.selectedRoute.suggestedDurationMin}
          · scaled to {journey.durationMin}m
        {/if}
      </span>
      <span class="summary-line"></span>
      <span class="code-badge">{journey.selectedRoute.destination}</span>
    </div>
  </div>

  <div class="section-block">
    <div class="label-row">
      <span class="field-label">
        Duration (minutes)
        {#if journey.realisticScaling}
          · <em>Distance-Locked</em>
        {/if}
      </span>
      <input
        type="number"
        min="1"
        max="360"
        class="mini-num-input"
        disabled={journey.realisticScaling}
        bind:value={journey.durationMin}
        aria-label="Custom duration in minutes"
      />
    </div>
    <div class="chip-grid">
      {#each durationPresets as min (min)}
        <button
          class="chip"
          disabled={journey.realisticScaling}
          class:active={journey.durationMin === min}
          onclick={() => (journey.durationMin = min)}
        >
          {min}m
        </button>
      {/each}
    </div>
  </div>

  <div class="section-block">
    <div class="label-row">
      <span class="field-label">Focus Tag</span>
      <input
        type="text"
        class="tag-input"
        bind:value={journey.selectedTag}
        placeholder="Custom tag..."
        aria-label="Focus tag"
      />
    </div>
    <div class="chip-grid">
      {#each tagPresets as tag (tag)}
        <button
          class="chip"
          class:active={journey.selectedTag === tag}
          onclick={() => (journey.selectedTag = tag)}
        >
          {tag}
        </button>
      {/each}
    </div>
  </div>

  <footer class="launch-row">
    <button class="primary-btn" onclick={() => journey.startJourney(false)}>
      <Play size={16} />
      Board &amp; Depart
    </button>
    <button
      class="secondary-btn"
      onclick={() => journey.startJourney(true)}
      title="Skip boarding ritual and start immediately"
    >
      <Zap size={16} />
      Quick Launch
    </button>
  </footer>
</section>

<style>
  .checkin-card {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 560px;
    background: color-mix(in srgb, var(--bg-elevated) 88%, transparent);
    backdrop-filter: blur(14px);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  }

  .checkin-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .eyebrow {
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    color: var(--fg-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  h1 {
    margin: 0.2rem 0 0;
    font-size: 1.35rem;
    font-weight: 600;
    color: var(--fg);
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .mode-pills {
    display: flex;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 3px;
    gap: 4px;
  }

  .mode-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.4rem 0.75rem;
    border-radius: 6px;
    border: none;
    background: transparent;
    color: var(--fg-muted);
    font-size: 0.85rem;
    font-weight: 500;
    cursor: pointer;
  }

  .mode-pill.active {
    background: var(--accent-dim);
    color: var(--accent);
  }

  .section-block {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .label-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }

  .field-label {
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--fg-muted);
  }

  .route-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .text-btn,
  .icon-text-btn {
    background: transparent;
    border: 1px solid transparent;
    color: var(--fg-muted);
    font-size: 0.78rem;
    padding: 0.2rem 0.45rem;
    border-radius: 6px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }

  .text-btn.active {
    color: var(--accent);
    border-color: var(--border);
    background: var(--bg-panel);
  }

  .icon-text-btn:hover,
  .text-btn:hover {
    color: var(--fg);
  }

  .select-input,
  .iata-input,
  .mini-num-input,
  .tag-input {
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--fg);
    border-radius: 8px;
    padding: 0.55rem 0.75rem;
    font-size: 0.9rem;
  }

  .select-input {
    width: 100%;
  }

  .custom-picker {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .region-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.45rem;
  }

  .select-input.compact {
    padding: 0.45rem 0.6rem;
    font-size: 0.84rem;
  }

  .custom-iata-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .iata-input {
    width: 5.5rem;
    text-transform: uppercase;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    text-align: left;
  }

  .mini-num-input {
    width: 4.5rem;
    padding: 0.3rem 0.5rem;
    text-align: right;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .tag-input {
    width: 9rem;
    padding: 0.3rem 0.6rem;
    font-size: 0.82rem;
  }

  .arrow {
    color: var(--fg-muted);
  }

  .error-text {
    margin: 0;
    font-size: 0.78rem;
    color: #f87171;
  }

  .route-summary {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.75rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.82rem;
  }

  .code-badge {
    font-weight: 700;
    color: var(--accent);
  }

  .summary-line {
    flex: 1;
    height: 1px;
    background: var(--border);
  }

  .summary-meta {
    color: var(--fg-muted);
  }

  .chip-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .chip {
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--fg-muted);
    padding: 0.35rem 0.7rem;
    border-radius: 7px;
    font-size: 0.82rem;
    cursor: pointer;
  }

  .chip.active {
    background: var(--accent-dim);
    border-color: var(--accent);
    color: var(--accent);
    font-weight: 600;
  }

  .launch-row {
    display: flex;
    gap: 0.75rem;
    margin-top: 0.25rem;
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
    flex: 1;
    background: var(--accent);
    color: #06101c;
  }

  .secondary-btn {
    background: var(--bg-panel);
    border-color: var(--border);
    color: var(--fg);
  }
</style>
