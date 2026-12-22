import type { LngLat } from './geo.ts';

export type TrackPoint = {
  lon: number;
  lat: number;
  ele: number | null;
  at: number | null;
};
export type GpxTrack = {
  name: string;
  oneWay: boolean;
  difficulty: string | null;
  notes: string;
  color?: string;
  points: TrackPoint[];
};
export type GpxPlace = { name: string; notes: string; coordinates: LngLat };

const XML_ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};
const escapeXml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) => XML_ENTITIES[character] ?? character,
  );

/** Writes annotations the way scripts/trails.mjs reads them, so exports round-trip into the map. */
export const describeTrack = ({
  oneWay,
  difficulty,
  notes,
}: Pick<GpxTrack, 'oneWay' | 'difficulty' | 'notes'>) => {
  const saysOneWay = /\bone[\s-]?way\b/i.test(notes);
  const saysDifficulty = /\b(easy|moderate|hard)\b/i.test(notes);

  return [
    oneWay && !saysOneWay && 'one-way',
    !saysDifficulty && difficulty,
    notes,
  ]
    .filter(Boolean)
    .join(', ');
};

const pointXml = ({ lat, lon, ele, at }: TrackPoint) =>
  `<trkpt lat="${lat}" lon="${lon}">${ele === null ? '' : `<ele>${ele.toFixed(1)}</ele>`}${
    at === null ? '' : `<time>${new Date(at).toISOString()}</time>`
  }</trkpt>`;

const trackXml = (track: GpxTrack) =>
  `<trk><name>${escapeXml(track.name)}</name><desc>${escapeXml(describeTrack(track))}</desc>${
    track.color
      ? `<extensions><line xmlns="http://www.topografix.com/GPX/gpx_style/0/2"><color>${track.color.replace('#', '')}</color></line></extensions>`
      : ''
  }<trkseg>${track.points.map(pointXml).join('')}</trkseg></trk>`;

const placeXml = ({ name, notes, coordinates: [lon, lat] }: GpxPlace) =>
  `<wpt lat="${lat}" lon="${lon}"><name>${escapeXml(name)}</name><desc>${escapeXml(notes)}</desc></wpt>`;

export const toGpx = (tracks: GpxTrack[], places: GpxPlace[] = []) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Romp Navigator">',
    ...places.map(placeXml),
    ...tracks.map(trackXml),
    '</gpx>',
  ].join('\n');
