import assert from 'node:assert/strict';
import { test } from 'node:test';
import site from './index.ts';
import { render } from './pages.ts';

const env = { API_URL: 'https://api.test' };
const get = (url: string) => site.fetch(new Request(url), env);

test('serves the landing page and the pages the store listings link to', () => {
  const responses = ['/', '/privacy', '/terms', '/support'].map((path) =>
    get(`https://site.test${path}`),
  );
  assert.deepEqual(
    responses.map(({ status }) => status),
    [200, 200, 200, 200],
  );
  assert.equal(get('https://site.test/nothing').status, 404);
  assert.equal(get('https://site.test/constructor').status, 404);
});

test('links to the account page on the API', () => {
  ['/', '/privacy', '/support'].forEach((path) => {
    const body = render(path, env) ?? '';
    assert.ok(body.includes('href="https://api.test/account"'), path);
    assert.ok(!body.includes('href="/account"'), path);
  });
});

test('shows the support address, escaped', () => {
  const body = render('/support', {
    ...env,
    SUPPORT_EMAIL: 'help<@example.com',
  });
  assert.ok(body?.includes('mailto:help&lt;@example.com'));
});

test('sends www to the address without it', () => {
  const response = get('https://www.site.test/terms');
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('Location'), 'https://site.test/terms');
});
