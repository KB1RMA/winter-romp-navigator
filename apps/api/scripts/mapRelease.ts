/** What publishing a map changes, worked out before anything is uploaded. */
import {
  type MapList,
  type MapPack,
  mapRevisionOf,
  withRevision,
} from '../../../packages/shared/src/map.ts';

export type Release = {
  /** Those to store under their own ids. */
  revisions: MapPack[];
  /** Null if the list stays as it is. */
  list: MapList | null;
  /** What replaces the map that is live. Null if it stays. */
  latest: MapPack | null;
};

/** The map the phones download now, put on the list if it went out before there was one. */
const withLive = (list: MapList, live: MapPack | null): MapList =>
  live && !list.revisions.some(({ id }) => id === live.builtAt)
    ? withRevision(list, mapRevisionOf(live), list.latest === null)
    : list;

/** `newest` is what the list calls the latest, which is not live if the last try stopped halfway. */
export const planLatest = ({
  list,
  live,
  newest,
  pack,
  name,
}: {
  list: MapList;
  live: MapPack | null;
  newest: MapPack | null;
  pack: MapPack;
  name?: string | undefined;
}): Release => {
  const named = name ? { ...pack, name } : pack;
  /** Everything but when it was made and, unless it is given a name now, what it is called. */
  const contentOf = (some: MapPack) =>
    JSON.stringify({
      ...some,
      builtAt: 0,
      name: name ? some.name : undefined,
    });
  // An unchanged map keeps its id, so nobody is told of a new one, and a rerun finishes the last try.
  const going =
    [newest, live].find(
      (known) => known !== null && contentOf(known) === contentOf(named),
    ) ?? named;
  const known = withLive(list, live);
  const next =
    known.latest === going.builtAt
      ? known
      : withRevision(known, mapRevisionOf(going), true);
  const isListed = (pack: MapPack) =>
    list.revisions.some(({ id }) => id === pack.builtAt);

  return {
    revisions: [
      ...(live && live !== going && !isListed(live) ? [live] : []),
      ...(isListed(going) ? [] : [going]),
    ],
    list: next === list ? null : next,
    latest: live?.builtAt === going.builtAt ? null : going,
  };
};

/** Offers an older map beside the latest one. */
export const planEarlier = ({
  list,
  live,
  pack,
  name,
}: {
  list: MapList;
  live: MapPack | null;
  pack: MapPack;
  name?: string | undefined;
}): Release => {
  const named = name ? { ...pack, name } : pack;
  const known = withLive(list, live);

  return {
    revisions: [...(live && known !== list ? [live] : []), named],
    list: withRevision(known, mapRevisionOf(named), false),
    latest: null,
  };
};

/**
 * Why a map may not go to production yet, or null. Its number of trails has to be typed, so that
 * nothing goes live from a slip or a script, and nobody misses that it is the wrong map.
 */
export const whyNotToProduction = (
  pack: MapPack,
  live: MapPack | null,
  confirmed: string | undefined,
) => {
  if (pack.sample) return 'The sample map never goes to production';
  const count = String(pack.trails.features.length);
  const { name } = mapRevisionOf(pack);

  return confirmed === count
    ? null
    : `Nothing is published yet. "${name}" has ${count} trails, and the live map ${
        live
          ? `("${mapRevisionOf(live).name}") has ${String(live.trails.features.length)}`
          : 'does not exist'
      }. If that is right, run this again with --confirm ${count}`;
};
