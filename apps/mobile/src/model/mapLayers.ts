/** What the map draws. Remembered between launches, and shared by every map screen. */
export type MapLayers = {
  /** `terrain` is shaded relief from lidar, which shows the ground under the trees. */
  ground: 'terrain' | 'photo';
  trails: boolean;
  contours: boolean;
  water: boolean;
};

export const defaultLayers: MapLayers = {
  ground: 'terrain',
  trails: true,
  contours: false,
  water: true,
};
