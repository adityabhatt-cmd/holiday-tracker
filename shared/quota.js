// Leave counting. Used by the server and the browser, so both always agree.
// Dates are plain "YYYY-MM-DD" strings, so time zones never shift a day.

export const isDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
};

export const addDays = (date, n) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const isWorkday = (date, user, officeDays) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (day === 0 || (day === 6 && !user.worksSaturday)) return false;
  return !officeDays.has(date);
};

/** Quota days a leave uses, grouped by month: { "2027-01": 2 } */
export function daysByMonth(leave, user, officeHolidays) {
  const officeDays = new Set(officeHolidays.map((h) => h.date));
  const out = {};
  for (let d = leave.from; d <= leave.to; d = addDays(d, 1)) {
    if (!isWorkday(d, user, officeDays)) continue;
    const month = d.slice(0, 7);
    out[month] = (out[month] || 0) + (leave.half ? 0.5 : 1);
  }
  return out;
}

export const countDays = (leave, user, officeHolidays) =>
  Object.values(daysByMonth(leave, user, officeHolidays)).reduce((a, b) => a + b, 0);

/** Booked days use quota. Days waiting for approval are counted separately. */
export function usage(user, leaves, officeHolidays, year) {
  const months = Array.from({ length: 12 }, (_, i) => ({
    key: `${year}-${String(i + 1).padStart(2, '0')}`, booked: 0, pending: 0,
  }));
  for (const leave of leaves) {
    if (leave.userId !== user.id) continue;
    if (leave.status !== 'booked' && leave.status !== 'pending') continue;
    const by = daysByMonth(leave, user, officeHolidays);
    for (const m of months) m[leave.status] += by[m.key] || 0;
  }
  const sum = (k) => months.reduce((a, m) => a + m[k], 0);
  const booked = sum('booked');
  return {
    months, booked, pending: sum('pending'),
    left: user.yearly == null ? null : user.yearly - booked,
    leftIn: (key) => user.monthly == null ? null
      : user.monthly - (months.find((m) => m.key === key)?.booked || 0),
  };
}

/** Quotas a new leave would go over. The app warns about these; it never blocks. */
export function overQuota(leave, user, leaves, officeHolidays) {
  const by = daysByMonth(leave, user, officeHolidays);
  const others = leaves.filter((l) => l.id !== leave.id);
  const over = [];
  for (const year of new Set(Object.keys(by).map((k) => k.slice(0, 4)))) {
    const u = usage(user, others, officeHolidays, year);
    const months = Object.entries(by).filter(([k]) => k.startsWith(year));
    const total = months.reduce((a, [, n]) => a + n, 0) + u.booked + u.pending;
    if (user.yearly != null && total > user.yearly) {
      over.push({ period: year, by: total - user.yearly });
    }
    for (const [key, n] of months) {
      const m = u.months.find((x) => x.key === key);
      const sum = n + m.booked + m.pending;
      if (user.monthly != null && sum > user.monthly) over.push({ period: key, by: sum - user.monthly });
    }
  }
  return over;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (key) => MON[+key.slice(5, 7) - 1];
export const showDate = (s) => `${+s.slice(8)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
export function showRange({ from, to, half }) {
  if (from === to) return showDate(from) + (half ? ' (half day)' : '');
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${sameYear ? showDate(from).slice(0, -5) : showDate(from)} to ${showDate(to)}`;
}
