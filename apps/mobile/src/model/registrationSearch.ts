import type { RegistrationDetails } from '@romp/shared';

export const words = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

const describe = ({ name, email, vehicle }: RegistrationDetails) =>
  `${name} ${email} ${vehicle}`.toLowerCase();

/** Registrations with every word typed. With nothing typed, those that share a word with the person's name. */
export const findRegistrations = (
  registrations: RegistrationDetails[],
  typed: string,
  personName: string,
) => {
  const wanted = words(typed);
  if (wanted.length > 0)
    return registrations.filter((registration) =>
      wanted.every((word) => describe(registration).includes(word)),
    );
  // Initials and the like match too much to be a useful suggestion.
  const names = words(personName).filter((word) => word.length > 2);

  return registrations.filter(({ name }) =>
    words(name).some((word) => names.includes(word)),
  );
};
