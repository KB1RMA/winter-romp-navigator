/**
 * The sphere that shows how the 3D map is turned and tilted. Its equator is the land, and the top of it is up.
 *
 * Places on it are in its own units: 1 from the center to the edge, with y down as on a screen.
 */

/** The way the camera faces, in degrees from north, and how far it leans over from looking straight down. */
export type Facing = { bearing: number; pitch: number };

/** How far the map turns as the sphere is dragged. All the way around takes about a phone's width. */
const DEGREES_PER_PIXEL = 1;
const ARC_STEPS = 24;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Where a direction points on the sphere. Above zero, `depth` is the side nearest the viewer. */
export const onSphere = (
  direction: number,
  elevation: number,
  { bearing, pitch }: Facing,
) => {
  const turned = radians(direction - bearing);
  const lean = radians(pitch);
  const level = Math.cos(radians(elevation));
  const up = Math.sin(radians(elevation));
  const ahead = level * Math.cos(turned);

  return {
    x: level * Math.sin(turned),
    y: -(ahead * Math.cos(lean) + up * Math.sin(lean)),
    depth: up * Math.cos(lean) - ahead * Math.sin(lean),
  };
};

/** The near part of a line over the top of the sphere, from a direction to the one opposite, as an SVG path. */
export const arcOver = (direction: number, facing: Facing, radius: number) =>
  Array.from({ length: ARC_STEPS + 1 }, (_, step) =>
    onSphere(direction, (step * 180) / ARC_STEPS, facing),
  )
    .filter(({ depth }) => depth >= 0)
    .map(
      ({ x, y }, index) =>
        `${index === 0 ? 'M' : 'L'}${(x * radius).toFixed(2)} ${(y * radius).toFixed(2)}`,
    )
    .join(' ');

/** What the camera should do after a drag over the sphere, whose near side goes with the finger. */
export const draggedBy = (
  { bearing, pitch }: Facing,
  { x, y }: { x: number; y: number },
  maxPitch: number,
): Facing => ({
  bearing: (((bearing + x * DEGREES_PER_PIXEL) % 360) + 360) % 360,
  pitch: Math.min(Math.max(pitch - y * DEGREES_PER_PIXEL, 0), maxPitch),
});
