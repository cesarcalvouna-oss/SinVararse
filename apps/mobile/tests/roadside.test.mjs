import assert from 'node:assert/strict';
import test from 'node:test';
import { availableServices, needsCrane, vehicleLabels, wheelLabels } from '../src/lib/types.ts';

test('only assistance for vehicles, with specialized equipment unless light and free-rolling', () => {
  assert.deepEqual(Object.keys(availableServices), ['grua', 'mecanico']);
  for (const vehicle of Object.keys(vehicleLabels)) {
    for (const wheels of Object.keys(wheelLabels)) {
      const light = ['bicicleta', 'moto', 'carro'].includes(vehicle);
      assert.equal(needsCrane(vehicle, wheels), !(light && wheels === 'free'));
    }
  }
});
