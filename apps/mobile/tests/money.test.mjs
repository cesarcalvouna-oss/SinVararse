import assert from 'node:assert/strict';
import test from 'node:test';
import { quote } from '../src/lib/money.ts';

const tariff = { day: '2026-01-01', today: '2026-01-01', ves: '50.125', cop: '4000' };

test('USD fixed prices convert at the published rate, not a floating point approximation', () => {
  assert.equal(quote('1', 'USD', 'VES', tariff), '50,13');
  assert.equal(quote('10,25', 'USD', 'COP', tariff), '41.000,00');
  assert.equal(quote('999999', 'USD', 'COP', { ...tariff, cop: '99999999' }), '99.999.899.000.001,00');
});
test('cross rates round only the result and support decimal commas', () => {
  assert.equal(quote('501,25', 'VES', 'USD', tariff), '10,00');
  assert.equal(quote('501.25', 'VES', 'COP', tariff), '40.000,00');
  assert.equal(quote('1', 'COP', 'VES', tariff), '0,01');
});
test('missing or stale rates do not give a local quote', () => {
  assert.equal(quote('10', 'USD', 'COP', null), '—');
  assert.equal(quote('10', 'USD', 'VES', { ...tariff, today: '2026-01-02' }), '—');
  assert.equal(quote('10', 'USD', 'USD', null), '10,00');
  for (const value of ['1e9', '-1', '1.000,42', '1,345', '']) assert.equal(quote(value, 'USD', 'USD', tariff), '—');
});
