import type { HillScale } from './reliefScene';
import type { TrailStyle } from './trailStyle';

/**
 * The aerial photos, newest first. `feet` is how much ground one dot covers as bundled, so smaller is sharper.
 * All are summer photos except 2023, taken in November with most leaves down.
 */
export const photoYears = [
  { year: '2023', feet: 1 },
  { year: '2021', feet: 2.4 },
  { year: '2018', feet: 2.4 },
  { year: '2015', feet: 3.3 },
  { year: '2011', feet: 3.3 },
] as const;
export type PhotoYear = (typeof photoYears)[number]['year'];

/** The only year with tiles, which show more than its picture does. */
export const SHARP_YEAR: PhotoYear = '2023';

/** What the map draws. Remembered between launches, and shared by every map screen. */
export type MapLayers = {
  /** `terrain` is shaded relief from lidar, which shows the ground under the trees. */
  ground: 'terrain' | 'photo';
  /** Missing in settings saved before there was a choice. */
  photoYear?: PhotoYear;
  trails: boolean;
  contours: boolean;
  water: boolean;
  /** Where other groups are. Missing until someone changes it. Read it through `showsGroups`. */
  groups?: boolean;
  /** The drone picture of the clearing. Missing until someone changes it. Read it through `showsCloseUp`. */
  closeUp?: boolean;
  /** The land as a surface instead of flat. Missing in settings saved before the two shared a screen. */
  threeD?: boolean;
  /** How many times taller than real the 3D hills are drawn. Missing until someone changes it. */
  hillScale?: HillScale;
  /** How trails are drawn. Missing until someone changes it. Read it through `resolveTrailStyle`. */
  trailStyle?: TrailStyle;
};

export const photoYearOf = ({ photoYear }: MapLayers): PhotoYear =>
  photoYear ?? SHARP_YEAR;

/** Never hides your own group. */
export const showsGroups = ({ groups }: Pick<MapLayers, 'groups'>) =>
  groups !== false;

/** It belongs to the photo, so shaded relief never shows it. */
export const showsCloseUp = ({
  ground,
  closeUp,
}: Pick<MapLayers, 'ground' | 'closeUp'>) =>
  ground === 'photo' && closeUp !== false;

/** The close-up shows 5 cm, far more than the aerial photo, so there is reason to go closer. */
export const CLOSE_UP_ZOOM = 21;

/** Says how old the close-up is, so that nobody looks for the trucks in it. `taken` is YYYY-MM-DD. */
export const closeUpNote = (taken: string) =>
  `${new Date(`${taken}T12:00`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })}. The trucks have left.`;

export const defaultLayers: MapLayers = {
  ground: 'photo',
  trails: true,
  contours: false,
  water: true,
};
