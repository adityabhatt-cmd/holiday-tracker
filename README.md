# Holiday tracker

Each person sets a yearly quota, a monthly quota, or both. They add a holiday, the app shows what is left, and Slack gets a message with the dates. Approval is off unless a person turns it on and picks a teammate.

Demo with made-up people: https://adityabhatt-cmd.github.io/holiday-tracker/ (built from `docs/`).

Web app for phone and laptop: React, Node.js (Express), MongoDB.

## Run it

Needs Node 20 or newer and a MongoDB address.

```
npm install
npm run build
MONGODB_URI="mongodb://..." TEAM_CODE="pick-a-code" npm start
```

Open http://localhost:3000. `npm test` runs the tests. `npm run build:demo` makes `dist-demo/index.html`, a demo (copy it to `docs/index.html` to update the public one) with made-up people that needs no server.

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
