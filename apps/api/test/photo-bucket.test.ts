import { expect, it } from 'vitest';
import { ensureBucket, type Result } from '../scripts/photo-bucket';

/** Answers each kind of command, and remembers which were run. */
const fakeWrangler = (answers: Record<string, Result>) => {
  const ran: string[] = [];

  return {
    ran,
    run: (...args: string[]) => {
      const command = args[2] ?? '';
      ran.push(command);

      return answers[command] ?? { ok: false, output: '' };
    },
  };
};

const done = { ok: true, output: '' };

it('leaves a bucket that exists alone', () => {
  const { run, ran } = fakeWrangler({ info: done });
  expect(ensureBucket('photos', run)).toBe('exists');
  expect(ran).toEqual(['info']);
});

it('creates a missing bucket', () => {
  const { run, ran } = fakeWrangler({ create: done });
  expect(ensureBucket('photos', run)).toBe('created');
  expect(ran).toEqual(['info', 'create']);
});

it('says why it failed and what to do', () => {
  const { run } = fakeWrangler({
    create: { ok: false, output: 'Please enable R2' },
  });
  expect(() => ensureBucket('photos', run)).toThrow(
    /Please enable R2[^]*Workers R2 Storage: Edit[^]*r2 bucket create photos/,
  );
});
