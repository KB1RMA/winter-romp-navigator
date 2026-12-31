import {
  EMERGENCY_CHANNEL,
  type HamBand,
  inBand,
  LAST_CHANNEL,
  type Radio,
  type RadioFields,
} from '@romp/shared';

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

export const draftRadio = (radio: Radio | null): RadioFields => ({
  kind: !radio ? 'none' : radio.service === 'gmrs' ? 'gmrs' : bandOf(radio.mhz),
  channel: radio?.service === 'gmrs' ? radio.channel : 1,
  frequency: radio?.service === 'ham' ? formatMhz(radio.mhz) : '',
});
