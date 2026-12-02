import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, loadPort } from '../server.js';
import {
  isValidDate, parseStop, parseExpense, parsePackingItem, parseRate, parseState,
  totalThb, thbToUsd, totalsByCategory, packingProgress, sortStops,
} from '../public/logic.js';

const ID = '123e4567-e89b-12d3-a456-426614174000';

test('isValidDate accepts real dates only', () => {
  assert.equal(isValidDate('2026-12-24'), true);
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('24/12/2026'), false);
  assert.equal(isValidDate(20261224), false);
});

test('parseStop trims, allowlists city, rejects bad input', () => {
  const ok = parseStop({ id: ID, city: 'Phuket', date: '2026-12-24', activity: '  Beach  ' });
  assert.deepEqual(ok, { id: ID, city: 'Phuket', date: '2026-12-24', activity: 'Beach' });
  assert.equal(parseStop({ id: ID, city: 'Atlantis', date: '2026-12-24', activity: 'x' }), null);
  assert.equal(parseStop({ id: ID, city: 'Phuket', date: '2026-12-24', activity: '' }), null);
  assert.equal(parseStop({ id: ID, city: 'Phuket', date: '2026-12-24', activity: 'x'.repeat(121) }), null);
  assert.equal(parseStop({ id: 'not-an-id', city: 'Phuket', date: '2026-12-24', activity: 'x' }), null);
  assert.equal(parseStop(null), null);
});

test('parseExpense validates amount, category, date', () => {
  const base = { id: ID, label: 'Pad thai', category: 'Food', date: '2026-12-24', amountThb: '89.456' };
  assert.equal(parseExpense(base).amountThb, 89.46);
  assert.equal(parseExpense({ ...base, amountThb: '-5' }), null);
  assert.equal(parseExpense({ ...base, amountThb: 'abc' }), null);
  assert.equal(parseExpense({ ...base, amountThb: '1e12' }), null);
  assert.equal(parseExpense({ ...base, category: 'Crime' }), null);
});

test('parsePackingItem requires boolean packed', () => {
  assert.deepEqual(parsePackingItem({ id: ID, name: 'Sunscreen', packed: false }),
    { id: ID, name: 'Sunscreen', packed: false });
  assert.equal(parsePackingItem({ id: ID, name: 'Sunscreen', packed: 'yes' }), null);
});

test('parseRate bounds', () => {
  assert.equal(parseRate('36.5'), 36.5);
  assert.equal(parseRate('0'), null);
  assert.equal(parseRate('5000'), null);
  assert.equal(parseRate('NaN'), null);
});

test('parseState survives corrupt or hostile storage', () => {
  assert.equal(parseState('{not json').stops.length, 0);
  assert.equal(parseState('null').rateThbPerUsd, 36);
  const hostile = JSON.stringify({
    rateThbPerUsd: 'x',
    notes: '<img src=x onerror=alert(1)>',
    stops: [{ id: ID, city: '<script>', date: '2026-12-24', activity: 'x' }, 'str', null],
    expenses: 'nope',
    __proto__: { polluted: true },
  });
  const s = parseState(hostile);
  assert.equal(s.stops.length, 0);
  assert.deepEqual(s.expenses, []);
  assert.equal(s.rateThbPerUsd, 36);
  assert.equal({}.polluted, undefined);
});

test('parseState caps list size', () => {
  const stops = Array.from({ length: 600 }, () =>
    ({ id: ID, city: 'Pai', date: '2026-12-24', activity: 'x' }));
  assert.equal(parseState({ stops }).stops.length, 500);
});

test('totals avoid floating point drift', () => {
  const e = (amountThb, category = 'Food') => ({ amountThb, category });
  assert.equal(totalThb([e(0.1), e(0.2)]), 0.3);
  assert.equal(thbToUsd(360, 36), 10);
  assert.equal(totalsByCategory([e(100), e(50, 'Lodging')]).Food, 100);
  assert.deepEqual(packingProgress([{ packed: true }, { packed: false }]), { packed: 1, total: 2 });
});

test('sortStops orders by date without mutating input', () => {
  const input = [{ date: '2026-12-26' }, { date: '2026-12-24' }];
  assert.equal(sortStops(input)[0].date, '2026-12-24');
  assert.equal(input[0].date, '2026-12-26');
});

test('loadPort validates PORT', () => {
  assert.equal(loadPort({}), 3000);
  assert.equal(loadPort({ PORT: '8080' }), 8080);
  assert.throws(() => loadPort({ PORT: 'abc' }));
  assert.throws(() => loadPort({ PORT: '70000' }));
});

async function withServer(fn) {
  const server = createApp();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try { await fn(`http://127.0.0.1:${port}`); } finally { server.close(); }
}

test('server serves app with security headers', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(await (await fetch(`${base}/healthz`)).text(), 'ok');
  });
});

test('server rejects traversal, unknown paths and non-GET methods', async () => {
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/..%2fserver.js`)).status, 404);
    assert.equal((await fetch(`${base}/server.js`)).status, 404);
    assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
  });
});
