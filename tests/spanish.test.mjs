// Checks for the Spanish Hotmail guide (/liberar-espacio-hotmail). Its price
// note is written in Spanish, so it spells out the launch end date in
// Spanish instead of using data-launch-end. This test keeps that date and the
// prices in step with pricing.js. Run: node --test tests/spanish.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parse, visibleText, runPage } from './minidom.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(name, ROOT), 'utf8');
const PRICING_SRC = read('pricing.js');
const P = createRequire(import.meta.url)('../pricing.js');
const PAGE = 'liberar-espacio-hotmail.html';

const BEFORE = Date.UTC(2026, 10, 28, 12);
const AFTER = P.launchEnds;
const squash = (s) => s.replace(/\s+/g, ' ');
const seen = (now) => {
  const doc = parse(read(PAGE), PAGE);
  runPage(doc, { now, search: '', files: { 'pricing.js': PRICING_SRC } });
  return squash(visibleText(doc.body));
};

// The last day of the launch, in US Central time, written in Spanish.
const END_ES = new Date(P.launchEnds - 1).toLocaleDateString('es', {
  timeZone: 'America/Chicago', day: 'numeric', month: 'long', year: 'numeric',
});

test('Spanish page loads pricing.js and its no-JS prices match it', () => {
  const doc = parse(read(PAGE), PAGE);
  assert.match(read(PAGE), /<html lang="es">/);
  assert.ok(doc.querySelector('script[src=pricing.js]'));
  for (const el of doc.querySelectorAll('[data-price-regular]')) {
    assert.equal(el.textContent, '$' + P.regular[el.getAttribute('data-price-regular')]);
  }
  for (const el of doc.querySelectorAll('[data-price-launch]')) {
    assert.equal(el.textContent, '$' + P.launch[el.getAttribute('data-price-launch')]);
  }
});

test('Spanish page shows the launch price in Spanish until it ends, then only the regular price', () => {
  assert.equal(END_ES, '23 de enero de 2027');
  const before = seen(BEFORE);
  assert.ok(before.includes('$25 por Outlook, o $59 por Standard'), before);
  assert.ok(before.includes('($19 y $39 con el precio de lanzamiento hasta el ' + END_ES + ')'));
  const after = seen(AFTER);
  assert.ok(after.includes('$25 por Outlook, o $59 por Standard'));
  assert.doesNotMatch(after, /lanzamiento|\$19|\$39/);
});

test('Spanish page has no English price wording left in it', () => {
  assert.doesNotMatch(seen(BEFORE), / for Outlook| for Standard|at the launch price|can connect for now/);
});
