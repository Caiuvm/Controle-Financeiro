import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodoAnterior } from '../src/utils/dates.js';

test('período anterior de meses inteiros usa meses inteiros', () => {
  assert.deepEqual(periodoAnterior({ inicio: '2026-12-01', fim: '2026-12-31' }), { inicio: '2026-11-01', fim: '2026-11-30' });
  assert.deepEqual(periodoAnterior({ inicio: '2026-01-01', fim: '2026-03-31' }), { inicio: '2025-10-01', fim: '2025-12-31' });
  assert.deepEqual(periodoAnterior({ inicio: '2026-03-01', fim: '2026-03-31' }), { inicio: '2026-02-01', fim: '2026-02-28' });
});

test('período anterior arbitrário usa a mesma quantidade de dias', () => {
  assert.deepEqual(periodoAnterior({ inicio: '2026-12-10', fim: '2026-12-19' }), { inicio: '2026-11-30', fim: '2026-12-09' });
});
