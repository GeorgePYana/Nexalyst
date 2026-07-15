const path = require('path');

function parseBoolean(value, defaultValue) {
  if (value === undefined || value === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function parsePositiveInteger(value, defaultValue) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : defaultValue;
}

function loadConfig(env = process.env) {
  const authorizedUserIds = new Set(
    String(env.AUTHORIZED_TRIGGER_USER_IDS || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  );

  return {
    slackBotToken: env.SLACK_BOT_TOKEN,
    slackAppToken: env.SLACK_APP_TOKEN,
    authorizedUserIds,
    allowAnyTriggerUser: parseBoolean(env.ALLOW_ANY_TRIGGER_USER, false),
    dryRun: parseBoolean(env.DRY_RUN, true),
    csvFile: env.CSV_FILE ? path.resolve(process.cwd(), env.CSV_FILE) : null,
    sendConcurrency: parsePositiveInteger(env.SEND_CONCURRENCY, 2),
    triggerPhrase: String(env.TRIGGER_PHRASE || 'start').trim().toLowerCase(),
  };
}

function validateConfig(config) {
  const missing = [];
  if (!config.slackBotToken) missing.push('SLACK_BOT_TOKEN');
  if (!config.slackAppToken) missing.push('SLACK_APP_TOKEN');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  if (!config.allowAnyTriggerUser && config.authorizedUserIds.size === 0) {
    throw new Error(
      'Set AUTHORIZED_TRIGGER_USER_IDS to at least one Slack member ID. ' +
        'For an intentionally unrestricted test app, set ALLOW_ANY_TRIGGER_USER=true.',
    );
  }
}

module.exports = { loadConfig, validateConfig };

