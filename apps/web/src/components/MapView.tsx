import 'maplibre-gl/dist/maplibre-gl.css';
import { CatchBoundary, useNavigate, useParams } from '@tanstack/react-router';
import { Suspense, use, useRef, useState } from 'react';
import type { ReliefFile } from '@/model/reliefScene';
import { groundFile, loadFile, loadMapFiles } from '../mapFiles';
import { useMap } from '../useMap';
import { useViewState } from '../viewState';
import { MapFailed } from './Failed';
import { MapSkeleton } from './Skeletons';

/** Shows its fallback until a newly chosen ground picture has arrived. */
const Arrived = ({ file }: { file: ReliefFile }) => {
  use(loadFile(file));

  return null;
};

/**
 * The map, which stays mounted while the views over it change. What it shows comes from the address.
 * Its own chunk, so the buttons appear before the map engine and trail data arrive.
 */
export const MapView = () => {
  const { layers, hillScale, marks, fits } = useViewState();
  // Suspends until the files are here, so the map starts only once.
  use(loadMapFiles(layers));
  const containerRef = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { trailId } = useParams({ strict: false });
  const navigate = useNavigate();

  const ready = useMap(
    containerRef,
    {
      layers,
      threeD: Boolean(layers.threeD),
      hillScale,
      fits,
      trailId: trailId ?? null,
      marks,
    },
    {
      onTrail: (id) => {
        void navigate(
          id
            ? { to: '/trails/$trailId', params: { trailId: id } }
            : { to: '/' },
        );
      },
      onProblem: setProblem,
    },
  );

  return (
    <>
      <div ref={containerRef} className="frame" />
      {problem ? (
        <p
          className="notice"
          role="alert"
        >{`The map could not start. ${problem}`}</p>
      ) : ready ? (
        // Its own boundary, so the map stays up when only the new picture is missing.
        <CatchBoundary
          getResetKey={() => groundFile(layers)}
          errorComponent={MapFailed}
        >
          <Suspense
            fallback={
              <p className="notice" role="status">
                Loading the picture
              </p>
            }
          >
            <Arrived file={groundFile(layers)} />
          </Suspense>
        </CatchBoundary>
      ) : (
        <MapSkeleton />
      )}
    </>
  );
};
