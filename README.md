# Holiday tracker

Know how many holidays you have left, and let your team know when you are away. Works on phone and laptop.

**[Open the app](https://holiday-tracker-bglx.onrender.com/)** (team members only, you need the team code) | **[Try the demo](https://adityabhatt-cmd.github.io/holiday-tracker/)** (made-up people, no sign-in)

[![Test](https://github.com/adityabhatt-cmd/holiday-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/adityabhatt-cmd/holiday-tracker/actions/workflows/ci.yml)

![My holidays on a laptop](docs/screenshots/laptop.png)

| Sign in | My holidays | Team | Settings |
|---|---|---|---|
| ![Sign in](docs/screenshots/sign-in.png) | ![My holidays](docs/screenshots/my-holidays.png) | ![Team](docs/screenshots/team.png) | ![Settings](docs/screenshots/settings.png) |

The people in the screenshots are made up.

## What it does

- **Your own quota:** set days per year, days per month, or both.
- **Days left:** add a holiday, and the app updates what is left this month and this year. Half days work too.
- **A warning, not a block:** going over your quota shows a warning, and you can still add the holiday.
- **Days off are free:** weekends and office holidays use no quota. You can count Saturday as a working day.
- **Optional approval:** off by default. Turn it on for yourself and choose the teammate who approves.
- **Team page:** who is away now and next, and everyone's days left.
- **Slack (optional):** posts "Meera Nair is on holiday from 14 Jan to 15 Jan 2027." once a webhook is added.

## How to use it

1. Open the app and tap **I am new here, create an account**. Enter your name, email, a password and the team code.
2. In **Settings**, set your quota.
3. In **My holidays**, pick the first and last day, and tap **Add holiday**.

The app is on a free plan, so the first open after a quiet time can take about a minute.

## Built with

React and Vite for the pages, Node.js and Express for the server, MongoDB Atlas for the data, and Render for hosting. GitHub Actions runs the tests on every push. The demo page is published from `docs/`; after changing the app, run `npm run build:demo` and copy `dist-demo/index.html` to `docs/index.html`.

## Run it

Needs Node 20 or newer and a MongoDB address.

```
npm install
npm run build
MONGODB_URI="mongodb://..." TEAM_CODE="pick-a-code" npm start
```

Open http://localhost:3000. `npm test` runs the tests.

## Settings

| Name | What it is |
|---|---|
| `MONGODB_URI` | Database address, from MongoDB Atlas |
| `MONGODB_PASSWORD` | The database user's password. The app puts it where `MONGODB_URI` says `<db_password>` |
| `TEAM_CODE` | People type this to create an account. Share it only with the team, and make it hard to guess |
| `SLACK_WEBHOOK_URL` | Optional. Without it, nothing is posted |
| `TIME_ZONE` | Optional, `Asia/Kolkata` by default |

Keep these in the host's settings. Never commit them.

## Host it

1. **MongoDB Atlas:** an existing cluster is fine. The app only uses a database called `holiday-tracker-db` and creates it on first start. Add a database user whose only privilege is `readWrite` on `holiday-tracker-db`, so it can't reach other apps' data. In Network Access, add Render's outbound addresses if they aren't there. Don't remove existing entries. Copy the connection string.
2. **Render:** New, Blueprint, choose this repo. `render.yaml` fills in the rest. Enter `MONGODB_URI`, `MONGODB_PASSWORD` and `TEAM_CODE` when asked.
3. Open the link Render gives you, create your account, and send the team the link and the team code.

## Turn on Slack

Create a Slack app at https://api.slack.com/apps, turn on Incoming Webhooks, add one for the team channel, and add its address as `SLACK_WEBHOOK_URL` in Render under Environment. A workspace owner may need to approve the app. The message holds only the name and dates.

## Known limits

- No "forgot password" yet.
- Unused days don't carry over.
- Everyone in the team can see everyone's dates and quotas.
- One installation is for one team.
