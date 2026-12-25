// The rules of the app. `repo` stores the data (MongoDB, or memory in the demo
// and tests) and `notify` posts to Slack.
import { isDate, addDays, countDays, showRange } from './quota.js';

export class AppError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const slackSafe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const cleanName = (value) => {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 60) throw new AppError('Enter a name of up to 60 characters.');
  return name;
};

const quota = (value, max, label) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > max || n * 2 !== Math.round(n * 2)) {
    throw new AppError(`${label} must be between 0 and ${max}, in steps of half a day.`);
  }
  return n;
};

export const newUser = (id, name) => ({
  id, name, yearly: null, monthly: null, worksSaturday: false,
  needsApproval: false, approverId: null,
});

const publicUser = ({ id, name, yearly, monthly, worksSaturday, needsApproval, approverId }) =>
  ({ id, name, yearly, monthly, worksSaturday, needsApproval, approverId });

export function createService({ repo, notify, today, newId, slackOn }) {
  const getUser = async (id) => {
    const [user] = await repo.find('users', { id });
    if (!user) throw new AppError('Sign in again.', 401);
    return user;
  };
  const announce = (user, leave) =>
    notify(`${slackSafe(user.name)} is on holiday ${leave.from === leave.to ? 'on' : 'from'} ${showRange(leave)}.`);

  return {
    async state(meId) {
      await getUser(meId);
      const [users, leaves, officeHolidays] = await Promise.all([
        repo.find('users', {}), repo.find('leaves', {}), repo.find('officeHolidays', {}),
      ]);
      return {
        meId, today: today(), slackOn,
        users: users.map(publicUser).sort((a, b) => a.name.localeCompare(b.name)),
        leaves: leaves.sort((a, b) => a.from.localeCompare(b.from)),
        officeHolidays: officeHolidays.sort((a, b) => a.date.localeCompare(b.date)),
      };
    },

    async saveSettings(meId, input) {
      await getUser(meId);
      const needsApproval = input.needsApproval === true;
      let approverId = null;
      if (needsApproval) {
        approverId = String(input.approverId || '');
        const [approver] = approverId ? await repo.find('users', { id: approverId }) : [];
        if (!approver || approverId === meId) throw new AppError('Choose a teammate who approves your holidays.');
      }
      await repo.update('users', { id: meId }, {
        name: cleanName(input.name),
        yearly: quota(input.yearly, 366, 'Yearly quota'),
        monthly: quota(input.monthly, 31, 'Monthly quota'),
        worksSaturday: input.worksSaturday === true,
        needsApproval, approverId,
      });
      return {};
    },

    async addLeave(meId, input) {
      const me = await getUser(meId);
      const { from, to } = input;
      if (!isDate(from) || !isDate(to)) throw new AppError('Choose a first and last day.');
      if (to < from) throw new AppError('The last day is before the first day.');
      if (to > addDays(from, 365)) throw new AppError('A holiday can be up to one year long.');
      const half = input.half === true;
      if (half && from !== to) throw new AppError('A half day needs the same first and last day.');

      const mine = await repo.find('leaves', { userId: meId });
      const clash = mine.find((l) => l.status !== 'declined' && l.from <= to && l.to >= from);
      if (clash) throw new AppError(`You already have a holiday on ${showRange(clash)}.`);

      const leave = {
        id: newId(), userId: meId, from, to, half,
        status: me.needsApproval ? 'pending' : 'booked',
        approverId: me.needsApproval ? me.approverId : null,
      };
      if (!countDays(leave, me, await repo.find('officeHolidays', {}))) {
        throw new AppError('Those dates are already days off, so they need no holiday.');
      }
      await repo.insert('leaves', leave);
      // Old holidays are added to correct the count, so the team isn't told.
      const tell = leave.status === 'booked' && to >= today();
      return { status: leave.status, slack: tell ? await announce(me, leave) : null };
    },

    async removeLeave(meId, id) {
      const me = await getUser(meId);
      const [leave] = await repo.find('leaves', { id: String(id), userId: meId });
      if (!leave) throw new AppError('That holiday no longer exists.', 404);
      await repo.remove('leaves', { id: leave.id });
      const tell = leave.status === 'booked' && leave.to >= today();
      return {
        slack: tell ? await notify(`${slackSafe(me.name)} cancelled their holiday: ${showRange(leave)}.`) : null,
      };
    },

    async decide(meId, id, approve) {
      await getUser(meId);
      const [leave] = await repo.find('leaves', { id: String(id) });
      if (!leave || leave.approverId !== meId) throw new AppError('That request is not yours to answer.', 403);
      const changed = await repo.update('leaves', { id: leave.id, status: 'pending' },
        { status: approve === true ? 'booked' : 'declined' });
      if (!changed) throw new AppError('That request was already answered.', 409);
      if (approve !== true || leave.to < today()) return { slack: null };
      return { slack: await announce(await getUser(leave.userId), leave) };
    },

    async addOfficeHoliday(meId, input) {
      await getUser(meId);
      if (!isDate(input.date)) throw new AppError('Choose a date.');
      const name = cleanName(input.name);
      const [same] = await repo.find('officeHolidays', { date: input.date });
      if (same) throw new AppError(`${same.name} is already on that date.`);
      await repo.insert('officeHolidays', { id: newId(), date: input.date, name });
      return {};
    },

    async removeOfficeHoliday(meId, id) {
      await getUser(meId);
      await repo.remove('officeHolidays', { id: String(id) });
      return {};
    },
  };
}
