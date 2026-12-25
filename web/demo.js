// The demo runs the real rules (shared/service.js) in the browser, with
// made-up people. Slack messages are listed on screen instead of being sent.
import { createService, newUser } from '../shared/service.js';
import { memoryRepo } from '../shared/memoryRepo.js';

const KEY = 'holiday-tracker-demo';

function sample() {
  const u = (id, name, x) => ({ ...newUser(id, name), ...x });
  const l = (id, userId, from, to, x) => ({ id, userId, from, to, half: false, status: 'booked', approverId: null, ...x });
  return {
    me: 'meera',
    slack: [],
    users: [
      u('meera', 'Meera Nair', { yearly: 18, monthly: 2 }),
      u('rohan', 'Rohan Desai', { yearly: 15, monthly: 3, needsApproval: true, approverId: 'meera' }),
      u('sana', 'Sana Qureshi', { yearly: 24, monthly: null, worksSaturday: true }),
      u('dev', 'Dev Malhotra', { yearly: null, monthly: 1.5 }),
    ],
    leaves: [
      l('l1', 'meera', '2026-03-05', '2026-03-06'), l('l2', 'meera', '2026-05-18', '2026-05-20'),
      l('l3', 'meera', '2026-08-14', '2026-08-14'), l('l4', 'meera', '2026-11-09', '2026-11-10'),
      l('l5', 'meera', '2026-12-04', '2026-12-04', { half: true }), l('l6', 'meera', '2027-01-14', '2027-01-15'),
      l('l7', 'rohan', '2026-06-01', '2026-06-05'), l('l8', 'rohan', '2026-10-19', '2026-10-21'),
      l('l9', 'rohan', '2027-01-04', '2027-01-06', { status: 'pending', approverId: 'meera' }),
      l('l10', 'sana', '2026-04-06', '2026-04-11'), l('l11', 'sana', '2026-12-28', '2027-01-02'),
      l('l12', 'dev', '2026-12-21', '2026-12-21'),
    ],
    officeHolidays: [
      { id: 'h1', date: '2026-12-25', name: 'Christmas' },
      { id: 'h2', date: '2027-01-26', name: 'Republic Day' },
    ],
  };
}

export function createDemo() {
  let data;
  try { data = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage is blocked or empty */ }
  if (!data?.users) data = sample();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* lasts until the page closes */ } };
  const d = new Date();
  const today = () => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const service = createService({
    repo: memoryRepo(data, save),
    notify: async (text) => { data.slack.unshift(text); save(); return 'demo'; },
    today, slackOn: false,
    newId: () => Math.random().toString(36).slice(2) + Date.now().toString(36),
  });
  const as = (fn) => (...args) => service[fn](data.me, ...args);
  return {
    state: async () => ({ ...(await service.state(data.me)), slackLog: [...data.slack] }),
    saveSettings: as('saveSettings'), addLeave: as('addLeave'), removeLeave: as('removeLeave'),
    decide: as('decide'), addOfficeHoliday: as('addOfficeHoliday'), removeOfficeHoliday: as('removeOfficeHoliday'),
    switchUser: (id) => { data.me = id; save(); },
    reset: () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } Object.assign(data, sample()); },
  };
}
