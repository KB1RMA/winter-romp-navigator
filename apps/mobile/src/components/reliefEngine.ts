import type { MapPack } from '@romp/shared';
import {
  addProtocol,
  type GetResourceResponse,
  Map as ReliefMap,
  setWorkerUrl,
} from 'maplibre-gl';
import heights from '@/data/heights.json';
import { toBytes } from '@/model/base64';
import {
  heightReader,
  heightTile,
  type HeightHeader,
  unpackHeights,
} from '@/model/heightGrid';
import { toMapData } from '@/model/mapData';
import type { MapLayers } from '@/model/mapLayers';
import type { ReliefFile } from '@/model/reliefScene';
import { LOCAL, reliefStyle } from '@/model/reliefStyle';
import { aerialCorners, photoBounds } from '@/model/trailMap';

/**
 * Hands over a bundled file. From the app it is base64 text, the only form that crosses to a web view. The web map
 * hands over the bytes themselves.
 */
export type ReadFile = (
  file: ReliefFile,
) => Promise<string | Uint8Array<ArrayBuffer>>;

const bytesOf = (file: string | Uint8Array<ArrayBuffer>) =>
  typeof file === 'string' ? toBytes(file) : file;

const TILE_SIZE = 512;
/** Steeper than this and the ground right ahead hides everything behind it. */
const MAX_PITCH = 78;

const inflate = async (bytes: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(
    await new Response(
      new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream('deflate')),
    ).arrayBuffer(),
  );

/** Answers everything the map asks for from the app's own files. */
const serve =
  (readFile: ReadFile, heightAt: ReturnType<typeof heightReader>) =>
  async (
    path: string,
  ): Promise<GetResourceResponse<ArrayBuffer | ImageBitmap>['data']> => {
    const [kind, ...rest] = path.split('/');

    if (kind === 'heights') {
      const [z = 0, x = 0, y = 0] = rest.map(Number);
      const pixels = heightTile(heightAt, { z, x, y, size: TILE_SIZE });

      return createImageBitmap(new ImageData(pixels, TILE_SIZE, TILE_SIZE), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      });
    }

    // One font is bundled, so its name does not matter.
    const name = rest.at(-1) ?? '';
    const file = (kind === 'glyphs' ? `glyphs/${name}` : name) as ReliefFile;

    return bytesOf(await readFile(file)).buffer;
  };

/** The downloaded map, read here rather than handed over as a prop, which would copy it at every change. */
const readMapData = async (readFile: ReadFile) => {
  const text = new TextDecoder().decode(bytesOf(await readFile('map')));

  return toMapData(text ? (JSON.parse(text) as MapPack) : null, photoBounds);
};

/** Starts the 3D map with nothing but what is on the device. */
export const startRelief = async (
  container: HTMLElement,
  readFile: ReadFile,
  {
    layers,
    hillScale,
    tablet = false,
  }: { layers: MapLayers; hillScale: number; tablet?: boolean },
) => {
  const [worker, packed, mapData] = await Promise.all([
    readFile('worker').then(bytesOf),
    readFile('heights').then(bytesOf),
    readMapData(readFile),
  ]);
  setWorkerUrl(
    URL.createObjectURL(new Blob([worker], { type: 'text/javascript' })),
  );
  const heightAt = heightReader(
    unpackHeights(await inflate(packed), heights satisfies HeightHeader),
  );
  const answer = serve(readFile, heightAt);
  addProtocol(LOCAL, async ({ url }) => ({
    data: await answer(url.slice(`${LOCAL}://`.length)),
  }));

  const [northwest, , southeast] = aerialCorners.wide;
  const map = new ReliefMap({
    container,
    style: reliefStyle(mapData, layers, hillScale, tablet),
    // Where to look until there is a position to follow.
    bounds: mapData.trailBounds,
    attributionControl: false,
    maxPitch: MAX_PITCH,
    minZoom: 12,
    maxZoom: 19,
    maxBounds: [
      [northwest[0], southeast[1]],
      [southeast[0], northwest[1]],
    ],
    // Sharper than this cannot be seen from the driver's seat, and costs four times the drawing on a phone.
    pixelRatio: Math.min(devicePixelRatio, 2),
    fadeDuration: 0,
    refreshExpiredTiles: false,
    renderWorldCopies: false,
  });
  map.setMissingStyleImageResolver(async (id) => {
    const { data } = await map.loadImage(`${LOCAL}://image/${id}`);
    // Several tiles can ask for the same one at once.
    if (!map.hasImage(id)) map.addImage(id, data);
  });
  await new Promise<void>((resolve, reject) => {
    map.once('load', () => {
      resolve();
    });
    map.on('error', (event) => {
      // One missing tile leaves a gap. Anything else means there is no map.
      if ('sourceId' in event) console.warn(event.error);
      else reject(new Error(event.error.message));
    });
  });

  return { map, mapData };
};
