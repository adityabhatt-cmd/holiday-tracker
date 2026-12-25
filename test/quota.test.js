import test from 'node:test';
import assert from 'node:assert/strict';
import { countDays, daysByMonth, usage, overQuota, isDate, showRange } from '../shared/quota.js';

const user = { id: 'a', yearly: 10, monthly: 2, worksSaturday: false };
const L = (from, to, extra = {}) => ({ id: from, userId: 'a', status: 'booked', from, to, ...extra });

test('weekends and office holidays use no quota', () => {
  assert.equal(countDays(L('2027-01-22', '2027-01-27'), user, []), 4);
  assert.equal(countDays(L('2027-01-22', '2027-01-27'), user, [{ date: '2027-01-26' }]), 3);
  assert.equal(countDays(L('2027-01-22', '2027-01-27'), { ...user, worksSaturday: true }, []), 5);
});
test('half day counts as 0.5', () => assert.equal(countDays(L('2027-01-04', '2027-01-04', { half: true }), user, []), 0.5));
test('a holiday across new year is split between months and years', () => {
  const l = L('2026-12-30', '2027-01-04');
  assert.deepEqual(daysByMonth(l, user, []), { '2026-12': 2, '2027-01': 2 });
  assert.equal(usage(user, [l], [], 2026).left, 8);
  assert.equal(usage(user, [l], [], 2027).left, 8);
});
test('pending does not reduce what is left, declined is ignored', () => {
  const u = usage(user, [L('2027-02-01', '2027-02-01', { status: 'pending' }), L('2027-02-02', '2027-02-02', { status: 'declined' })], [], 2027);
  assert.equal(u.left, 10); assert.equal(u.pending, 1);
});
test('over quota reports month and year; no quota means no limit', () => {
  assert.deepEqual(overQuota(L('2027-03-01', '2027-03-12'), { ...user, yearly: 9 }, [], []),
    [{ period: '2027', by: 1 }, { period: '2027-03', by: 8 }]);
  assert.deepEqual(overQuota(L('2027-03-01', '2027-03-12'), { ...user, yearly: null, monthly: null }, [], []), []);
});
test('dates', () => {
  assert.equal(isDate('2027-02-29'), false); assert.equal(isDate('2028-02-29'), true); assert.equal(isDate({ $ne: 1 }), false);
  assert.equal(showRange(L('2026-12-30', '2027-01-04')), '30 Dec 2026 to 4 Jan 2027');
});
