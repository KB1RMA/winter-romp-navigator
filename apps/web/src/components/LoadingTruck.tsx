import {
  LOADING_LINES,
  TRUCK_BODY,
  TRUCK_BOX,
  TRUCK_GLASS,
  WHEEL,
  WHEEL_SPOKES,
} from '@/model/loadingTruck';
import styles from './LoadingTruck.module.css';

/** The phone app's truck, bouncing along. */
export const LoadingTruck = () => (
  <div className={styles.loading}>
    <svg
      className={styles.truck}
      viewBox={`0 0 ${String(TRUCK_BOX.width)} ${String(TRUCK_BOX.height)}`}
      aria-hidden="true"
    >
      <g className={styles.body}>
        {TRUCK_BODY.map((d) => (
          <path key={d} d={d} />
        ))}
        <path className={styles.glass} d={TRUCK_GLASS} />
      </g>
      {WHEEL.centers.map((x) => (
        <g
          key={x}
          className={styles.wheel}
          style={{ transformOrigin: `${String(x)}px ${String(WHEEL.y)}px` }}
        >
          <circle cx={x} cy={WHEEL.y} r={WHEEL.radius} />
          <path
            className={styles.glass}
            transform={`translate(${String(x)} ${String(WHEEL.y)})`}
            d={WHEEL_SPOKES}
          />
        </g>
      ))}
    </svg>
    <div className={styles.lines} aria-hidden="true">
      {LOADING_LINES.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </div>
  </div>
);
