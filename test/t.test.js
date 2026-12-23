import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shrinkJson, shrinkText, shrinkToolResult, shrinkMany } from '../index.js';

const big = { query: 'laptops', total: 5000, results: Array.from({ length: 500 }, (_, i) => ({ id: i, title: `Product ${i}`, description: 'lorem ipsum '.repeat(80), tags: ['a', 'b', 'c', 'd', 'e', 'f'], seller: { name: 'S' + i, rating: 4.5, address: { city: 'X', geo: { lat: 1, lng: 2 } } } })) };

test('small values are returned untouched', () => {
  const r = shrinkJson({ a: 1, b: [1, 2, 3] }, { tokens: 100 });
  assert.equal(r.truncated, false); assert.deepEqual(r.value, { a: 1, b: [1, 2, 3] });
});
test('a huge result fits the budget and keeps its shape', () => {
  const r = shrinkJson(big, { tokens: 800 });
  assert.equal(r.truncated, true); assert.ok(r.tokens <= 800, String(r.tokens)); assert.ok(r.original > 20000);
  assert.equal(r.value.query, 'laptops'); assert.equal(r.value.total, 5000);
  assert.ok(Array.isArray(r.value.results)); assert.equal(r.value.results[0].id, 0);
  assert.ok(r.value.results.some(x => typeof x === 'string' && /more items/.test(x)));
  assert.equal(JSON.parse(r.text) !== undefined, true);
});
test('the last items are kept too', () => {
  const r = shrinkJson(Array.from({ length: 1000 }, (_, i) => i), { tokens: 40 });
  assert.ok(r.value.includes(999) && r.value.includes(0)); assert.ok(r.tokens <= 40);
});
test('long strings keep start and end', () => {
  const s = 'START' + 'x'.repeat(50000) + 'END', r = shrinkJson({ s }, { tokens: 200 });
  assert.ok(r.value.s.startsWith('START') && r.value.s.endsWith('END') && r.value.s.includes('chars cut'));
});
test('a very tight budget still returns something valid within budget', () => {
  const r = shrinkJson(big, { tokens: 30 }); assert.ok(r.tokens <= 30, String(r.tokens)); assert.ok(r.text.length > 0);
});
test('custom token counter is used', () => {
  const words = (s) => s.split(/\s+/).length, r = shrinkJson(big, { tokens: 300, count: words });
  assert.ok(r.tokens <= 300);
});
test('shrinkText keeps both ends', () => {
  const t = 'A'.repeat(10) + 'm'.repeat(100000) + 'Z'.repeat(10), r = shrinkText(t, { tokens: 100 });
  assert.ok(r.tokens <= 100 && r.text.startsWith('AAAA') && r.text.endsWith('ZZZZ') && r.truncated);
});
test('shrinkToolResult handles JSON strings, text and objects', () => {
  assert.ok(typeof shrinkToolResult(JSON.stringify(big), { tokens: 500 }).text === 'string');
  assert.ok(shrinkToolResult(JSON.stringify(big), { tokens: 500 }).tokens <= 500);
  assert.equal(shrinkToolResult('plain', { tokens: 50 }).text, 'plain');
  assert.ok(shrinkToolResult(big, { tokens: 500 }).tokens <= 500);
});
test('shrinkMany shares one budget', () => {
  const rs = shrinkMany([big, big, 'small'], { tokens: 1500 });
  assert.equal(rs[2].text, 'small');
  assert.ok(rs.reduce((a, r) => a + r.tokens, 0) <= 1500 + 60);
});
test('circular-free oddities: null, undefined, numbers', () => {
  assert.equal(shrinkJson(null).text, 'null'); assert.equal(shrinkJson(undefined).text, 'null'); assert.equal(shrinkJson(5).value, 5);
});
