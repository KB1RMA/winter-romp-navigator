import type { TrailChange } from './trailHistory';

/** Apart from the history, so `mapStyle` can be tested without the generated trails. */
export const changeColors: Record<TrailChange, string> = {
  new: '#51CF66',
  rerouted: '#FFD43B',
  renamed: '#74C0FC',
  split: '#74C0FC',
  dropped: '#FF6B6B',
  same: '#CED4DA',
};
