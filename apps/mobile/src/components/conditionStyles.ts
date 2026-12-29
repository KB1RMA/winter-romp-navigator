import { PALETTE } from '@romp/shared';
import type { Condition } from '@romp/shared';
import { colors } from './colors';
import type { IconName } from './Icon';

/** Never the only sign: the word always stands next to it. */
export const conditionStyles: Record<
  Condition,
  /** `color` fills and marks the map in either theme. `text` is read against a card. */
  { color: string; text: string; icon: IconName }
> = {
  easy: { color: PALETTE.easy.light, text: colors.easy, icon: 'easy' },
  hard: { color: PALETTE.hard.light, text: colors.hard, icon: 'warning' },
  winch: { color: PALETTE.winch.light, text: colors.winch, icon: 'link' },
  blocked: { color: PALETTE.blocked.light, text: colors.blocked, icon: 'ban' },
  clear: { color: PALETTE.clear.light, text: colors.clear, icon: 'refresh' },
};

/** For a report old enough that things have likely changed. */
export const OLD_COLOR = '#868E96';
