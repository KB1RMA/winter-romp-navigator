import glyphsLatin from '../../mobile/assets/glyphs/0-255.pbf?url';
import glyphsPunctuation from '../../mobile/assets/glyphs/8192-8447.pbf?url';
import photo2011 from '../../mobile/assets/map/aerial-2011.jpg?url';
import photo2015 from '../../mobile/assets/map/aerial-2015.jpg?url';
import photo2018 from '../../mobile/assets/map/aerial-2018.jpg?url';
import photo2023 from '../../mobile/assets/map/aerial-2023.jpg?url';
import photoWide from '../../mobile/assets/map/aerial-wide.jpg?url';
import photo2021 from '../../mobile/assets/map/aerial.jpg?url';
import heights from '../../mobile/assets/map/heights.bin?url';
import worker from '../../mobile/assets/map/maplibre-worker.bin?url';
import oneWay from '../../mobile/assets/map/one-way.png?url';
import terrain from '../../mobile/assets/map/relief.jpg?url';
import type { ReliefFile } from '@/model/reliefScene';
import { loadMap } from './mapData';

const urls: Record<Exclude<ReliefFile, 'map'>, string> = {
  heights,
  worker,
  terrain,
  'photo-2023': photo2023,
  'photo-2021': photo2021,
  'photo-2018': photo2018,
  'photo-2015': photo2015,
  'photo-2011': photo2011,
  'photo-wide': photoWide,
  'one-way': oneWay,
  'glyphs/0-255': glyphsLatin,
  'glyphs/8192-8447': glyphsPunctuation,
};

/** A file for the 3D engine, as it is: turning a photo into text and back, as the phone app must, is slow. */
export const readFile = async (
  name: ReliefFile,
): Promise<Uint8Array<ArrayBuffer>> => {
  if (name === 'map')
    return new TextEncoder().encode(JSON.stringify((await loadMap()).pack));
  // The engine asks for every letter range a label needs, and only two are bundled.
  if (!Object.hasOwn(urls, name)) return new Uint8Array();
  const response = await fetch(urls[name]);
  if (!response.ok)
    throw new Error(
      response.status === 403
        ? 'Your sign-in ran out. Reload the page.'
        : 'A map file could not be loaded',
    );

  return new Uint8Array(await response.arrayBuffer());
};
