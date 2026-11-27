import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textSignals, parseRobots, robotsAllows } from '../lib/extract.mjs';

test('finds percentage and dollar offers, ignores non-promo percentages', () => {
  const s = textSignals('Up to 40% off sitewide. Save $300 on orders over $1,000. 100% organic cotton. 0% APR financing.');
  assert.deepEqual(s.pct, [40]);
  assert.deepEqual(s.dollars, [300]);
  assert.ok(s.perks.includes('Financing offer'));
});
test('reads promo codes, events and urgency', () => {
  const s = textSignals('Black Friday is here! Use code BFCM25 at checkout. Ends tonight.');
  assert.deepEqual(s.codes, ['BFCM25']);
  assert.deepEqual(s.events, ['Black Friday']);
  assert.equal(s.urgency, true);
});
test('respects robots.txt rules', () => {
  const rules = parseRobots('User-agent: *\nDisallow: /checkout\nAllow: /checkout/help\n');
  assert.equal(robotsAllows(rules, '/'), true);
  assert.equal(robotsAllows(rules, '/checkout/cart'), false);
  assert.equal(robotsAllows(rules, '/checkout/help'), true);
});
test('a bot-specific block wins over the general rules', () => {
  const rules = parseRobots('User-agent: *\nDisallow:\n\nUser-agent: PromoTrackerBot\nDisallow: /\n');
  assert.equal(robotsAllows(rules, '/'), false);
});
