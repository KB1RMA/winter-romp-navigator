import { PALETTE } from '@romp/shared';
import type { Map } from 'maplibre-gl';
import {
  type KeyboardEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { headingLetters } from '@/model/driveView';
import {
  arcOver,
  draggedBy,
  type Facing,
  onSphere,
} from '@/model/orientationSphere';

/** The edge of the sphere, in a drawing 100 across. */
const EDGE = 47;
/** Letters sit inside the edge, where they stay readable. */
const LETTERS = 0.76;
/** Less than this is a tap with an unsteady glove, in pixels. */
const STEADY = 6;
/** What an arrow key does, in pixels of dragging. */
const KEY_STEP = 10;
const KEYS: Partial<Record<string, { x: number; y: number }>> = {
  ArrowLeft: { x: -KEY_STEP, y: 0 },
  ArrowRight: { x: KEY_STEP, y: 0 },
  ArrowUp: { x: 0, y: -KEY_STEP },
  ArrowDown: { x: 0, y: KEY_STEP },
};
const SIDES = [
  { letter: 'S', direction: 180 },
  { letter: 'W', direction: 270 },
  { letter: 'E', direction: 90 },
  // Last, so nothing covers it.
  { letter: 'N', direction: 0 },
] as const;

const useFacing = (map: Map): Facing => {
  const subscribe = (changed: () => void) => {
    const moves = map.on('move', changed);

    return () => {
      moves.unsubscribe();
    };
  };

  return {
    bearing: useSyncExternalStore(subscribe, () => map.getBearing()),
    pitch: useSyncExternalStore(subscribe, () => map.getPitch()),
  };
};

const at = (
  direction: number,
  elevation: number,
  facing: Facing,
  reach = 1,
) => {
  const { x, y, depth } = onSphere(direction, elevation, facing);

  return { x: x * EDGE * reach, y: y * EDGE * reach, near: depth > -0.01 };
};

/** Drawn in the theme's CSS variables, which the page it is on must have. */
const Drawing = ({
  facing,
  course,
  detailed,
}: {
  facing: Facing;
  course: number | null;
  /** Every letter, which only a grown sphere has room for. Otherwise just north. */
  detailed: boolean;
}) => {
  const flat = EDGE * Math.cos((facing.pitch * Math.PI) / 180);
  const top = at(0, 90, facing);
  const truck = course === null ? null : at(course, 0, facing);

  return (
    <svg
      aria-hidden
      viewBox="-50 -50 100 100"
      style={{ display: 'block', width: '100%', height: '100%' }}
    >
      <defs>
        <radialGradient id="sphere-light" cx="35%" cy="25%" r="80%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.28" />
        </radialGradient>
      </defs>
      <circle r={EDGE} fill="var(--compassFace)" />
      {/* Below the land, like the ground half of an aircraft's horizon. */}
      <path
        d={`M${-EDGE} 0 A${EDGE} ${flat} 0 0 0 ${EDGE} 0 A${EDGE} ${EDGE} 0 0 1 ${-EDGE} 0 Z`}
        fill="var(--forest)"
        fillOpacity="0.55"
      />
      <ellipse
        rx={EDGE}
        ry={flat}
        fill="var(--forest)"
        fillOpacity="0.16"
        stroke="var(--accent)"
        strokeWidth="1.5"
      />
      {SIDES.map(({ letter, direction }) => {
        const end = at(direction, 0, facing);

        return (
          <line
            key={letter}
            x2={end.x}
            y2={end.y}
            stroke={letter === 'N' ? 'var(--dangerText)' : 'var(--muted)'}
            strokeWidth={letter === 'N' ? 3.5 : 1.5}
          />
        );
      })}
      {[0, 90].map((direction) => (
        <path
          key={direction}
          d={arcOver(direction, facing, EDGE)}
          fill="none"
          stroke="var(--muted)"
          strokeOpacity="0.45"
        />
      ))}
      <line
        x2={top.x}
        y2={top.y}
        stroke="var(--text)"
        strokeWidth="2"
        strokeDasharray="3 2"
      />
      <circle cx={top.x} cy={top.y} r="3.5" fill="var(--text)" />
      {truck ? (
        <circle
          cx={truck.x}
          cy={truck.y}
          r="6"
          fill={PALETTE.orange.light}
          stroke="#fff"
          strokeWidth="2"
        />
      ) : null}
      {SIDES.filter(({ letter }) => detailed || letter === 'N').map(
        ({ letter, direction }) => {
          const { x, y, near } = at(direction, 0, facing, LETTERS);
          const north = letter === 'N';

          return (
            <text
              key={letter}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={north ? (detailed ? 20 : 28) : 14}
              fontWeight="800"
              fontFamily="system-ui, sans-serif"
              fill={north ? 'var(--dangerText)' : 'var(--text)'}
              fillOpacity={near || north ? 1 : 0.65}
              stroke="var(--card)"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {letter}
            </text>
          );
        },
      )}
      <circle
        r={EDGE}
        fill="url(#sphere-light)"
        stroke="var(--accent)"
        strokeOpacity="0.6"
      />
    </svg>
  );
};

type Props = {
  map: Map;
  /** Across, in pixels, while nobody uses it: small, since the map matters more. */
  size: number;
  /** Across while it is pointed at, touched or reached with the keyboard. */
  grownSize: number;
  /** Where the truck is heading, or null when that is not known now. */
  course?: number | null;
  /** What else there is to know about the truck, for screen readers. */
  status?: string;
  /** Whether the camera follows a truck, so that the way it faces is not from looking around. */
  following?: boolean;
  /** What a tap does while following or with north at the top. Otherwise, or without this, it puts north there. */
  press?: { hint: string; act: () => void };
  /** A drag or an arrow key is about to move the camera. Called for every move. */
  onTake?: () => void;
  /** That is over. */
  onRelease?: () => void;
};

/**
 * Shows which way the 3D map is turned and tilted, and changes both when dragged, for anyone without two fingers on
 * the map. The land is its equator, the dashed line points up, and the orange dot is the truck's heading.
 * Drawn here for the web map and the phones' 3D view alike.
 */
export const OrientationSphere = ({
  map,
  size,
  grownSize,
  course = null,
  status,
  following = false,
  press,
  onTake,
  onRelease,
}: Props) => {
  const facing = useFacing(map);
  /** Under a mouse or finger. A drag that leaves the sphere still counts until it ends. */
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const grown = pointed || focused;
  const across = grown ? grownSize : size;
  const dragRef = useRef<{
    pointer: number;
    x: number;
    y: number;
    from: Facing;
    moved: boolean;
  } | null>(null);
  /** The click that ends a drag is not a tap. */
  const draggedRef = useRef(false);

  const turn = (from: Facing, by: { x: number; y: number }) => {
    map.jumpTo(draggedBy(from, by, map.getMaxPitch()));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const by = KEYS[event.key];
    if (!by) return;
    event.preventDefault();
    onTake?.();
    turn(facing, by);
    onRelease?.();
  };

  // After looking around, a tap first puts north back.
  const own =
    press && (following || Math.abs(facing.bearing) < 1) ? press : null;

  const tapped = () => {
    if (own) own.act();
    else map.easeTo({ bearing: 0, duration: 400 });
  };

  const letters = headingLetters(facing.bearing, true) ?? '';

  return (
    <div
      style={{
        position: 'relative',
        width: across,
        height: across,
        transition: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'none'
          : 'width 150ms ease-out, height 150ms ease-out',
        borderRadius: '50%',
        boxShadow: '0 1px 8px rgb(0 0 0 / 30%)',
      }}
    >
      <Drawing facing={facing} course={course} detailed={grown} />
      {/* Over the drawing, not around it: its letters are not the button's name. */}
      <button
        type="button"
        aria-label={`${status ? `${status} ` : ''}Map facing ${letters}, tilted ${Math.round(facing.pitch)} degrees. Drag or use the arrow keys to turn it. ${own?.hint ?? 'Press to put north at the top.'}`}
        title="Drag to turn and tilt the map"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          padding: 0,
          border: 0,
          borderRadius: '50%',
          background: 'none',
          cursor: 'grab',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
          WebkitTapHighlightColor: 'transparent',
        }}
        onKeyDown={onKeyDown}
        onFocus={({ currentTarget }) => {
          // A tap focuses it too, and must not leave it grown.
          setFocused(currentTarget.matches(':focus-visible'));
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onPointerEnter={() => {
          setPointed(true);
        }}
        onPointerLeave={({ pointerId }) => {
          // A second finger that lifts must not shrink it under the first.
          if (dragRef.current && dragRef.current.pointer !== pointerId) return;
          setPointed(false);
        }}
        onPointerDown={({
          button,
          clientX,
          clientY,
          currentTarget,
          pointerId,
        }) => {
          // A second finger must not take over from the first.
          if (button !== 0 || dragRef.current) return;
          currentTarget.setPointerCapture(pointerId);
          draggedRef.current = false;
          dragRef.current = {
            pointer: pointerId,
            x: clientX,
            y: clientY,
            from: facing,
            moved: false,
          };
        }}
        onPointerMove={({ clientX, clientY, pointerId }) => {
          const drag = dragRef.current;
          if (drag?.pointer !== pointerId) return;
          const by = { x: clientX - drag.x, y: clientY - drag.y };

          if (!drag.moved) {
            if (Math.hypot(by.x, by.y) < STEADY) return;
            dragRef.current = { ...drag, moved: true };
            draggedRef.current = true;
          }

          onTake?.();
          turn(drag.from, by);
        }}
        onLostPointerCapture={({ pointerId }) => {
          const drag = dragRef.current;
          if (drag?.pointer !== pointerId) return;
          dragRef.current = null;
          if (drag.moved) onRelease?.();
        }}
        onClick={({ detail }) => {
          // A key press has no detail, and always counts.
          if (detail === 0 || !draggedRef.current) tapped();
        }}
      />
    </div>
  );
};
