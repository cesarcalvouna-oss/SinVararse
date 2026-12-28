import assert from 'node:assert/strict';
import test from 'node:test';
import { encryptedSessionStorage } from '../src/lib/sessionStorage.ts';

test('old plaintext sessions are removed once, refresh and logout only use the secure store', async () => {
  const values = new Map();
  const removed = [];
  const storage = encryptedSessionStorage({
    getItem: async k => values.get(k) ?? null,
    setItem: async (k, v) => values.set(k, v),
    removeItem: async k => values.delete(k),
  }, { removeItem: async k => removed.push(k) });
  assert.equal(await storage.getItem('session'), null);
  await storage.setItem('session', 'a'.repeat(4096));
  await storage.setItem('session', 'rotated');
  assert.equal(await storage.getItem('session'), 'rotated');
  await storage.removeItem('session');
  assert.equal(await storage.getItem('session'), null);
  assert.deepEqual(removed, ['session']);
});

test('secure storage errors never fall back to plaintext', async () => {
  const fail = async () => { throw Error('unavailable'); };
  const storage = encryptedSessionStorage({ setItem: fail, getItem: fail }, { removeItem: async () => {} });
  await assert.rejects(storage.getItem('session'), /unavailable/);
  await assert.rejects(storage.setItem('session', 'test'), /unavailable/);
});
