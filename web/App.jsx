import React, { useCallback, useEffect, useRef, useState } from 'react';
import { countDays, usage, overQuota, monthName, showDate, showRange, isDate, addDays } from '../shared/quota.js';

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
const SLACK_RESULT = {
  sent: ' The team was told on Slack.',
  failed: ' The Slack message could not be sent, so tell the team yourself.',
  demo: ' See the Slack message below.',
};

export default function App({ api }) {
  const [state, setState] = useState(null);
  const [signedOut, setSignedOut] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('mine');
  const [toast, setToast] = useState(null);
  const timer = useRef();

  const say = useCallback((text, bad = false) => {
    clearTimeout(timer.current);
    setToast({ text, bad });
    timer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const load = useCallback(async () => {
    try {
      setState(await api.state());
      setSignedOut(false);
      setError('');
    } catch (err) {
      if (err.status === 401) { setState(null); setSignedOut(true); } else setError(err.message);
    }
  }, [api]);

  useEffect(() => {
    load();
    const onShow = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [load]);

  // Runs one change, reloads, and shows the result. Returns true when it worked.
  const act = async (change, done) => {
    try {
      const result = await change();
      await load();
      const text = typeof done === 'function' ? done(result) : done;
      say(text + (SLACK_RESULT[result?.slack] || ''), result?.slack === 'failed');
      return true;
    } catch (err) {
      if (err.status === 401) await load(); else say(err.message, true);
      return false;
    }
  };

  if (signedOut) return <SignIn api={api} onDone={load} />;
  if (!state) {
    return <main className="plain">{error
      ? <><p role="alert">{error}</p><button className="primary" onClick={load}>Try again</button></>
      : <p>Loading…</p>}</main>;
  }

  const me = state.users.find((u) => u.id === state.meId);
  const waiting = state.leaves.filter((l) => l.status === 'pending' && l.approverId === me.id);
  const props = { state, me, act, api };
  const Page = { mine: Mine, team: Team, settings: Settings }[tab];

  return (
    <>
      {__DEMO__ && (
        <div className="demo">
          <label>Demo, viewing as{' '}
            <select value={me.id} onChange={(e) => { api.switchUser(e.target.value); load(); }}>
              {state.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <button onClick={() => { api.reset(); load(); say('The demo is back to its sample data.'); }}>Reset</button>
        </div>
      )}
      <nav aria-label="Pages">
        {[['mine', 'My holidays'], ['team', 'Team'], ['settings', 'Settings']].map(([id, label]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); window.scrollTo(0, 0); }}>
            {label}{id === 'team' && waiting.length > 0 && <b className="count" aria-label={`${waiting.length} waiting`}>{waiting.length}</b>}
          </button>
        ))}
      </nav>
      <main><Page key={me.id + tab} {...props} waiting={waiting} goSettings={() => setTab('settings')} /></main>
      <div className={`toast${toast ? ' on' : ''}${toast?.bad ? ' bad' : ''}`} role="status">{toast?.text}</div>
    </>
  );
}

function SignIn({ api, onDone }) {
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api[joining ? 'signup' : 'login'](Object.fromEntries(new FormData(e.target)));
      await onDone();
    } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <main className="plain">
      <h1>Holiday tracker</h1>
      <p>Set your quota, add your holidays, and see how many days you have left.</p>
      <form className="sheet" onSubmit={submit}>
        {joining && <label>Your name<input name="name" required maxLength="60" autoComplete="name" /></label>}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength="8" autoComplete={joining ? 'new-password' : 'current-password'} /></label>
        {joining && <label>Team code<input name="teamCode" required autoComplete="off" /><small>Your team lead has this.</small></label>}
        {error && <p className="warn" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{joining ? 'Create account' : 'Sign in'}</button>
      </form>
      <button className="link" onClick={() => { setJoining(!joining); setError(''); }}>
        {joining ? 'I already have an account' : 'I am new here, create an account'}
      </button>
    </main>
  );
}

function Mine({ state, me, act, api, goSettings }) {
  const thisYear = +state.today.slice(0, 4);
  const [year, setYear] = useState(thisYear);
  const u = usage(me, state.leaves, state.officeHolidays, year);
  const now = usage(me, state.leaves, state.officeHolidays, thisYear);
  const monthKey = state.today.slice(0, 7);
  const list = state.leaves.filter((l) => l.userId === me.id && (l.from.startsWith(year) || l.to.startsWith(year)));
  const noQuota = me.yearly == null && me.monthly == null;

  return (
    <>
      <header className="balance">
        {noQuota ? (
          <div><p>Set your quota to see how many days you have left.</p><button className="primary" onClick={goSettings}>Set my quota</button></div>
        ) : (
          <>
            <Left n={now.left} label={`left in ${thisYear}`} of={me.yearly} />
            <Left n={now.leftIn(monthKey)} label={`left in ${monthName(monthKey)}`} of={me.monthly} />
          </>
        )}
      </header>
      <div className="columns">
        <AddLeave {...{ state, me, act, api }} onAdded={(from) => setYear(+from.slice(0, 4))} />
        <section>
          <div className="yearbar">
            <button aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
            <h2>{year}</h2>
            <button aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
            <span>{days(u.booked)} booked{u.left != null && (u.left < 0 ? `, ${days(-u.left)} over` : `, ${days(u.left)} left`)}</span>
          </div>
          <YearCard u={u} monthly={me.monthly} current={monthKey} />
          <p className="key">{me.monthly != null && <span><i className="free" />Free</span>}<span><i className="used" />Booked</span>{u.pending > 0 && <span><i className="wait" />Waiting</span>}{me.monthly != null && <span><i className="over" />Over quota</span>}</p>
          {list.length === 0 && <p className="empty">No holidays in {year} yet.</p>}
          <ul className="rows">
            {list.map((l) => (
              <li key={l.id}>
                <div><strong>{showRange(l)}</strong>
                  <span>{days(countDays(l, me, state.officeHolidays))}{l.status === 'pending' && `, waiting for ${state.users.find((x) => x.id === l.approverId)?.name || 'approval'}`}{l.status === 'declined' && ', declined'}</span>
                </div>
                <Confirm label={l.status === 'booked' && l.to >= state.today ? 'Cancel' : 'Remove'} name={showRange(l)}
                  onYes={() => act(() => api.removeLeave(l.id), 'Holiday removed.')} />
              </li>
            ))}
          </ul>
        </section>
      </div>
      {__DEMO__ && <SlackPreview log={state.slackLog} />}
    </>
  );
}

const Left = ({ n, label, of }) => n == null ? null : (
  <div className="left"><b>{Math.abs(n)}</b><span>{n < 0 ? label.replace('left', 'over') : label}<small>quota {of}</small></span></div>
);

/** One box per month. Each used day is a punched hole; marigold dots are still free. */
function YearCard({ u, monthly, current }) {
  return (
    <ol className="year">
      {u.months.map((m) => {
        const used = m.booked + m.pending;
        const slots = Math.ceil(Math.max(used, monthly ?? 0));
        const text = `${monthName(m.key)}: ${days(m.booked)} booked${m.pending ? `, ${days(m.pending)} waiting` : ''}${monthly != null ? `, quota ${monthly}` : ''}`;
        return (
          <li key={m.key} className={m.key === current ? 'now' : ''} aria-label={text}>
            <span>{monthName(m.key)}</span>
            <i className="dots">
              {Array.from({ length: Math.min(slots, 31) }, (_, i) => {
                const fill = (n) => Math.max(0, Math.min(1, n - i));
                const kind = fill(m.booked) > 0 ? 'used' : fill(used) > 0 ? 'wait' : 'free';
                const half = kind === 'used' ? fill(m.booked) < 1 : kind === 'wait' ? fill(used) < 1 : fill(monthly) < 1;
                const over = monthly != null && i >= monthly;
                return <i key={i} className={`${kind}${half ? ' half' : ''}${over ? ' over' : ''}`} />;
              })}
            </i>
            {used > 0 && <small>{used}</small>}
          </li>
        );
      })}
    </ol>
  );
}

function AddLeave({ state, me, act, api, onAdded }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [half, setHalf] = useState(false);
  const [busy, setBusy] = useState(false);
  const last = to || from;
  const single = from && from === last;
  const leave = { userId: me.id, from, to: last, half: half && Boolean(single) };
  const valid = isDate(from) && isDate(last) && last >= from && last <= addDays(from, 365);
  const n = valid ? countDays(leave, me, state.officeHolidays) : 0;
  const over = valid ? overQuota(leave, me, state.leaves, state.officeHolidays) : [];
  const approver = me.needsApproval && state.users.find((u) => u.id === me.approverId);

  const add = async () => {
    setBusy(true);
    const ok = await act(() => api.addLeave(leave),
      (r) => r.status === 'pending' ? `Sent to ${approver?.name || 'your approver'} for approval.` : 'Holiday added.');
    setBusy(false);
    if (ok) { onAdded(from); setFrom(''); setTo(''); setHalf(false); }
  };

  return (
    <section className="sheet add">
      <h2>Add a holiday</h2>
      <div className="pair">
        <label>First day<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to && to < e.target.value) setTo(''); }} /></label>
        <label>Last day<input type="date" value={last} min={from} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {single && <label className="check"><input type="checkbox" checked={half} onChange={(e) => setHalf(e.target.checked)} />Half day only</label>}
      {valid && <p className="uses">{n ? `Uses ${days(n)}.` : 'Those dates are already days off.'}</p>}
      {over.map((o) => (
        <p className="warn" key={o.period}>This goes {days(o.by)} over your quota for {o.period.length === 4 ? o.period : `${monthName(o.period)} ${o.period.slice(0, 4)}`}. You can still add it.</p>
      ))}
      <button className="primary" disabled={!n || busy} onClick={add}>{approver ? 'Ask for approval' : 'Add holiday'}</button>
      {approver && <small>{approver.name} approves your holidays. You can turn this off in Settings.</small>}
    </section>
  );
}

function Team({ state, act, api, waiting }) {
  const year = +state.today.slice(0, 4);
  const monthKey = state.today.slice(0, 7);
  const who = (id) => state.users.find((u) => u.id === id);
  const away = state.leaves.filter((l) => l.status === 'booked' && l.to >= state.today);
  return (
    <>
      <h1>Team</h1>
      {waiting.length > 0 && (
        <section className="sheet">
          <h2>Waiting for your answer</h2>
          <ul className="rows">
            {waiting.map((l) => {
              const user = who(l.userId);
              const over = overQuota(l, user, state.leaves, state.officeHolidays);
              return (
                <li key={l.id}>
                  <div><strong>{user.name}</strong><span>{showRange(l)}, {days(countDays(l, user, state.officeHolidays))}</span>
                    {over.length > 0 && <span className="warn">Goes over their quota</span>}</div>
                  <div className="answer">
                    <button className="primary" onClick={() => act(() => api.decide(l.id, true), 'Approved.')}>Approve</button>
                    <button onClick={() => act(() => api.decide(l.id, false), 'Declined.')}>Decline</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div className="columns">
        <section>
          <h2>Away now and next</h2>
          {away.length === 0 && <p className="empty">Nobody has a holiday coming up.</p>}
          <ul className="rows">
            {away.map((l) => <li key={l.id}><div><strong>{who(l.userId).name}</strong><span>{showRange(l)}</span></div>{l.from <= state.today && <span className="tag">Away now</span>}</li>)}
          </ul>
        </section>
        <section>
          <h2>Days left</h2>
          <table>
            <thead><tr><th scope="col">Name</th><th scope="col">{monthName(monthKey)}</th><th scope="col">{year}</th></tr></thead>
            <tbody>
              {state.users.map((user) => {
                const u = usage(user, state.leaves, state.officeHolidays, year);
                const cell = (left, of) => left == null ? <span className="none">No quota</span> : <><b className={left < 0 ? 'minus' : ''}>{left}</b> of {of}</>;
                return <tr key={user.id}><th scope="row">{user.name}</th><td>{cell(u.leftIn(monthKey), user.monthly)}</td><td>{cell(u.left, user.yearly)}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
      </div>
      {__DEMO__ && <SlackPreview log={state.slackLog} />}
    </>
  );
}

function Settings({ state, me, act, api }) {
  const [f, setF] = useState({ ...me, yearly: me.yearly ?? '', monthly: me.monthly ?? '', approverId: me.approverId ?? '' });
  const [holiday, setHoliday] = useState({ date: '', name: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const others = state.users.filter((u) => u.id !== me.id);
  return (
    <>
      <h1>Settings</h1>
      <div className="columns">
        <section className="sheet">
          <h2>My quota</h2>
          <div className="pair">
            <label>Days per year<input type="number" inputMode="decimal" min="0" max="366" step="0.5" value={f.yearly} onChange={set('yearly')} placeholder="No limit" /></label>
            <label>Days per month<input type="number" inputMode="decimal" min="0" max="31" step="0.5" value={f.monthly} onChange={set('monthly')} placeholder="No limit" /></label>
          </div>
          <small>Fill in one or both. Unused days don’t move to the next month or year.</small>
          <label>My name<input value={f.name} maxLength="60" onChange={set('name')} /></label>
          <label className="check"><input type="checkbox" checked={f.worksSaturday} onChange={set('worksSaturday')} />I work on Saturdays</label>
          <label className="check"><input type="checkbox" checked={f.needsApproval} onChange={set('needsApproval')} />My holidays need approval</label>
          {f.needsApproval && (others.length
            ? <label>Who approves them<select value={f.approverId} onChange={set('approverId')}><option value="">Choose a teammate</option>{others.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            : <p className="warn">Nobody else has joined yet, so there is no one to approve them.</p>)}
          <button className="primary" onClick={() => act(() => api.saveSettings(f), 'Settings saved.')}>Save settings</button>
        </section>
        <section>
          <h2>Office holidays</h2>
          <p className="empty">Everyone is off on these dates, so they use no quota. Anyone in the team can change this list.</p>
          <ul className="rows">
            {state.officeHolidays.map((h) => (
              <li key={h.id}><div><strong>{h.name}</strong><span>{showDate(h.date)}</span></div>
                <Confirm label="Remove" name={h.name} onYes={() => act(() => api.removeOfficeHoliday(h.id), 'Office holiday removed.')} /></li>
            ))}
          </ul>
          <div className="pair">
            <label>Date<input type="date" value={holiday.date} onChange={(e) => setHoliday({ ...holiday, date: e.target.value })} /></label>
            <label>Name<input value={holiday.name} maxLength="60" onChange={(e) => setHoliday({ ...holiday, name: e.target.value })} /></label>
          </div>
          <button disabled={!holiday.date || !holiday.name.trim()} onClick={async () => {
            if (await act(() => api.addOfficeHoliday(holiday), 'Office holiday added.')) setHoliday({ date: '', name: '' });
          }}>Add office holiday</button>
          {!__DEMO__ && <p className="empty">Slack messages are {state.slackOn ? 'on' : 'off. The README explains how to turn them on'}.</p>}
          {!__DEMO__ && <button onClick={() => act(() => api.logout(), '')}>Sign out</button>}
        </section>
      </div>
    </>
  );
}

function Confirm({ label, name, onYes }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button aria-label={`${label} ${name}`} onClick={() => setAsking(true)}>{label}</button>;
  return <div className="answer"><button className="danger" autoFocus onClick={() => { setAsking(false); onYes(); }}>Yes, remove</button><button onClick={() => setAsking(false)}>Keep</button></div>;
}

const SlackPreview = ({ log }) => (
  <section className="slack">
    <h2>What Slack would show</h2>
    {log.length === 0 ? <p>Add a holiday and its message appears here. The demo sends nothing to Slack.</p>
      : <ul>{log.slice(0, 5).map((m, i) => <li key={log.length - i}>{m.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')}</li>)}</ul>}
  </section>
);
