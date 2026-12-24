/** The wrong-way warning as heard and felt. */
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Platform, Vibration } from 'react-native';

/** Two buzzes. iOS takes the pauses between buzzes of its own length; Android takes a wait and a length for each. */
const BUZZ = Platform.OS === 'ios' ? [0, 600] : [0, 400, 200, 400];

const load = async () => {
  // Heard with the ringer off, and over music, which goes back up afterwards.
  await setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: 'duckOthers',
  });

  return createAudioPlayer(
    require('../../assets/sounds/wrong-way.wav') as number,
  );
};

let player: ReturnType<typeof load> | null = null;
/** Goes up with every warning and every stop, so a sound that is slow to start never plays late. */
let turn = 0;

const playTone = async () => {
  const mine = turn;
  player ??= load();
  const tone = await player;
  await tone.seekTo(0);
  if (mine === turn) tone.play();
};

export const warn = (sound: boolean) => {
  turn += 1;
  Vibration.vibrate(BUZZ);
  if (!sound) return;

  playTone().catch((error: unknown) => {
    // Try loading again next time. The vibration has gone off either way.
    player = null;
    console.warn('Could not play the warning', error);
  });
};

export const stopWarning = () => {
  turn += 1;
  Vibration.cancel();
  player
    ?.then((tone) => {
      tone.pause();
    })
    .catch(() => undefined);
};
