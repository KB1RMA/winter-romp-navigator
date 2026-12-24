/**
 * Slurs and strong profanity that nobody may post. Deliberately short, and matched only as
 * whole words. Words that also mean something ordinary on a trail or in a garage are left
 * out, such as "tranny", "dyke" or "retarded" (timing).
 */
const BLOCKED = new Set(
  `asshole assholes beaner beaners bitch bitches bullshit chink chinks cocksucker
  cocksuckers cunt cunts fag faggot faggots fags fuck fucked fucker fuckers fuckin
  fucking fucks gook gooks kike kikes motherfucker motherfuckers motherfucking nigga
  niggas nigger niggers raghead ragheads retard retards shit shithead shitheads shits
  shitty slut sluts spic spics towelhead towelheads wetback wetbacks whore whores`.split(
    /\s+/,
  ),
);

export const LANGUAGE_REFUSAL =
  "Please change the wording: it includes language that isn't allowed here.";

export const isAllowedText = (text: string) =>
  !text
    .normalize('NFKD')
    // Accents and invisible characters must not get a word through.
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some((word) => BLOCKED.has(word));
