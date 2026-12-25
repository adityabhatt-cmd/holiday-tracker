import { MongoClient } from 'mongodb';
import { createApp } from './app.js';
import { mongoRepo, mongoUri, prepareIndexes } from './mongoRepo.js';
import { slackNotifier } from './slack.js';

const { MONGODB_URI, MONGODB_PASSWORD, TEAM_CODE, SLACK_WEBHOOK_URL, PORT = 3000, TIME_ZONE, NODE_ENV } = process.env;
if (!MONGODB_URI || !TEAM_CODE) {
  console.error('Set MONGODB_URI and TEAM_CODE. See README.md.');
  process.exit(1);
}

const client = await new MongoClient(mongoUri(MONGODB_URI, MONGODB_PASSWORD)).connect();
const db = client.db('holiday-tracker-db');
await prepareIndexes(db);
createApp({
  repo: mongoRepo(db),
  notify: slackNotifier(SLACK_WEBHOOK_URL),
  slackOn: Boolean(SLACK_WEBHOOK_URL),
  teamCode: TEAM_CODE.trim(),
  secure: NODE_ENV === 'production',
  timeZone: TIME_ZONE || undefined,
}).listen(PORT, () => console.log(`Holiday tracker is running on port ${PORT}`));
