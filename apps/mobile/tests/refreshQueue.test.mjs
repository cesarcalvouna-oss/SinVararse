import assert from 'node:assert/strict';
import test from 'node:test';
import { createRefreshQueue } from '../src/lib/refreshQueue.ts';

test('una ráfaga durante una consulta provoca una sola lectura adicional con el estado final', async () => {
  let status = 0;
  const seen = [];
  const { promise, resolve } = Promise.withResolvers();
  const queue = createRefreshQueue(async () => {
    seen.push(status);
    await promise;
  });
  const first = queue.refresh();
  for (let i = 1; i <= 100; i++) {
    status = i;
    void queue.refresh();
  }
  assert.deepEqual(seen, [0]);
  resolve();
  await first;
  assert.deepEqual(seen, [0, 100]);
});

test('al salir de la pantalla se descartan avisos pendientes y posteriores', async () => {
  let calls = 0;
  const queue = createRefreshQueue(async () => { calls++; });
  const first = queue.refresh();
  void queue.refresh();
  queue.stop();
  await first;
  await queue.refresh();
  assert.equal(calls, 1);
});

test('un fallo no impide el siguiente intento', async () => {
  let calls = 0;
  const queue = createRefreshQueue(async () => {
    if (++calls === 1) throw new Error('sin conexión');
  });
  await assert.rejects(queue.refresh(), /sin conexión/);
  await queue.refresh();
  assert.equal(calls, 2);
});
