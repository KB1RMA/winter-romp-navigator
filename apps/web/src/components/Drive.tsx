import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { keepScreenOn } from '../screenLock';
import { useDrive } from '../useDrive';
import { type DriveCamera, useViewState } from '../viewState';
import styles from './Drive.module.css';
import { NextCard, NowCard } from './DriveCards';
import { Icon } from './Icon';
import { LayerPanel } from './LayerPanel';
import { Button } from './ui';

const START: DriveCamera = {
  mode: 'following',
  northUp: false,
  zoomBy: 0,
  pitchBy: 0,
};

/** This device on the trails: where it is, what trail that is, and what is coming up. */
export const Drive = () => {
  const { fix, course, where, ahead, current, problem, away } = useDrive();
  const { layers, hillScale, changeLayers, changeHills, showAll, showDrive } =
    useViewState();
  const navigate = useNavigate();
  const [camera, setCamera] = useState(START);
  const [choosing, setChoosing] = useState(false);
  const following = camera.mode === 'following';

  useEffect(keepScreenOn, []);

  const onLook = useCallback(() => {
    setCamera((before) => ({ ...before, mode: 'looking' }));
  }, []);
  const onAdjust = useCallback((zoomBy: number, pitchBy: number) => {
    setCamera((before) => ({ ...before, zoomBy, pitchBy }));
  }, []);

  const lon = fix?.lon;
  const lat = fix?.lat;
  const trailId = where.status === 'on' ? where.trailId : null;

  useEffect(() => {
    showDrive({
      truck:
        lon === undefined || lat === undefined
          ? null
          : { lon, lat, course, current },
      trailId,
      // Far away there is no ground to follow it over.
      camera: away ? { ...camera, mode: 'area' } : camera,
      onLook,
      onAdjust,
    });

    return () => {
      showDrive(null);
    };
  }, [
    showDrive,
    lon,
    lat,
    course,
    current,
    trailId,
    away,
    camera,
    onLook,
    onAdjust,
  ]);

  const restore = () => {
    setCamera(({ northUp }) => ({ ...START, northUp }));
  };

  const moved =
    camera.mode === 'looking' ||
    (following && (camera.zoomBy !== 0 || camera.pitchBy !== 0));

  return (
    <section className={styles.drive} aria-label="Driving view">
      <div className={styles.cards}>
        <NowCard where={where} ahead={ahead} problem={problem} away={away} />
        <NextCard ahead={ahead} />
      </div>
      <div className={styles.middle}>
        {choosing ? (
          <LayerPanel
            layers={layers}
            hillScale={hillScale}
            onLayers={changeLayers}
            onHills={changeHills}
          />
        ) : moved && fix && !away ? (
          <Button className={styles.back} onClick={restore}>
            <Icon name="navigate" />
            Back to my truck
          </Button>
        ) : null}
      </div>
      <div className={styles.tools}>
        <Button
          look="round"
          aria-label="Map layers and 3D view"
          aria-pressed={choosing}
          onClick={() => {
            setChoosing(!choosing);
          }}
        >
          <Icon name="layers" />
        </Button>
        <Button
          look="round"
          aria-label="North up"
          aria-pressed={camera.northUp}
          onClick={() => {
            setCamera({
              ...camera,
              mode: 'following',
              northUp: !camera.northUp,
              pitchBy: 0,
            });
          }}
        >
          <Icon name="north" />
        </Button>
        {camera.mode === 'area' ? (
          <Button look="round" aria-label="Follow my truck" onClick={restore}>
            <Icon name="navigate" />
          </Button>
        ) : (
          <Button
            look="round"
            aria-label="Show all trails"
            onClick={() => {
              setCamera({ ...camera, mode: 'area' });
              showAll();
            }}
          >
            <Icon name="area" />
          </Button>
        )}
        <Button
          look="round"
          aria-label="Close the driving view"
          onClick={() => {
            void navigate({ to: '/' });
          }}
        >
          <Icon name="close" />
        </Button>
      </div>
    </section>
  );
};
