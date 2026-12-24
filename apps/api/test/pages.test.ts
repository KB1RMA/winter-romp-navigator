import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
// Loads the whole Worker here, not within the time the first test has.
import '../src';
import { pages } from '../src/pages';

const get = (path: string) =>
  exports.default.fetch(new Request(`https://api.test${path}`));

describe('public pages', () => {
  it('need no event code', async () => {
    const responses = await Promise.all(
      ['/privacy', '/terms', '/support'].map(get),
    );
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(responses[0]?.headers.get('Content-Type')).toContain('text/html');
  });

  it('show the support address, escaped', async () => {
    const response = await pages.request('/support', undefined, {
      ...env,
      SUPPORT_EMAIL: 'help<@example.com',
    });
    expect(await response.text()).toContain('mailto:help&lt;@example.com');
  });

  it('leave the API as it was', async () => {
    const response = await get('/v1/nothing');
    expect(await response.json()).toEqual({ error: 'Not found' });
  });
});
