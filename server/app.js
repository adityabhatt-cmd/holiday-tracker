import crypto from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { createService, newUser, cleanName, AppError } from '../shared/service.js';

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 60;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sameText = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}

export function createApp({ repo, notify, slackOn, teamCode, secure, timeZone = 'Asia/Kolkata', authLimit = 20 }) {
  if (!teamCode) throw new Error('teamCode is required');
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  const service = createService({ repo, notify, today, slackOn, newId: () => crypto.randomUUID() });
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // With the SameSite cookie, this stops other sites from acting as the user.
    if (req.method !== 'GET' && !req.is('application/json')) return next(new AppError('Send JSON.', 415));
    next();
  });
  api.use(express.json({ limit: '10kb' }));

  const cookie = { httpOnly: true, sameSite: 'lax', secure, path: '/' };
  const readToken = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
  const startSession = async (res, userId) => {
    const token = crypto.randomBytes(32).toString('hex');
    const maxAge = SESSION_DAYS * 864e5;
    await repo.insert('sessions', { id: sha(token), userId, expiresAt: new Date(Date.now() + maxAge) });
    res.cookie('sid', token, { ...cookie, maxAge });
  };

  const credentials = (body) => {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new AppError('Enter a valid email address.');
    if (password.length < 8 || password.length > 200) throw new AppError('The password needs at least 8 characters.');
    return { email, password };
  };
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: authLimit, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many tries. Wait 15 minutes and try again.' },
  });

  api.post('/signup', limiter, async (req, res) => {
    if (!sameText(String(req.body?.teamCode ?? '').trim(), teamCode)) throw new AppError('That team code is not right.', 403);
    const { email, password } = credentials(req.body);
    const user = { ...newUser(crypto.randomUUID(), cleanName(req.body.name)), email, password: await hashPassword(password) };
    if ((await repo.find('users', { email })).length) throw new AppError('That email already has an account. Sign in instead.', 409);
    try {
      await repo.insert('users', user);
    } catch (err) {
      if (err.code === 11000) throw new AppError('That email already has an account. Sign in instead.', 409);
      throw err;
    }
    await startSession(res, user.id);
    res.json({});
  });

  api.post('/login', limiter, async (req, res) => {
    const { email, password } = credentials(req.body);
    const [user] = await repo.find('users', { email });
    const stored = user?.password ?? await hashPassword('no such user');
    const given = await hashPassword(password, stored.split(':')[0]);
    if (!user || !sameText(given, stored)) throw new AppError('Wrong email or password.', 401);
    await startSession(res, user.id);
    res.json({});
  });

  api.post('/logout', async (req, res) => {
    const token = readToken(req);
    if (token) await repo.remove('sessions', { id: sha(token) });
    res.clearCookie('sid', cookie).json({});
  });

  api.use(async (req, res, next) => {
    const token = readToken(req);
    const [session] = token ? await repo.find('sessions', { id: sha(token) }) : [];
    if (!session || session.expiresAt < new Date()) throw new AppError('Sign in to continue.', 401);
    req.userId = session.userId;
    next();
  });

  api.get('/state', async (req, res) => res.json(await service.state(req.userId)));
  api.put('/settings', async (req, res) => res.json(await service.saveSettings(req.userId, req.body ?? {})));
  api.post('/leaves', async (req, res) => res.json(await service.addLeave(req.userId, req.body ?? {})));
  api.delete('/leaves/:id', async (req, res) => res.json(await service.removeLeave(req.userId, req.params.id)));
  api.post('/leaves/:id/decision', async (req, res) =>
    res.json(await service.decide(req.userId, req.params.id, req.body?.approve)));
  api.post('/office-holidays', async (req, res) => res.json(await service.addOfficeHoliday(req.userId, req.body ?? {})));
  api.delete('/office-holidays/:id', async (req, res) =>
    res.json(await service.removeOfficeHoliday(req.userId, req.params.id)));
  api.use((req, res, next) => next(new AppError('Not found.', 404)));

  app.use('/api', api);
  const dist = path.resolve(import.meta.dirname, '../dist');
  app.use(express.static(dist));
  app.get('/{*any}', (req, res) => res.sendFile(path.join(dist, 'index.html')));

  app.use((err, req, res, next) => {
    const known = err instanceof AppError || (err.status >= 400 && err.status < 500);
    if (!known) console.error(err);
    res.status(known ? err.status : 500)
      .json({ error: err instanceof AppError ? err.message : known ? 'That request could not be read.' : 'Something failed on the server. Try again.' });
  });
  return app;
}
