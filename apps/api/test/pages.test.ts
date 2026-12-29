import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
// Loads the whole Worker here, not within the time the first test has.
import '../src';

const get = (path: string) =>
  exports.default.fetch(
    new Request(`https://api.test${path}`, { redirect: 'manual' }),
  );

describe('public pages', () => {
  it('send people to the website, with no event code', async () => {
    const responses = await Promise.all(
      ['/privacy', '/terms', '/support'].map(get),
    );
    expect(
      responses.map(({ status, headers }) => [status, headers.get('Location')]),
    ).toEqual([
      [301, 'https://nowhining.me/privacy'],
      [301, 'https://nowhining.me/terms'],
      [301, 'https://nowhining.me/support'],
    ]);
  });

  it('leave the API as it was', async () => {
    const response = await get('/v1/nothing');
    expect(await response.json()).toEqual({ error: 'Not found' });
  });
});
