import type { MapRevision } from '@romp/shared';

/** Which of the maps on this device to show. Each is known by its id, and a higher id is newer. */
export type MapChoice = {
  /** The one they picked, or null to always have the latest. */
  chosen: number | null;
  /** The latest there is, as far as this device has heard. */
  latest: number | null;
  /** Those on this device. */
  saved: MapRevision[];
};

const has = (saved: readonly MapRevision[], id: number | null) =>
  saved.some((revision) => revision.id === id);

const newest = (saved: readonly MapRevision[]) =>
  saved.length > 0 ? Math.max(...saved.map(({ id }) => id)) : null;

/** What they picked, else the latest, else the newest there is. */
export const mapToShow = ({ chosen, latest, saved }: MapChoice) =>
  [chosen, latest].find((id) => id !== null && has(saved, id)) ?? newest(saved);

/** Whether the map shown is not the latest one, which must be said wherever people drive by it. */
export const isOldMap = (choice: MapChoice) => {
  const shown = mapToShow(choice);

  return shown !== null && choice.latest !== null && shown !== choice.latest;
};

/** Picking the latest means staying with the latest, also when the next one comes out. */
export const choose = (
  id: number,
  latest: number | null,
): MapChoice['chosen'] => (id === latest ? null : id);

/** The latest map stays, since it would only be downloaded again. So does the only one. */
export const mayRemove = (
  id: number,
  { latest, saved }: Pick<MapChoice, 'latest' | 'saved'>,
) => has(saved, id) && saved.length > 1 && id !== latest;

/** What they know of once a map arrives. The first is no news: they asked for it. */
export const knownBefore = (
  known: number | null,
  saved: readonly MapRevision[],
  arriving: number,
) => known ?? newest(saved) ?? arriving;

/** A newly arrived map to tell them about. Going back to an older one is not news. */
export const mapToAnnounce = ({
  latest,
  saved,
  known,
}: Pick<MapChoice, 'latest' | 'saved'> & { known: number | null }) =>
  latest !== null && known !== null && latest > known && has(saved, latest)
    ? latest
    : null;

/** Every map there is, newest first, whether or not it is on this device yet. */
export const allMaps = (
  { latest, saved }: MapChoice,
  offered: readonly MapRevision[],
) =>
  [...saved, ...offered.filter(({ id }) => !has(saved, id))]
    .sort((a, b) => b.id - a.id)
    .map((revision) => ({
      ...revision,
      isLatest: revision.id === latest,
      isSaved: has(saved, revision.id),
    }));

/** When a map was made, which tells two of the same name apart. */
export const mapDate = (id: number) =>
  new Date(id).toLocaleDateString([], { dateStyle: 'medium' });
