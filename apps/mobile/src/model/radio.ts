import {
  EMERGENCY_CHANNEL,
  HAM_BANDS,
  type HamBand,
  inBand,
  LAST_CHANNEL,
  type Radio,
} from '@romp/shared';

/** What someone has picked so far. The frequency is still text while they type it. */
export type RadioDraft = {
  kind: 'none' | 'gmrs' | HamBand;
  channel: number;
  frequency: string;
};

export const EMERGENCY_RADIO = `GMRS/FRS channel ${EMERGENCY_CHANNEL}`;
export const CHANNEL_NOTE = `Channel ${EMERGENCY_CHANNEL} is the event's emergency channel, so groups can't use it.`;

/** Channels a group may pick. */
export const CHANNELS = Array.from(
  { length: LAST_CHANNEL },
  (_, index) => index + 1,
).filter((channel) => channel !== EMERGENCY_CHANNEL);

/** 146.52 is written 146.520, as radios show it; finer steps keep their digits. */
const formatMhz = (mhz: number) =>
  mhz.toFixed(5).replace(/^(\d+\.\d{3}\d*?)0*$/, '$1');

const bandOf = (mhz: number): HamBand => (inBand(mhz, '2m') ? '2m' : '70cm');

export const describeRadio = (radio: Radio) =>
  radio.service === 'gmrs'
    ? `GMRS/FRS channel ${radio.channel}`
    : `${bandOf(radio.mhz)} ham, ${formatMhz(radio.mhz)} MHz`;

export const draftRadio = (radio: Radio | null): RadioDraft => ({
  kind: !radio ? 'none' : radio.service === 'gmrs' ? 'gmrs' : bandOf(radio.mhz),
  channel: radio?.service === 'gmrs' ? radio.channel : 1,
  frequency: radio?.service === 'ham' ? formatMhz(radio.mhz) : '',
});

/** Turns what they picked into a radio setting, or says what is wrong with it. */
export const readRadio = ({
  kind,
  channel,
  frequency,
}: RadioDraft): Radio | null => {
  if (kind === 'none') return null;
  if (kind === 'gmrs') return { service: 'gmrs', channel };
  const typed = frequency.trim().replace(',', '.');
  const mhz = Number(typed);

  if (!/^\d+(\.\d{1,5})?$/.test(typed) || !inBand(mhz, kind)) {
    const { from, to } = HAM_BANDS[kind];
    throw new Error(
      `Enter a ${kind} frequency from ${from} to ${to} MHz, such as ${kind === '2m' ? '146.520' : '446.000'}.`,
    );
  }

  return { service: 'ham', mhz };
};
