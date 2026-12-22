import { CHANNELS, type RadioDraft } from '@/model/radio';
import { PickerRow, TextRow } from './form';

const KINDS = [
  { value: 'none', label: 'Not set' },
  { value: 'gmrs', label: 'GMRS/FRS' },
  { value: '2m', label: 'Ham 2m' },
  { value: '70cm', label: 'Ham 70cm' },
] as const;
const CHANNEL_OPTIONS = CHANNELS.map((channel) => ({
  value: channel,
  label: String(channel),
}));

/** Picks what a group talks on. Goes in a `Section`. */
export const RadioFields = ({
  draft,
  onChange,
}: {
  draft: RadioDraft;
  onChange: (draft: RadioDraft) => void;
}) => (
  <>
    <PickerRow<RadioDraft['kind']>
      label="Radio"
      value={draft.kind}
      options={KINDS}
      onChange={(kind) => {
        // A frequency from the other band would never be right.
        onChange({ ...draft, kind, frequency: '' });
      }}
    />
    {draft.kind === 'gmrs' ? (
      <PickerRow
        label="Channel"
        value={draft.channel}
        options={CHANNEL_OPTIONS}
        onChange={(channel) => {
          onChange({ ...draft, channel });
        }}
      />
    ) : null}
    {draft.kind === '2m' || draft.kind === '70cm' ? (
      <TextRow
        key={draft.kind}
        label="MHz"
        placeholder={draft.kind === '2m' ? '146.520' : '446.000'}
        keyboardType="decimal-pad"
        defaultValue={draft.frequency}
        onChangeText={(frequency) => {
          onChange({ ...draft, frequency });
        }}
        maxLength={9}
      />
    ) : null}
  </>
);
