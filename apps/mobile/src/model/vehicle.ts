import {
  LAND_ROVER_MODELS,
  type Vehicle,
  type VehicleFields,
} from '@romp/shared';

const EMPTY: VehicleFields = {
  kind: 'land-rover',
  year: '',
  model: '',
  color: '',
};

/** Starts the form from what is saved. */
export const draftVehicle = (vehicle: Vehicle): VehicleFields => ({
  ...vehicle,
  year: String(vehicle.year),
});

/**
 * Starts the form from a registration, which holds year, model and color as one line. Only a
 * model on our list can be told apart from the color, so otherwise only the year is taken.
 */
export const draftFromRegistration = (vehicle: string): VehicleFields => {
  const [, year = '', rest = vehicle] =
    /^\s*((?:19|20)\d\d)\b\s*(.*)$/.exec(vehicle) ?? [];
  // The longest first, so "Range Rover Sport" is not read as a Range Rover in "Sport".
  const model = [...LAND_ROVER_MODELS]
    .sort((a, b) => b.length - a.length)
    .find((name) =>
      `${rest.trim().toLowerCase()} `.startsWith(`${name.toLowerCase()} `),
    );

  return model
    ? { ...EMPTY, year, model, color: rest.trim().slice(model.length).trim() }
    : { ...EMPTY, year };
};

/**
 * Where asking for a vehicle interrupts nothing. Listed rather than the busy ones, so a new
 * screen is left alone until someone decides otherwise. Sign-in ends on one of these.
 */
const RESTING: readonly string[] = [
  '/',
  '/trails',
  '/group',
  '/news',
  '/scout',
  '/account',
];

export const maySuggestVehicle = (
  pathname: string,
  { sharing, recording }: { sharing: boolean; recording: boolean },
) => !sharing && !recording && RESTING.includes(pathname);
