// Inbox OCD has one price for one license. Every page that shows it reads
// pricing.js. These tests check what a reader would see, and that nothing
// links to a checkout for an older price. Run: node --test tests/pricing.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parse, visibleText, runPage } from './minidom.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(name, ROOT), 'utf8');
const PRICING_SRC = read('pricing.js');
const P = createRequire(import.meta.url)('../pricing.js');

const NOW = Date.UTC(2026, 11, 28, 12);

const PAGES = readdirSync(ROOT).filter((f) => f.endsWith('.html')).sort();
// Pages about the iPhone app. The iPhone app sells nothing, so these pages
// show no license price, no pricing link and don't load pricing.js.
const IPHONE = PAGES.filter((f) => /iphone/i.test(f));
// Pages that show an individual license price.
const PRICED = [
  'index.html', 'business.html', 'upgrade.html', 'outlook-storage-full.html', 'outlook-full-after-deleting.html',
  'outlook-cant-send-receive-storage-full.html', 'hotmail-full.html',
  'delete-old-emails-outlook.html', 'outlook-emails-by-sender.html', 'unsubscribe-outlook.html',
  'clean-email-alternative.html', 'unroll-me-alternative.html', 'clean-up-outlook-inbox.html',
];

function load(name, now, search = '') {
  const doc = parse(read(name), name);
  runPage(doc, { now, search, files: { 'pricing.js': PRICING_SRC } });
  return doc;
}
const squash = (s) => s.replace(/\s+/g, ' ');
const seen = (doc) => squash(visibleText(doc.body));

// Checkouts for prices we no longer offer: Outlook $25 and $19, Standard $59
// and $39, Add Gmail $34 and $20, Business seats $20 and $45.
const OLD_CHECKOUTS = [
  '3cI8wPfqkgb8aFCasV5sA02', '5kQbJ1emge3000YeJb5sA03', '9B65kD5PKaQOaFC58B5sA00',
  '00w7sLa608IGdROasV5sA01', 'fZu9ATguo7EC3daasV5sA04', 'aFa14n0vqbUSfZWeJb5sA05',
  '6oU6oH91W7EC6pmfNf5sA06', 'bJe5kD0vq8IGdRO0Sl5sA07',
];

test('pricing.js holds one price', () => {
  assert.equal(P.license, '19.99');
  assert.equal(P.price(), '$19.99');
});

test('every page is well formed and its JSON-LD parses', () => {
  for (const name of PAGES) {
    const doc = parse(read(name), name);
    for (const s of doc.querySelectorAll('script[type=application/ld+json]')) {
      assert.doesNotThrow(() => JSON.parse(s.textContent), name);
    }
  }
});

test('every priced page loads pricing.js and shows the one price, with or without JS', () => {
  for (const name of PRICED) {
    const doc = parse(read(name), name);
    assert.ok(doc.querySelector('script[src=pricing.js]'), name + ' loads pricing.js');
    const prices = doc.querySelectorAll('[data-price]');
    assert.ok(prices.length > 0, name + ' shows the price');
    for (const el of prices) assert.equal(el.textContent, P.price(), name);
    for (const el of load(name, NOW).querySelectorAll('[data-price]')) assert.equal(el.textContent, P.price(), name);
  }
});

test('no page states a license price by hand outside pricing.js markup', () => {
  // Prices in visible text must sit inside a data-price span, except
  // the Business price from 5 seats ($14.99) and other companies' prices in the comparison table.
  for (const name of PRICED) {
    const doc = parse(read(name), name);
    for (const el of doc.querySelectorAll('[data-price]')) el.textContent = '';
    const text = squash(visibleText(doc.body));
    const left = (text.match(/\$\d+(\.\d+)?/g) || []).filter((p) => !['$14.99', '$10', '$30', '$4.54', '$9'].includes(p));
    assert.deepEqual(left, [], name);
  }
});

test('no page mentions the old prices, the launch price or the old licenses', () => {
  for (const name of PAGES) {
    const html = read(name);
    assert.doesNotMatch(html, /\$(19|25|34|39|59)(?![.\d])/, name);
    assert.doesNotMatch(html, /launch price|precio de lanzamiento|data-launch|January 23, 2027/i, name);
    // The terms still cover licenses people already bought, and gmail-setup
    // and upgrade use the names the desktop app shows.
    if (['terms.html', 'gmail-setup.html', 'upgrade.html', 'thanks.html'].includes(name)) continue;
    assert.doesNotMatch(html, /Standard \(|Standard license|Outlook license|Add Gmail|por Standard|Buy Outlook<|Buy Standard/, name);
  }
});

test('no page links to a checkout for an old price', () => {
  for (const name of PAGES) {
    for (const id of OLD_CHECKOUTS) assert.ok(!read(name).includes(id), name + ' links to ' + id);
  }
});

test('home page: one license card at $19.99 for Gmail and Outlook', () => {
  for (const search of ['', '?offer=IG', '?offer=bogus']) {
    const doc = load('index.html', NOW, search);
    const text = seen(doc);
    assert.match(text, /Then pay once, yours to keep: \$19\.99\./);
    const card = squash(doc.getElementById('planLicense').textContent);
    assert.match(card, /\$19\.99 once/);
    assert.match(card, /Gmail \+ Outlook in one inbox/);
    assert.match(card, /only a limited number of Gmail accounts can connect for now/);
    assert.equal(doc.getElementById('planOutlook'), null);
    assert.equal(doc.getElementById('planStandard'), null);
  }
});

test('home page: the license card buys at the $19.99 checkout and still offers the trial', () => {
  const doc = load('index.html', NOW, '?offer=IG');
  const buy = doc.getElementById('buyLicense');
  assert.ok(buy, 'buy button');
  assert.equal(buy.href, 'https://buy.stripe.com/9B6dR9ba4f743dacB35sA08');
  assert.equal(squash(buy.textContent), 'Buy Inbox OCD');
  assert.ok(doc.getElementById('planLicense').querySelectorAll('a').some((l) => l.href === '#download'), 'trial link');
});

test('home page: the desktop app\'s two plan links both land on the one card', () => {
  for (const plan of ['standard', 'outlook', 'STANDARD']) {
    const doc = load('index.html', NOW, '?offer=APP&plan=' + plan);
    assert.ok(doc.getElementById('planLicense').classList.contains('chosen'), plan);
  }
  assert.ok(!load('index.html', NOW, '?plan=bogus').getElementById('planLicense').classList.contains('chosen'));
});

// 1 to 4 seats cost the license price each; from 5, every seat costs $14.99.
// The Worker (businessSeatCents in inbox-ocd-api/src/licenses.ts) refuses any other price.
test('Business seats: the same two prices on the home page and the Business page', () => {
  for (const name of ['index.html', 'business.html']) {
    const text = seen(load(name, NOW));
    assert.match(text, /1 to 4 seats \$19\.99 per seat/, name);
    assert.match(text, /5 (or more|to 100) seats \$14\.99 per seat/, name);
    assert.doesNotMatch(read(name), /\$20\b|\$45\b|seats? minimum/i, name);
  }
});

test('home page: the Business card sends people to the Business page to pick seats', () => {
  const doc = load('index.html', NOW);
  assert.equal(doc.getElementById('bizSeats').href, '/business#seats');
  assert.ok(parse(read('business.html'), 'business.html').getElementById('seats'));
});

const SEAT_BUTTONS = {
  buyOutlookFew: 'Buy 1 to 4 Outlook seats',
  buyGmailFew: 'Buy 1 to 4 Gmail + Outlook seats',
  buyOutlookMany: 'Buy 5 or more Outlook seats',
  buyGmailMany: 'Buy 5 or more Gmail + Outlook seats',
};

test('Business page: one button for each kind of seat at each price', () => {
  const doc = load('business.html', NOW);
  for (const [id, label] of Object.entries(SEAT_BUTTONS)) {
    const button = doc.getElementById(id);
    assert.ok(button, id);
    assert.equal(squash(button.textContent), label);
  }
});

// Until the owner says yes to the new Stripe links, the buttons open the
// contact form. Put the four links in, then drop the todo.
test('Business page: every seat button opens its own Stripe checkout', { todo: 'needs the four new Stripe links' }, () => {
  const doc = load('business.html', NOW);
  const links = Object.keys(SEAT_BUTTONS).map((id) => doc.getElementById(id).href);
  for (const href of links) assert.match(href, /^https:\/\/buy\.stripe\.com\/\w+$/);
  assert.equal(new Set(links).size, links.length);
});

test('the Add Gmail page, which the desktop app links to, sells nothing and says who to email', () => {
  for (const search of ['', '?license=lic_0123456789abcdef01234567']) {
    const doc = load('upgrade.html', NOW, search);
    const text = seen(doc);
    assert.match(text, /one license/i);
    assert.match(text, /\$19\.99/);
    assert.match(text, /support@inboxocd\.com/);
    for (const a of doc.querySelectorAll('a')) assert.doesNotMatch(a.href, /stripe\.com/);
  }
});

test('the same iPhone, Mac and Gmail wording on every page that has it', () => {
  const STORE = 'https://apps.apple.com/us/app/inbox-ocd/id6821295529';
  for (const name of PAGES) {
    const html = read(name);
    const doc = parse(html, name);
    const text = squash(visibleText(doc.body));
    for (const a of doc.querySelectorAll('a')) {
      if (/apps\.apple\.com/.test(a.href)) assert.equal(a.href, STORE, name);
    }
    if (html.includes(STORE)) assert.match(text, /free on the App Store/, name + ' says the iPhone app is free on the App Store');
    assert.doesNotMatch(text, /macOS 11\+/, name);
    for (const m of text.matchAll(/Apple silicon \(M1 or newer\)[^.]*/g)) assert.match(m[0], /macOS 11 or later/, name);
    // A page that sells the license for Gmail says Google limits it for now.
    if (/Gmail \+ Outlook in one inbox/.test(text) && PRICED.includes(name) && name !== 'upgrade.html') assert.match(text, /only a limited number of Gmail accounts can connect for now/, name);
    assert.doesNotMatch(text, /Gmail and Outlook (together|in one inbox)/, name);
  }
});

test('the home page names the shipped desktop features', () => {
  const text = seen(load('index.html', NOW));
  for (const phrase of ['Inbox X-Ray', 'New senders wait at the door', 'Follow-ups', 'Watching for', 'Accounts vault', 'Storage rescue', 'Gmail + Outlook in one inbox', 'Touch ID or Windows Hello', 'clears from the clipboard', 'Every batch it files is written down in a list', 'biggest emails']) {
    assert.ok(text.includes(phrase), phrase);
  }
});

test('iPhone pages show no license price, no pricing link and skip pricing.js', () => {
  assert.ok(IPHONE.length > 0);
  for (const name of IPHONE) {
    const html = read(name);
    const doc = parse(html, name);
    assert.equal(doc.querySelector('script[src=pricing.js]'), null, name);
    assert.equal(doc.querySelectorAll('[data-price]').length, 0, name);
    for (const a of doc.querySelectorAll('a')) assert.doesNotMatch(a.href, /#pricing|\/upgrade|buy\.stripe\.com/, name);
    assert.doesNotMatch(seen(load(name, NOW)), /\$\d/, name);
    for (const s of doc.querySelectorAll('script[type=application/ld+json]')) assert.doesNotMatch(s.textContent, /\$\d/, name);
  }
});

test('App Store boxes on any page carry no license price', () => {
  for (const name of PAGES) {
    const doc = parse(read(name), name);
    const boxes = doc.querySelectorAll('section').filter((el) => /\bcta-box\b/.test(el.getAttribute('class') || ''));
    for (const box of boxes) {
      const store = box.querySelectorAll('a').some((a) => /apps\.apple\.com/.test(a.href));
      if (!store) continue;
      assert.doesNotMatch(squash(box.textContent), /\$\d/, name + ': App Store box shows a price');
      assert.equal(box.querySelectorAll('a').filter((a) => /#pricing|buy\.stripe\.com/.test(a.href)).length, 0, name);
    }
  }
});

test('FAQ JSON-LD states only the one price', () => {
  for (const name of PAGES) {
    const doc = parse(read(name), name);
    for (const s of doc.querySelectorAll('script[type=application/ld+json]')) {
      const data = JSON.parse(s.textContent);
      for (const item of [].concat(data)) {
        if (item['@type'] !== 'FAQPage') continue;
        for (const q of item.mainEntity) {
          const text = q.acceptedAnswer.text;
          for (const m of text.matchAll(/\$\d+(\.\d+)?/g)) assert.equal(m[0], P.price(), name);
        }
      }
    }
  }
});

test('home page JSON-LD has one offer at the price in pricing.js', () => {
  const doc = parse(read('index.html'), 'index.html');
  const data = JSON.parse(doc.querySelector('script[type=application/ld+json]').textContent);
  const app = data.find((d) => d['@type'] === 'SoftwareApplication');
  assert.equal(app.offers['@type'], 'Offer');
  assert.equal(app.offers.price, P.license);
  assert.equal(app.offers.priceCurrency, 'USD');
});

test('the price card says who they are for, the trial, and who sells', () => {
  const doc = load('index.html', NOW);
  // The trial works with Outlook only, so the card says so.
  assert.match(squash(doc.getElementById('planLicense').textContent), /For Mac and Windows\. Try it free for 14 days first with Outlook, no card\./);
  const trust = squash(doc.getElementById('trustLine').textContent);
  assert.match(trust, /Sold by Inbox OCD\. Payments are processed by Stripe\./);
  assert.match(trust, /support@inboxocd\.com/);
  assert.ok(doc.getElementById('trustLine').querySelectorAll('a').some((a) => a.href === '/terms'));
  assert.ok(doc.getElementById('trustLine').querySelectorAll('a').some((a) => a.href === '/terms#refunds' && /14-day full refund/.test(a.textContent)));
});

test('every refund promise says 14 days, a full refund, and to email support', () => {
  const PROMISE = /within 14 days of buying for a full refund/;
  const terms = parse(read('terms.html'), 'terms.html');
  const anchor = terms.getElementById('refunds');
  assert.ok(anchor, 'terms.html has #refunds');
  assert.match(squash(anchor.textContent), /One-time licenses\./);
  assert.match(squash(anchor.textContent), /email support@inboxocd\.com within 14 days of buying for a full refund/);
  for (const name of PAGES) {
    const doc = parse(read(name), name);
    const text = squash(visibleText(doc.body));
    assert.doesNotMatch(text, /money-back/i, name + ' uses the refund wording from the terms');
    // Sentences that promise a refund (privacy.html only says Stripe reports refunds,
    // and terms.html's subscription bullets cover unused time and chargebacks).
    // Sentences end at . ? or ! followed by a space, so the email address stays whole.
    for (const sentence of text.split(/(?<=[.?!])\s+/)) {
      // "14-day full refund." alone is the link to the terms, checked below.
      if (!/full refund/i.test(sentence) || sentence === '14-day full refund.') continue;
      assert.match(sentence, PROMISE, name + ': ' + sentence);
      assert.match(sentence, /support@inboxocd\.com/, name + ': ' + sentence);
    }
    if (/14-day full refund/.test(text)) assert.ok(doc.querySelectorAll('a').some((a) => a.href === '/terms#refunds'), name);
  }
});

test('thanks.html tells buyers to save the key and offers a text-file download', () => {
  // #ready stays hidden until the claim poll returns, so check its markup
  // directly rather than visibleText(body).
  const html = read('thanks.html');
  const doc = parse(html, 'thanks.html');
  const ready = squash(doc.getElementById('ready').textContent);
  assert.match(ready, /Copy your key and save it now\. We also email it to the address you used at checkout\. If you don't see it in a few minutes, check your Junk or Spam folder\./);
  assert.doesNotMatch(html, /don't email/);
  assert.doesNotMatch(ready, /It's also emailed|Bookmark this page/);
  assert.match(html, /Copy your keys and save them now\./);
  assert.match(html, /We also email them to the address you used at checkout/);
  assert.match(ready, /Download key as a text file/);
  assert.match(squash(doc.getElementById('lost').textContent), /Lost your key\? Enter the email you used at checkout/);
  assert.ok(doc.getElementById('downloadKey'), 'download-key button');
  assert.match(html, /createObjectURL/);
  assert.match(ready, /Settings → Plan → Enter license key/);
  // v0.1.100+ says Unlock; older builds say Unlock Gmail — same button.
  assert.match(ready, /Paste it and click Unlock \(older versions say Unlock Gmail — same button\)\./);
  assert.ok(doc.getElementById('stepConnect'), 'per-license Connect step');
  const allKeysText = doc.getElementById('allKeysText');
  assert.ok(allKeysText, 'keys-only node for Copy-all clipboard fallback');
  assert.equal(allKeysText.getAttribute('aria-hidden'), 'true');
  assert.match(html, /getElementById\('allKeysText'\)\.textContent = allKeys\.join\('\\n'\)/);
  assert.match(html, /copy\(allKeys\.join\('\\n'\), this, document\.getElementById\('allKeysText'\)\)/);
  assert.match(html, /#allKeysText \{ white-space:pre; \}/);
  assert.match(html, /Press Cmd\/Ctrl\+C to copy/);
});

// Runs thanks.html's script with no session id (the "missing" state) against
// stand-in elements, then submits the lost-key form.
async function submitLostKey(respond) {
  const html = read('thanks.html');
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const elements = {};
  const el = (id) => elements[id] ??= {
    hidden: true, textContent: '', value: ' buyer@example.com ', listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
  };
  const calls = [];
  createRequire(import.meta.url)('node:vm').runInNewContext(script, {
    document: { getElementById: el },
    location: { search: '' },
    URLSearchParams,
    fetch: async (url, init) => { calls.push({ url, init }); return respond(); },
  });
  let prevented = false;
  el('lostForm').listeners.submit({ preventDefault: () => { prevented = true; } });
  await new Promise((resolve) => setImmediate(resolve));
  return { el, calls, prevented };
}

test('thanks.html lost-key form posts the address to /license/resend', async () => {
  const { el, calls, prevented } = await submitLostKey(() => ({ ok: true }));
  assert.ok(prevented);
  assert.equal(el('lost').hidden, false);
  assert.equal(calls[0].url, 'https://api.inboxocd.com/license/resend');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), { email: 'buyer@example.com' });
  assert.match(el('lostStatus').textContent, /^If that address was used to buy a license/);
  assert.equal(el('lostSend').disabled, false);
  assert.doesNotMatch(read('thanks.html'), /innerHTML/);
});

test('thanks.html lost-key form shows the server message, or a fallback', async () => {
  const limited = await submitLostKey(() => ({ ok: false, json: async () => ({ message: 'Try again in an hour.' }) }));
  assert.equal(limited.el('lostStatus').textContent, 'Try again in an hour.');
  const offline = await submitLostKey(() => { throw new Error('offline'); });
  assert.match(offline.el('lostStatus').textContent, /support@inboxocd\.com/);
});

// Google caps how many Gmail accounts can connect until its review is done,
// and work accounts are often blocked, so Gmail seats can't be sold silently.
test('Gmail seats say Google is still reviewing the app, next to the buy button', () => {
  for (const [name, start, end] of [['business.html', 'Gmail + Outlook</h3>', 'id="buyGmailFew"'], ['index.html', '<h3>Business</h3>', 'id="bizSeats"']]) {
    const page = readFileSync(new URL('../' + name, import.meta.url), 'utf8');
    const card = page.slice(page.indexOf(start), page.indexOf(end));
    assert.ok(card.length > start.length, name);
    assert.match(card, /Google is still reviewing Inbox OCD/, name);
    assert.match(card, /work Google accounts/i, name);
  }
});

// The privacy page says Microsoft sign-ins can stay unencrypted when the
// computer's secure storage can't be reached.
test('the business page does not promise more than the privacy page about sign-ins', () => {
  const page = readFileSync(new URL('../business.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /token is locked with/);
  assert.match(page, /when that storage is available/);
});

// index.html has no general link color, so a link in a paragraph without a
// class falls back to the browser's dark blue on the near-black page.
test('links in home page paragraphs carry a readable color class', () => {
  const doc = parse(read('index.html'), 'index.html');
  const footer = doc.querySelectorAll('footer').flatMap((f) => [...f.querySelectorAll('a')]); // colored by `footer a`
  for (const p of doc.querySelectorAll('p')) {
    for (const a of p.querySelectorAll('a')) if (!footer.includes(a)) assert.match(a.getAttribute('class') || '', /accent|muted|cta/, a.textContent);
  }
});
