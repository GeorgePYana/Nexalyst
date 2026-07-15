require('dotenv').config();

const path = require('path');
const { App } = require('@slack/bolt');
const { runBroadcast } = require('./broadcast');
const { loadConfig, validateConfig } = require('./config');
const { loadMembers } = require('./csv');

const config = loadConfig();
validateConfig(config);

const app = new App({
  token: config.slackBotToken,
  appToken: config.slackAppToken,
  socketMode: true,
});

let broadcastInProgress = false;

function triggerText(text) {
  return String(text || '')
    .replace(/<@[A-Z0-9]+>/gi, '')
    .trim()
    .toLowerCase();
}

function isAuthorized(userId) {
  return config.allowAnyTriggerUser || config.authorizedUserIds.has(userId);
}

async function reply(client, event, text) {
  await client.chat.postMessage({
    channel: event.channel,
    thread_ts: event.ts,
    text,
  });
}

app.event('app_mention', async ({ event, client, logger }) => {
  if (triggerText(event.text) !== config.triggerPhrase) {
    await reply(client, event, `To run the course update, mention me with “${config.triggerPhrase}”.`);
    return;
  }

  if (!isAuthorized(event.user)) {
    await reply(client, event, 'You are not authorized to start a course progress broadcast.');
    return;
  }

  if (broadcastInProgress) {
    await reply(client, event, 'A course progress broadcast is already running.');
    return;
  }

  broadcastInProgress = true;
  try {
    const { csvFile, members } = loadMembers(config.csvFile);
    const modeText = config.dryRun ? 'dry run' : 'DM broadcast';
    await reply(
      client,
      event,
      `Starting ${modeText} for ${members.length} CSV rows using ${path.basename(csvFile)}.`,
    );

    const summary = await runBroadcast({
      client,
      members,
      dryRun: config.dryRun,
      concurrency: config.sendConcurrency,
      logger,
    });

    const completed = config.dryRun
      ? `${summary.validated} Slack members validated; no DMs were sent.`
      : `${summary.sent} DMs sent.`;
    const duplicates = summary.duplicateSkipped
      ? ` ${summary.duplicateSkipped} duplicate row(s) skipped.`
      : '';
    const failures = summary.failed
      ? ` ${summary.failed} row(s) failed; check the app log for row numbers and reasons.`
      : '';
    await reply(client, event, `Course progress run finished. ${completed}${duplicates}${failures}`);
  } catch (error) {
    logger.error(error);
    await reply(client, event, `The course progress run stopped: ${error.message}`);
  } finally {
    broadcastInProgress = false;
  }
});

(async () => {
  await app.start();
  console.log(
    `⚡️ Course Progress Bot is running in ${config.dryRun ? 'DRY RUN' : 'LIVE SEND'} mode.`,
  );
})();

module.exports = { isAuthorized, triggerText };

