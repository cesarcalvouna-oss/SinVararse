import assert from 'node:assert/strict';
import test from 'node:test';
import config from '../metro.config.js';

const handle = config.server.enhanceMiddleware(req => req.headers['x-forwarded-proto']);

test('Metro recibe un solo protocolo cuando la red y el túnel repiten HTTPS', () => {
  const protocol = handle({ headers: { 'x-forwarded-proto': 'https, https' } });
  const bundle = new URL('/entry.bundle?platform=android', `${protocol}://expo.example`);
  assert.equal(bundle.href, 'https://expo.example/entry.bundle?platform=android');
});

test('no cambia conexiones directas ni cadenas con protocolos distintos', () => {
  for (const value of [undefined, 'http', 'https', 'http, https']) {
    assert.equal(handle({ headers: { 'x-forwarded-proto': value } }), value);
  }
});
