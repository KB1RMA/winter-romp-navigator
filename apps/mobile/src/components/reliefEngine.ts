import {
  addProtocol,
  type GetResourceResponse,
  Map as ReliefMap,
  setWorkerUrl,
} from 'maplibre-gl';
import heights from '@/data/heights.json';
import {
  heightReader,
  heightTile,
  type HeightHeader,
  unpackHeights,
} from '@/model/heightGrid';
import type { MapLayers } from '@/model/mapLayers';
import type { ReliefFile } from '@/model/reliefScene';
import { LOCAL, reliefStyle } from '@/model/reliefStyle';
import { aerialCorners, trailBounds } from '@/model/trailMap';

/** Hands over a bundled file as base64 text, the only form that crosses from the app to a web view. */
export type ReadFile = (file: ReliefFile) => Promise<string>;

const TILE_SIZE = 512;
/** Steeper than this and the ground right ahead hides everything behind it. */
const MAX_PITCH = 78;

const toBytes = (base64: string) =>
  Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));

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

    return toBytes(await readFile(file)).buffer;
  };

/** Starts the 3D map with nothing but bundled files. */
export const startRelief = async (
  container: HTMLElement,
  readFile: ReadFile,
  {
    layers,
    hillScale,
    tablet = false,
  }: { layers: MapLayers; hillScale: number; tablet?: boolean },
) => {
  const [worker, packed] = await Promise.all([
    readFile('worker').then(toBytes),
    readFile('heights').then(toBytes),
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
    style: reliefStyle(layers, hillScale, tablet),
    // Where to look until there is a position to follow.
    bounds: trailBounds,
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

  return map;
};
