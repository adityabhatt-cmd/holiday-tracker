/** Posts to a Slack incoming webhook. A Slack problem never blocks a holiday. */
export const slackNotifier = (url) => async (text) => {
  if (!url) return 'off';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return 'sent';
    console.error('Slack refused the message:', res.status);
  } catch (err) {
    console.error('Slack could not be reached:', err.name);
  }
  return 'failed';
};
