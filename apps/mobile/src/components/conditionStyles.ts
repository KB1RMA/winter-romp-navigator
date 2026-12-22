import type Ionicons from '@expo/vector-icons/Ionicons';
import type { Condition } from '@romp/shared';

/** Never the only sign: the word always stands next to it. */
export const conditionStyles: Record<
  Condition,
  { color: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  easy: { color: '#2B7A3B', icon: 'leaf' },
  hard: { color: '#B35900', icon: 'warning' },
  winch: { color: '#A61E4D', icon: 'link' },
  blocked: { color: '#C92A2A', icon: 'ban' },
  clear: { color: '#0B7285', icon: 'refresh' },
};

/** For a report old enough that things have likely changed. */
export const OLD_COLOR = '#868E96';
