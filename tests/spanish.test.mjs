// Checks for the Spanish Hotmail guide (/liberar-espacio-hotmail): its price
// comes from pricing.js and its price note stays in Spanish.
// Run: node --test tests/spanish.test.mjs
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

const NOW = Date.UTC(2026, 11, 28, 12);
const squash = (s) => s.replace(/\s+/g, ' ');
const seen = () => {
  const doc = parse(read(PAGE), PAGE);
  runPage(doc, { now: NOW, search: '', files: { 'pricing.js': PRICING_SRC } });
  return squash(visibleText(doc.body));
};

test('Spanish page loads pricing.js and its no-JS prices match it', () => {
  const doc = parse(read(PAGE), PAGE);
  assert.match(read(PAGE), /<html lang="es">/);
  assert.ok(doc.querySelector('script[src=pricing.js]'));
  assert.ok(doc.querySelectorAll('[data-price]').length > 0);
  for (const el of doc.querySelectorAll('[data-price]')) assert.equal(el.textContent, P.price());
});

test('Spanish page shows the one price in Spanish', () => {
  assert.ok(seen().includes('$19.99, un solo pago, con Gmail + Outlook en una sola bandeja'), seen());
  assert.doesNotMatch(seen(), /lanzamiento|Standard|\$(19|25|39|59)(?![.\d])/);
});

test('Spanish page has no English price wording left in it', () => {
  assert.doesNotMatch(seen(), / for Outlook| for Standard|at the launch price|can connect for now/);
});
