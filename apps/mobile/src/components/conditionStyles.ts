import type { Condition } from '@romp/shared';
import { colors } from './colors';
import type { IconName } from './Icon';

/** Never the only sign: the word always stands next to it. */
export const conditionStyles: Record<
  Condition,
  /** `color` fills and marks the map in either theme. `text` is read against a card. */
  { color: string; text: string; icon: IconName }
> = {
  easy: { color: '#2B7A3B', text: colors.easy, icon: 'easy' },
  hard: { color: '#B35900', text: colors.hard, icon: 'warning' },
  winch: { color: '#A61E4D', text: colors.winch, icon: 'link' },
  blocked: { color: '#C92A2A', text: colors.blocked, icon: 'ban' },
  clear: { color: '#0B7285', text: colors.clear, icon: 'refresh' },
};

/** For a report old enough that things have likely changed. */
export const OLD_COLOR = '#868E96';
