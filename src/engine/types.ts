export type TransportMode = 'car' | 'train' | 'flight' | 'ship' | 'space';

export type JourneyState =
  | 'IDLE'
  | 'BOARDING'
  | 'IN_TRANSIT'
  | 'PAUSED'
  | 'ARRIVED'
  | 'LAYOVER'
  | 'ABORTED';

export interface Waypoint {
  lat: number;
  lon: number;
  name?: string;
}

export interface Route {
  id: string;
  mode: TransportMode;
  name: string;
  origin: string;
  destination: string;
  distanceKm: number;
  geometryType: 'great_circle' | 'polyline' | 'orbital';
  waypoints: Waypoint[];
  suggestedDurationMin: number;
}

export interface FocusSession {
  id: string;
  voyageId?: string;
  mode: TransportMode;
  vehicleId: string;
  routeId: string;
  tag: string;
  startTimestamp: number;
  endTimestamp: number;
  targetDurationMs: number;
  actualDurationMs: number;
  distanceCoveredKm: number;
  interruptionCount: number;
  status: 'arrived' | 'aborted' | 'diverted';
  notes?: string;
}

export interface ActiveSessionRecord {
  id: string;
  voyageId?: string;
  mode: TransportMode;
  vehicleId: string;
  routeId: string;
  tag: string;
  startTimestamp: number;
  targetDurationMs: number;
  pausedAt: number | null;
  totalPausedMs: number;
  interruptionCount: number;
  state: JourneyState;
}

export interface Voyage {
  id: string;
  title: string;
  callsign: string;
  tagColor: string;
  mode: TransportMode;
  routeId: string;
  totalDistanceKm: number;
  completedDistanceKm: number;
  sessionIds: string[];
  status: 'active' | 'completed';
}

export interface Vehicle {
  id: string;
  name: string;
  mode: TransportMode;
  speedMultiplier: number;
  svgIcon: string;
  isFictional?: boolean;
}

export interface TagConfig {
  id: string;
  name: string;
  color: string;
  mnemosyneParentTag?: string;
}

export interface PassportStamp {
  id: string;
  locationCode: string;
  locationName: string;
  mode: TransportMode;
  firstVisitedAt: number;
  visitCount: number;
}

export interface UnlockedItem {
  id: string;
  type: 'theme' | 'route' | 'audio' | 'badge';
  unlockedAt: number;
}

export interface UserStats {
  totalFocusMs: number;
  totalDistanceKm: number;
  hoursByMode: Record<TransportMode, number>;
  hoursByTag: Record<string, number>;
}
