import { synthEngine } from '../../audio/synthEngine';
import { createJsonBackup, exportSessionsToCsv } from '../../db/export';
import {
  parseMeridianBackup,
  restoreMeridianBackup,
  type ImportSummary,
} from '../../db/import';
import { db } from '../../db/schema';
import {
  clearActiveSession,
  evaluateRecovery,
  loadActiveSession,
  saveActiveSession,
} from '../../engine/recovery';
import {
  arriveSession,
  beginTransit,
  createSessionRecord,
  getElapsedMs,
  getProgress,
  pauseSession,
  resolveAbortStatus,
  resumeSession,
  startLayover,
} from '../../engine/stateMachine';
import type { TimerWorkerCommand, TimerWorkerEvent } from '../../engine/timer.worker';
import type {
  ActiveSessionRecord,
  FocusSession,
  JourneyState,
  PassportStamp,
  Route,
  TransportMode,
  Voyage,
} from '../../engine/types';
import { PHASE1_MODES } from '../../modes';
import {
  buildFlightRoute,
  computeFlightDurationMin,
  getAirports,
  getCuratedFlightRoutes,
  getPolylineRoutes,
  getRandomFlightRoute,
  getReachableAirports,
  getRouteById,
  getSpaceMissions,
  type SpaceMission,
} from '../../modes/routes';
import { webAdapter } from '../../platform/webAdapter';
import type { FrameMode, MapStyle } from '../../renderers/earthCanvas';

export const TIME_SCALES = [1, 5, 15, 30, 60, 150, 300] as const;

export type ViewLayer = 'map' | 'cockpit' | 'pure';
export type ThemeId =
  | 'default'
  | 'radar-green'
  | 'amber-crt'
  | 'nautical-blueprint'
  | 'minimal-monochrome';

export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

class JourneyStore {
  // Core session state
  activeRecord = $state<ActiveSessionRecord | null>(null);
  selectedMode = $state<TransportMode>('flight');
  selectedRoute = $state<Route>(getCuratedFlightRoutes()[0]);
  durationMin = $state<number>(50);
  selectedTag = $state<string>('Coding');

  // Live ticker state
  elapsedMs = $state<number>(0);
  remainingMs = $state<number>(50 * 60_000);
  progress = $state<number>(0);
  timeScale = $state<number>(1);

  // Layover state
  layoverRemainingMs = $state<number>(0);
  private layoverInterval: ReturnType<typeof setInterval> | null = null;
  private layoverEndAt = 0;

  // Audio state
  muted = $state<boolean>(false);
  ambientVolume = $state<number>(0.45);
  chimeVolume = $state<number>(0.6);
  audioBlocked = $state<boolean>(false);

  // UI & Travel preferences
  viewLayer = $state<ViewLayer>('map');
  cockpitRain = $state<boolean>(false);
  theme = $state<ThemeId>('default');
  mapStyle = $state<MapStyle>('satellite');
  frameMode = $state<FrameMode>('framed');
  zoomMultiplier = $state<number>(1);
  panX = $state<number>(0);
  panY = $state<number>(0);
  showAtlasOnMap = $state<boolean>(true);
  continuousTravel = $state<boolean>(true);
  exploreAtlasOnly = $state<boolean>(false);
  rangeMinMin = $state<number>(20);
  rangeMaxMin = $state<number>(120);
  timeFilterEnabled = $state<boolean>(true);
  sidebarOpen = $state<boolean>(false);
  passportOpen = $state<boolean>(false);
  passportTab = $state<'passport' | 'voyages' | 'ranks'>('passport');
  selectedVoyageId = $state<string | undefined>(undefined);
  lastCompletedSession = $state<FocusSession | null>(null);

  // Persisted history
  sessions = $state<FocusSession[]>([]);
  stamps = $state<PassportStamp[]>([]);
  voyages = $state<Voyage[]>([]);

  private worker: Worker | null = null;
  private initialized = false;

  journeyState: JourneyState = $derived(this.activeRecord?.state ?? 'IDLE');

  /** Current Earth airport IATA code derived from the latest arrived Earth session */
  currentLocationCode: string | null = $derived.by(() => {
    for (const s of this.sessions) {
      if (s.mode === 'space' || s.status !== 'arrived') continue;
      const parts = s.routeId.replace('flt-', '').split('-');
      if (parts.length === 2) return parts[1].toUpperCase();
    }
    return null;
  });

  /** Mode-specific hours & distance totals for fair comparison */
  statsByMode = $derived.by(() => {
    const out: Record<TransportMode, { hours: number; km: number; count: number }> = {
      flight: { hours: 0, km: 0, count: 0 },
      space: { hours: 0, km: 0, count: 0 },
      train: { hours: 0, km: 0, count: 0 },
      ship: { hours: 0, km: 0, count: 0 },
      car: { hours: 0, km: 0, count: 0 },
    };
    for (const s of this.sessions) {
      out[s.mode].hours += s.actualDurationMs / 3_600_000;
      out[s.mode].km += s.distanceCoveredKm;
      out[s.mode].count += 1;
    }
    return out;
  });

  completedFlightRoutes: Route[] = $derived.by(() => {
    const curated = getCuratedFlightRoutes();
    const byId = new Map(curated.map((r) => [r.id, r]));
    const routes: Route[] = [];
    for (const s of this.sessions) {
      if (s.mode === 'space' || s.status !== 'arrived') continue;
      const found = getRouteById(s.routeId) ?? byId.get(s.routeId);
      if (found) {
        routes.push(found);
      } else if (s.routeId.startsWith('flt-')) {
        const parts = s.routeId.replace('flt-', '').split('-');
        if (parts.length === 2) {
          const built = buildFlightRoute(parts[0], parts[1]);
          if (built) routes.push(built);
        }
      }
    }
    return routes;
  });

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', this.theme);
    }

    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }

    await this.loadHistory();
    this.initWorker();
    this.syncOriginToCurrentLocation();

    const persisted = await loadActiveSession();
    const outcome = evaluateRecovery(persisted, Date.now(), this.timeScale);

    if (outcome.kind === 'resume_transit') {
      this.restoreRouteForRecord(outcome.record);
      this.activeRecord = outcome.record;
      this.elapsedMs = getElapsedMs(outcome.record, Date.now(), this.timeScale);
      this.remainingMs = Math.max(
        0,
        outcome.record.targetDurationMs - this.elapsedMs,
      );
      this.progress = outcome.progress;
      this.postWorker({
        type: 'START',
        record: $state.snapshot(outcome.record),
        timeScale: this.timeScale,
      });
      void this.startAudioForActive();
    } else if (outcome.kind === 'resume_paused') {
      this.restoreRouteForRecord(outcome.record);
      this.activeRecord = outcome.record;
      this.elapsedMs = getElapsedMs(outcome.record, Date.now(), this.timeScale);
      this.remainingMs = Math.max(
        0,
        outcome.record.targetDurationMs - this.elapsedMs,
      );
      this.progress = outcome.progress;
    } else if (outcome.kind === 'arrived_offline') {
      this.restoreRouteForRecord(outcome.record);
      this.activeRecord = outcome.record;
      await this.handleArrival();
    }
  }

  private initWorker(): void {
    if (typeof Worker === 'undefined') return;
    this.worker = new Worker(
      new URL('../../engine/timer.worker.ts', import.meta.url),
      { type: 'module' },
    );
    this.worker.onmessage = (e: MessageEvent<TimerWorkerEvent>) => {
      const msg = e.data;
      if (msg.type === 'TICK') {
        this.elapsedMs = msg.elapsedMs;
        this.remainingMs = msg.remainingMs;
        this.progress = msg.progress;
        void webAdapter.setWindowTitle(
          `${formatDurationMs(msg.remainingMs)} · ${this.selectedRoute.origin} → ${this.selectedRoute.destination}`,
        );
      } else if (msg.type === 'ARRIVED') {
        void this.handleArrival();
      }
    };
  }

  private postWorker(cmd: TimerWorkerCommand): void {
    this.worker?.postMessage(cmd);
  }

  private restoreRouteForRecord(record: ActiveSessionRecord): void {
    this.selectedMode = record.mode;
    this.selectedTag = record.tag;
    this.durationMin = Math.round(record.targetDurationMs / 60_000);

    if (record.mode === 'space') {
      const mission = getSpaceMissions().find((m) => m.id === record.routeId);
      if (mission) this.selectedRoute = mission;
    } else if (
      record.mode === 'train' ||
      record.mode === 'ship' ||
      record.mode === 'car'
    ) {
      const poly = getRouteById(record.routeId);
      if (poly) this.selectedRoute = poly;
    } else {
      const curated = getCuratedFlightRoutes().find(
        (r) => r.id === record.routeId,
      );
      if (curated) {
        this.selectedRoute = curated;
      } else if (record.routeId.startsWith('flt-')) {
        const parts = record.routeId.replace('flt-', '').split('-');
        if (parts.length === 2) {
          const built = buildFlightRoute(parts[0], parts[1]);
          if (built) this.selectedRoute = built;
        }
      }
    }
  }

  async loadHistory(): Promise<void> {
    const all = await db.sessions.toArray();
    all.sort((a, b) => b.endTimestamp - a.endTimestamp);
    this.sessions = all;
    this.stamps = await db.stamps.toArray();
    this.voyages = await db.voyages.toArray();
  }

  computeRealisticDurationMin(route: Route): number {
    if (route.mode !== 'flight') {
      return route.suggestedDurationMin;
    }
    return computeFlightDurationMin(route.distanceKm);
  }

  setMode(mode: TransportMode): void {
    this.selectedMode = mode;
    if (mode === 'space') {
      const missions = getSpaceMissions();
      this.setRoute(missions[1] ?? missions[0]);
    } else if (mode === 'train' || mode === 'ship' || mode === 'car') {
      const list = getPolylineRoutes(mode);
      this.setRoute(list[0]);
    } else {
      const originLock =
        this.continuousTravel && this.currentLocationCode
          ? this.currentLocationCode
          : null;
      const flights = getCuratedFlightRoutes();
      const matching = originLock
        ? flights.find((r) => r.origin === originLock)
        : flights[0];
      if (matching) {
        this.setRoute(matching);
      } else if (originLock) {
        const reachable = getReachableAirports(
          originLock,
          this.rangeMinMin,
          this.rangeMaxMin,
        );
        if (reachable.length > 0) {
          this.setRoute(reachable[0].route);
        } else {
          const dest = originLock === 'LHR' ? 'JFK' : 'LHR';
          this.setRoute(buildFlightRoute(originLock, dest) ?? flights[0]);
        }
      } else {
        this.setRoute(flights[0]);
      }
    }
  }

  setRoute(route: Route): void {
    this.selectedRoute = route;
    this.durationMin = this.computeRealisticDurationMin(route);
  }

  pickRandomRoute(): void {
    if (this.selectedMode === 'space') {
      const missions = getSpaceMissions();
      this.setRoute(missions[Math.floor(Math.random() * missions.length)]);
      return;
    }
    if (
      this.selectedMode === 'train' ||
      this.selectedMode === 'ship' ||
      this.selectedMode === 'car'
    ) {
      const list = getPolylineRoutes(this.selectedMode).filter(
        (r) => r.id !== this.selectedRoute.id,
      );
      if (list.length > 0) {
        this.setRoute(list[Math.floor(Math.random() * list.length)]);
      }
      return;
    }

    const origin =
      this.continuousTravel && this.currentLocationCode
        ? this.currentLocationCode
        : this.selectedRoute.origin;

    const inRange = this.timeFilterEnabled
      ? getReachableAirports(
          origin,
          this.rangeMinMin,
          this.rangeMaxMin,
        ).filter((d) => d.route.id !== this.selectedRoute.id)
      : [];

    if (inRange.length > 0) {
      const picked = inRange[Math.floor(Math.random() * inRange.length)];
      this.setRoute(picked.route);
      return;
    }

    const allFromOrigin = getAirports().filter((a) => a.iata !== origin);
    if (allFromOrigin.length > 0) {
      const apt =
        allFromOrigin[Math.floor(Math.random() * allFromOrigin.length)];
      const built = buildFlightRoute(origin, apt.iata);
      if (built) {
        this.setRoute(built);
        return;
      }
    }
    this.setRoute(getRandomFlightRoute());
  }

  async clearHistory(): Promise<void> {
    await db.sessions.clear();
    await db.stamps.clear();
    await db.voyages.clear();
    this.selectedVoyageId = undefined;
    await this.loadHistory();
  }

  async createVoyage(params: {
    title: string;
    callsign: string;
    mode: TransportMode;
    routeId: string;
    totalDistanceKm: number;
  }): Promise<Voyage> {
    const voyage: Voyage = {
      id: `voy-${crypto.randomUUID().slice(0, 8)}`,
      title: params.title.trim() || 'Untitled Voyage',
      callsign: params.callsign.trim().toUpperCase() || 'MRD-01',
      tagColor: '#38bdf8',
      mode: params.mode,
      routeId: params.routeId,
      totalDistanceKm: Math.max(10, params.totalDistanceKm),
      completedDistanceKm: 0,
      sessionIds: [],
      status: 'active',
    };
    await db.voyages.put(voyage);
    await this.loadHistory();
    return voyage;
  }

  private async advanceVoyage(
    voyageId: string,
    sessionId: string,
    distanceKm: number,
  ): Promise<void> {
    const v = await db.voyages.get(voyageId);
    if (!v) return;
    const nextDist = Math.min(
      v.totalDistanceKm,
      Math.round(v.completedDistanceKm + distanceKm),
    );
    const nextStatus =
      nextDist >= v.totalDistanceKm ? 'completed' : 'active';
    await db.voyages.update(voyageId, {
      completedDistanceKm: nextDist,
      sessionIds: [...v.sessionIds, sessionId],
      status: nextStatus,
    });
  }

  launchVoyageLeg(voyage: Voyage): void {
    this.setMode(voyage.mode);
    const found = getRouteById(voyage.routeId);
    if (found) {
      this.setRoute(found);
    }
    this.selectedVoyageId = voyage.id;
    this.passportOpen = false;
    this.sidebarOpen = false;
  }

  async importBackupFile(file: File): Promise<ImportSummary> {
    const text = await file.text();
    const parsed = parseMeridianBackup(text);
    const summary = await restoreMeridianBackup(parsed);
    await this.loadHistory();
    this.syncOriginToCurrentLocation();
    return summary;
  }

  toggleFrameMode(): void {
    if (this.frameMode === 'framed') this.frameMode = 'follow';
    else if (this.frameMode === 'follow') this.frameMode = 'world';
    else this.frameMode = 'framed';
    this.zoomMultiplier = 1;
    this.panX = 0;
    this.panY = 0;
  }

  resetCamera(): void {
    this.zoomMultiplier = 1;
    this.panX = 0;
    this.panY = 0;
  }

  zoomIn(): void {
    this.zoomMultiplier = Math.min(8, Number((this.zoomMultiplier * 1.35).toFixed(2)));
  }

  zoomOut(): void {
    this.zoomMultiplier = Math.max(0.4, Number((this.zoomMultiplier / 1.35).toFixed(2)));
  }

  toggleMapStyle(): void {
    this.mapStyle = this.mapStyle === 'satellite' ? 'vector' : 'satellite';
  }

  setTheme(theme: ThemeId): void {
    this.theme = theme;
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }

  setTimeScale(scale: number): void {
    const newScale = Math.max(1, scale);
    const oldScale = this.timeScale;

    if (
      this.activeRecord &&
      (this.activeRecord.state === 'IN_TRANSIT' ||
        this.activeRecord.state === 'PAUSED')
    ) {
      const nowMs = Date.now();
      const currentElapsed = getElapsedMs(this.activeRecord, nowMs, oldScale);
      const effectiveNow =
        this.activeRecord.state === 'PAUSED' &&
        this.activeRecord.pausedAt !== null
          ? this.activeRecord.pausedAt
          : nowMs;

      // Re-anchor startTimestamp so current progress stays identical at the new rate
      const newStart =
        effectiveNow - this.activeRecord.totalPausedMs - currentElapsed / newScale;

      this.activeRecord = {
        ...this.activeRecord,
        startTimestamp: newStart,
      };
      this.timeScale = newScale;
      void saveActiveSession($state.snapshot(this.activeRecord));
      this.postWorker({ type: 'SET_TIME_SCALE', timeScale: newScale });
      this.postWorker({
        type: 'UPDATE_RECORD',
        record: $state.snapshot(this.activeRecord),
      });
      return;
    }

    this.timeScale = newScale;
    this.postWorker({ type: 'SET_TIME_SCALE', timeScale: newScale });
  }

  async startAudioForActive(): Promise<void> {
    const running = await synthEngine.startAmbient(this.selectedMode);
    this.audioBlocked = !running && !this.muted;
  }

  async resumeBlockedAudio(): Promise<void> {
    const ok = await synthEngine.resume();
    if (ok) {
      this.audioBlocked = false;
      await synthEngine.startAmbient(this.selectedMode);
    }
  }

  toggleMute(): void {
    this.muted = !this.muted;
    synthEngine.setMuted(this.muted);
    if (!this.muted && this.audioBlocked) {
      void this.resumeBlockedAudio();
    }
  }

  setAmbientVolume(vol: number): void {
    this.ambientVolume = vol;
    synthEngine.setAmbientVolume(vol);
  }

  setChimeVolume(vol: number): void {
    this.chimeVolume = vol;
    synthEngine.setChimeVolume(vol);
  }

  toggleViewLayer(): void {
    if (this.viewLayer === 'map') this.viewLayer = 'cockpit';
    else if (this.viewLayer === 'cockpit') this.viewLayer = 'pure';
    else this.viewLayer = 'map';
  }

  async startJourney(skipBoarding = false): Promise<void> {
    const modeCfg = PHASE1_MODES[this.selectedMode];
    const nowMs = Date.now();
    const targetDurationMs = Math.max(1, this.durationMin) * 60_000;

    const record = createSessionRecord({
      id: crypto.randomUUID(),
      voyageId: this.selectedVoyageId,
      mode: this.selectedMode,
      vehicleId: modeCfg?.defaultVehicleId ?? 'default_flight',
      routeId: this.selectedRoute.id,
      tag: this.selectedTag.trim() || 'Focus',
      targetDurationMs,
      nowMs,
      skipBoarding,
    });

    this.activeRecord = record;
    this.elapsedMs = 0;
    this.remainingMs = targetDurationMs;
    this.progress = 0;

    if (skipBoarding) {
      await saveActiveSession($state.snapshot(record));
      this.postWorker({
        type: 'START',
        record: $state.snapshot(record),
        timeScale: this.timeScale,
      });
      void synthEngine.playChime('boarding');
      void this.startAudioForActive();
    }
  }

  async completeBoarding(): Promise<void> {
    if (!this.activeRecord || this.activeRecord.state !== 'BOARDING') return;
    const transit = beginTransit(this.activeRecord, Date.now());
    this.activeRecord = transit;
    await saveActiveSession($state.snapshot(transit));
    this.postWorker({
      type: 'START',
      record: $state.snapshot(transit),
      timeScale: this.timeScale,
    });
    void synthEngine.playChime('boarding');
    void this.startAudioForActive();
  }

  async togglePause(): Promise<void> {
    if (!this.activeRecord) return;
    if (this.activeRecord.state === 'IN_TRANSIT') {
      const paused = pauseSession(this.activeRecord, Date.now());
      this.activeRecord = paused;
      this.postWorker({ type: 'UPDATE_RECORD', record: $state.snapshot(paused) });
      await saveActiveSession($state.snapshot(paused));
      synthEngine.duckAmbient();
      await webAdapter.setWindowTitle('Paused · Meridian');
    } else if (this.activeRecord.state === 'PAUSED') {
      const resumed = resumeSession(this.activeRecord, Date.now());
      this.activeRecord = resumed;
      this.postWorker({ type: 'UPDATE_RECORD', record: $state.snapshot(resumed) });
      await saveActiveSession($state.snapshot(resumed));
      void this.startAudioForActive();
    }
  }

  private async handleArrival(): Promise<void> {
    if (!this.activeRecord || this.activeRecord.state !== 'IN_TRANSIT') return;
    this.postWorker({ type: 'STOP' });

    const arrived = arriveSession(this.activeRecord);
    this.activeRecord = arrived;
    this.progress = 1;
    this.remainingMs = 0;

    const session: FocusSession = {
      id: arrived.id,
      voyageId: arrived.voyageId,
      mode: arrived.mode,
      vehicleId: arrived.vehicleId,
      routeId: arrived.routeId,
      tag: arrived.tag,
      startTimestamp: arrived.startTimestamp,
      endTimestamp: Date.now(),
      targetDurationMs: arrived.targetDurationMs,
      actualDurationMs: arrived.targetDurationMs,
      distanceCoveredKm: this.selectedRoute.distanceKm,
      interruptionCount: arrived.interruptionCount,
      status: 'arrived',
    };

    await db.sessions.put(session);
    if (session.voyageId) {
      await this.advanceVoyage(
        session.voyageId,
        session.id,
        session.distanceCoveredKm,
      );
    }
    await this.awardPassportStamp();
    await clearActiveSession();
    await this.loadHistory();

    this.lastCompletedSession = session;
    synthEngine.stopAmbient();
    void synthEngine.playChime('arrival');
    await webAdapter.setWindowTitle('Arrived · Meridian');
    await webAdapter.notify(
      `Arrived: ${this.selectedRoute.destination}`,
      `${this.selectedRoute.name} (${this.durationMin}m) logged.`,
    );
  }

  private async awardPassportStamp(): Promise<void> {
    const code = this.selectedRoute.destination;
    const id = `stamp_${code}`;
    const existing = await db.stamps.get(id);
    if (existing) {
      await db.stamps.update(id, { visitCount: existing.visitCount + 1 });
    } else {
      const destWp =
        this.selectedRoute.waypoints[this.selectedRoute.waypoints.length - 1];
      await db.stamps.put({
        id,
        locationCode: code,
        locationName: destWp?.name ?? code,
        mode: this.selectedRoute.mode,
        firstVisitedAt: Date.now(),
        visitCount: 1,
      });
    }
  }

  async abortJourney(): Promise<void> {
    if (!this.activeRecord) return;
    this.postWorker({ type: 'STOP' });

    const nowMs = Date.now();
    const actualMs = getElapsedMs(this.activeRecord, nowMs, this.timeScale);
    const status = resolveAbortStatus(
      actualMs,
      this.activeRecord.targetDurationMs,
    );
    const pct = Math.min(1, actualMs / this.activeRecord.targetDurationMs);

    const session: FocusSession = {
      id: this.activeRecord.id,
      voyageId: this.activeRecord.voyageId,
      mode: this.activeRecord.mode,
      vehicleId: this.activeRecord.vehicleId,
      routeId: this.activeRecord.routeId,
      tag: this.activeRecord.tag,
      startTimestamp: this.activeRecord.startTimestamp,
      endTimestamp: nowMs,
      targetDurationMs: this.activeRecord.targetDurationMs,
      actualDurationMs: actualMs,
      distanceCoveredKm: Math.round(this.selectedRoute.distanceKm * pct),
      interruptionCount: this.activeRecord.interruptionCount,
      status,
    };

    await db.sessions.put(session);
    if (session.voyageId && status === 'diverted') {
      await this.advanceVoyage(
        session.voyageId,
        session.id,
        session.distanceCoveredKm,
      );
    }
    await clearActiveSession();
    await this.loadHistory();
    this.resetToIdle();
  }

  beginLayover(minutes: number): void {
    if (!this.activeRecord || this.activeRecord.state !== 'ARRIVED') return;
    this.activeRecord = startLayover(this.activeRecord);

    const durationMs = Math.max(1, minutes) * 60_000;
    this.layoverEndAt = Date.now() + durationMs / this.timeScale;
    this.layoverRemainingMs = durationMs;

    this.clearLayoverTimer();
    this.layoverInterval = setInterval(() => {
      const remReal = Math.max(0, this.layoverEndAt - Date.now());
      this.layoverRemainingMs = remReal * this.timeScale;
      void webAdapter.setWindowTitle(
        `${formatDurationMs(this.layoverRemainingMs)} · Layover`,
      );
      if (remReal <= 0) {
        this.clearLayoverTimer();
        void synthEngine.playChime('layover');
        void webAdapter.notify(
          'Layover Complete',
          'Ready to board your connecting leg.',
        );
      }
    }, 500);
  }

  private clearLayoverTimer(): void {
    if (this.layoverInterval !== null) {
      clearInterval(this.layoverInterval);
      this.layoverInterval = null;
    }
  }

  chainConnectingLeg(): void {
    this.clearLayoverTimer();
    const currentDest = this.selectedRoute.destination;
    if (this.selectedMode === 'flight') {
      const next =
        getCuratedFlightRoutes().find((r) => r.origin === currentDest) ??
        getRandomFlightRoute();
      this.selectedRoute = next;
    } else if (
      this.selectedMode === 'train' ||
      this.selectedMode === 'ship' ||
      this.selectedMode === 'car'
    ) {
      const list = getPolylineRoutes(this.selectedMode);
      const idx = list.findIndex((r) => r.id === this.selectedRoute.id);
      this.setRoute(list[(idx + 1) % list.length]);
    } else {
      const missions = getSpaceMissions();
      const idx = missions.findIndex((m) => m.id === this.selectedRoute.id);
      this.selectedRoute = missions[(idx + 1) % missions.length];
    }
    this.resetToIdle();
  }

  syncOriginToCurrentLocation(): void {
    if (this.selectedMode !== 'flight' || !this.continuousTravel) return;
    const loc = this.currentLocationCode;
    if (!loc || this.selectedRoute.origin === loc) return;
    const curated = getCuratedFlightRoutes().find((r) => r.origin === loc);
    if (curated) {
      this.setRoute(curated);
      return;
    }
    const reachable = getReachableAirports(
      loc,
      this.rangeMinMin,
      this.rangeMaxMin,
    );
    if (reachable.length > 0) {
      this.setRoute(reachable[0].route);
      return;
    }
    const fallbackDest = loc === 'LHR' ? 'JFK' : 'LHR';
    const built = buildFlightRoute(loc, fallbackDest);
    if (built) this.setRoute(built);
  }

  resetToIdle(): void {
    this.clearLayoverTimer();
    synthEngine.stopAmbient();
    this.audioBlocked = false;
    this.postWorker({ type: 'STOP' });
    this.activeRecord = null;
    this.lastCompletedSession = null;
    this.elapsedMs = 0;
    this.progress = 0;
    this.syncOriginToCurrentLocation();
    this.remainingMs = this.durationMin * 60_000;
    void webAdapter.setWindowTitle('Meridian');
  }

  async exportCsv(): Promise<void> {
    const routesMap = new Map<string, Route>();
    for (const r of getCuratedFlightRoutes()) routesMap.set(r.id, r);
    for (const m of getSpaceMissions()) routesMap.set(m.id, m);
    for (const t of getPolylineRoutes('train')) routesMap.set(t.id, t);
    for (const sh of getPolylineRoutes('ship')) routesMap.set(sh.id, sh);
    for (const c of getPolylineRoutes('car')) routesMap.set(c.id, c);
    for (const r of this.completedFlightRoutes) routesMap.set(r.id, r);

    const csv = exportSessionsToCsv(this.sessions, routesMap);
    await webAdapter.exportData(
      `meridian-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
  }

  async exportJson(): Promise<void> {
    const [voyages, tags, unlocked] = await Promise.all([
      db.voyages.toArray(),
      db.tags.toArray(),
      db.unlocked.toArray(),
    ]);
    const json = createJsonBackup({
      sessions: this.sessions,
      voyages,
      tags,
      stamps: this.stamps,
      unlocked,
    });
    await webAdapter.exportData(
      `meridian-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
    );
  }

  get activeSpaceMission(): SpaceMission | null {
    if (this.selectedMode !== 'space') return null;
    return (
      getSpaceMissions().find((m) => m.id === this.selectedRoute.id) ?? null
    );
  }
}

export const journey = new JourneyStore();
