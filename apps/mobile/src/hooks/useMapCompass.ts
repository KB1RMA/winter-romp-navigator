import type {
  CameraRef,
  ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { type RefObject, useState } from 'react';
import { Animated, type NativeSyntheticEvent } from 'react-native';
import { findMe } from '@/actions/locationActions';
import { useAppState } from '@/hooks/useAppState';
import { useHeading } from '@/hooks/useHeading';
import { angleOnScreen, type MapUp } from '@/model/driveView';

const ZOOM_MS = 500;

/** Following the truck and the compass, the same on every flat map outside the driving view. */
export const useMapCompass = (cameraRef: RefObject<CameraRef | null>) => {
  const { mapUp } = useAppState();
  const [permission] = Location.useForegroundPermissions();
  const [located, setLocated] = useState(false);
  const [following, setFollowing] = useState(false);
  /** Where north is on the screen, in degrees. */
  const [north] = useState(() => new Animated.Value(0));
  /** How far the camera leans over the land, in degrees. */
  const [tilt] = useState(() => new Animated.Value(0));
  const showUser = located || Boolean(permission?.granted);
  const { fix, where, course, current } = useHeading(showUser);

  const follow = async (up: MapUp = mapUp) => {
    const center = await findMe();
    setLocated(true);
    cameraRef.current?.easeTo({
      center,
      zoom: 16.5,
      ...(up === 'north' ? { bearing: 0 } : {}),
      duration: ZOOM_MS,
    });
    // Following takes over the camera, so it would cut the zoom short.
    await new Promise((resolve) => {
      setTimeout(resolve, ZOOM_MS + 100);
    });
    setFollowing(true);
  };

  /** Call when the compass is tapped, which switches which way is up. */
  const turn = async () => {
    const up = mapUp === 'north' ? 'heading' : 'north';
    const wasFollowing = following;
    setFollowing(false);

    // Heading up only means something while following the truck.
    if (up === 'heading' || wasFollowing) await follow(up);
    else await cameraRef.current?.setStop({ bearing: 0, duration: ZOOM_MS });
  };

  return {
    following,
    showUser,
    where,
    /** This truck, for the 3D map, which cannot ask the system itself. */
    truck: fix && { lon: fix.lon, lat: fix.lat, course, current },
    follow,
    stopFollowing: () => {
      setFollowing(false);
    },
    compass: { north, tilt, course, current, onChange: turn },
    onRegionIsChanging: ({
      nativeEvent,
    }: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      north.setValue(angleOnScreen(0, nativeEvent));
      tilt.setValue(nativeEvent.pitch);
    },
  };
};
