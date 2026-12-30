import type {
  Account,
  AskForAccess,
  Attending,
  Vehicle,
  VehicleKind,
} from '@romp/shared';
import type { VehicleDraft } from './vehicle';

/** Someone who has not registered has nothing to send yet. Empty until they choose. */
export type AttendingChoice = Attending | 'not-yet' | '';

/** What the form that asks to join holds. */
export type ProfileDraft = {
  name: string;
  attending: AttendingChoice;
  registeredAs: string;
  message: string;
};

const isAttending = (choice: AttendingChoice): choice is Attending =>
  choice !== '' && choice !== 'not-yet';

/** Passengers have none, and the rest must say. */
export const needsVehicle = (choice: AttendingChoice) =>
  choice === 'registered' || choice === 'sponsored';

const isModelYear = (year: string) => /^(19|20)\d\d$/.test(year);

/** The vehicle typed, or null while something is missing. */
export const vehicleFrom = (draft: VehicleDraft): Vehicle | null => {
  const kind: VehicleKind = draft.kind;
  const [model, color] = [draft.model.trim(), draft.color.trim()];

  return isModelYear(draft.year) && model && color
    ? { kind, year: Number(draft.year), model, color }
    : null;
};

/** Starts from an earlier request, or else the name they go by. */
export const draftProfile = (
  { request }: Pick<Account, 'request'>,
  name: string,
): ProfileDraft => ({
  name: request?.name || name,
  attending: request?.attending ?? '',
  registeredAs: request?.registeredAs ?? '',
  message: request?.message ?? '',
});

/** What is still to fill in, in the order of the form. */
export const missingFrom = (
  { name, attending, registeredAs, message }: ProfileDraft,
  vehicle: Vehicle | null,
) =>
  [
    name.trim() ? null : 'your name',
    attending === '' ? "how you're coming" : null,
    isAttending(attending) && !registeredAs.trim()
      ? attending === 'registered'
        ? 'the name on your registration'
        : attending === 'passenger'
          ? "who you're riding with"
          : 'who sponsors you'
      : null,
    needsVehicle(attending) && !vehicle ? 'your vehicle' : null,
    message.trim() ? null : 'something about you',
  ].filter((part) => part !== null);

/** The request to send, or null until it is complete. */
export const requestFrom = (
  draft: ProfileDraft,
  vehicle: Vehicle | null,
): AskForAccess | null => {
  const { name, attending, registeredAs, message } = draft;
  if (!isAttending(attending) || missingFrom(draft, vehicle).length > 0)
    return null;

  return {
    name: name.trim(),
    attending,
    registeredAs: registeredAs.trim(),
    vehicle: needsVehicle(attending) ? vehicle : null,
    message: message.trim(),
  };
};
