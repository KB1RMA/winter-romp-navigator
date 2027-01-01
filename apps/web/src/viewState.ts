import { createContext, use } from 'react';
import type { LngLat } from '@/model/geo';
import type { MapLayers } from '@/model/mapLayers';
import type { HillScale, ReliefTruck } from '@/model/reliefScene';

/** Where a truck or group is. It always says how old that is. */
export type Mark = {
  id: string;
  lat: number;
  lon: number;
  label: string;
  tone: 'live' | 'old' | 'simulated';
  /** Drawn with a dashed edge: it may be on another trail. Its label says how far off it can be. */
  rough?: boolean;
};

/** What the map shows in the driving view, and how fingers changed it. */
export type DriveCamera = {
  mode: 'following' | 'looking' | 'area';
  /** North at the top, instead of the way the truck points. */
  northUp: boolean;
  /** How far someone has pinched and tilted away from the start. */
  zoomBy: number;
  pitchBy: number;
};

/** What the driving view puts on the map. */
export type DriveOnMap = {
  /** Null until the first position. */
  truck: ReliefTruck | null;
  /** The trail it is on, outlined. */
  trailId: string | null;
  camera: DriveCamera;
  onLook: () => void;
  onAdjust: (zoomBy: number, pitchBy: number) => void;
};

/** Off until someone asks. `finding` until there is a position good enough to go to. */
export type Locating = 'off' | 'finding' | 'on';

/** How the map is drawn, and what the views put on it. Not part of the address. */
export type ViewState = {
  marks: Mark[];
  showMarks: (marks: Mark[]) => void;
  /** Null unless the driving view is open. */
  drive: DriveOnMap | null;
  showDrive: (drive: DriveOnMap | null) => void;
  locating: Locating;
  /** Starts or stops showing this device on the map outside the driving view. */
  toggleLocating: () => void;
  /** This device, or null while it is not shown. */
  me: ReliefTruck | null;
  showMe: (me: ReliefTruck | null) => void;
  /** Where the map went when it found this device. A new one each time, so it goes there again. */
  foundAt: LngLat | null;
  foundMe: (at: LngLat) => void;
  layers: MapLayers;
  hillScale: HillScale;
  changeLayers: (changes: Partial<MapLayers>) => void;
  changeHills: (scale: HillScale) => void;
  /** Counts presses of "Show all trails", so each one moves the map again. */
  fits: number;
  showAll: () => void;
};

export const ViewStateContext = createContext<ViewState | null>(null);

export const useViewState = () => {
  const state = use(ViewStateContext);
  if (!state) throw new Error('No map view state');

  return state;
};
