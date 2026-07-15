const { buildProgressMessage } = require('./progress');

function validSlackMemberId(value) {
  return /^[UW][A-Z0-9]+$/i.test(String(value || '').trim());
}

async function resolveSlackMemberId(client, member, emailCache) {
  if (validSlackMemberId(member.slackMemberId)) return member.slackMemberId.toUpperCase();
  if (!member.email) {
    throw new Error(`Row ${member.rowNumber} has neither a Slack member ID nor an email address.`);
  }

  if (!emailCache.has(member.email)) {
    const lookupPromise = client.users
      .lookupByEmail({ email: member.email })
      .then((response) => {
        if (!response.user || !response.user.id) throw new Error('Slack returned no user ID.');
        if (response.user.deleted) throw new Error('Slack member is deactivated.');
        return response.user.id;
      });
    emailCache.set(member.email, lookupPromise);
  }
  return emailCache.get(member.email);
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      try {
        results[currentIndex] = { status: 'fulfilled', value: await worker(items[currentIndex]) };
      } catch (error) {
        results[currentIndex] = { status: 'rejected', reason: error };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker()),
  );
  return results;
}

async function sendProgressDm(client, member, slackMemberId) {
  const opened = await client.conversations.open({ users: slackMemberId, return_im: true });
  const channelId = opened.channel && opened.channel.id;
  if (!channelId) throw new Error('Slack did not return a DM channel.');
  await client.chat.postMessage({ channel: channelId, ...buildProgressMessage(member) });
}

async function runBroadcast({ client, members, dryRun, concurrency, logger = console }) {
  const emailCache = new Map();
  const claimedSlackIds = new Set();

  const results = await mapWithConcurrency(members, concurrency, async (member) => {
    const slackMemberId = await resolveSlackMemberId(client, member, emailCache);
    if (claimedSlackIds.has(slackMemberId)) {
      return { member, slackMemberId, outcome: 'duplicate_skipped' };
    }
    claimedSlackIds.add(slackMemberId);

    if (!dryRun) await sendProgressDm(client, member, slackMemberId);
    return { member, slackMemberId, outcome: dryRun ? 'validated' : 'sent' };
  });

  const summary = {
    total: members.length,
    sent: 0,
    validated: 0,
    duplicateSkipped: 0,
    failed: 0,
    failures: [],
  };

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      if (result.value.outcome === 'sent') summary.sent += 1;
      if (result.value.outcome === 'validated') summary.validated += 1;
      if (result.value.outcome === 'duplicate_skipped') summary.duplicateSkipped += 1;
      return;
    }

    summary.failed += 1;
    const member = members[index];
    const reason = result.reason && result.reason.message ? result.reason.message : String(result.reason);
    summary.failures.push({ rowNumber: member.rowNumber, name: member.name, email: member.email, reason });
    logger.error(`Could not process CSV row ${member.rowNumber}: ${reason}`);
  });

  return summary;
}

module.exports = {
  mapWithConcurrency,
  resolveSlackMemberId,
  runBroadcast,
  sendProgressDm,
  validSlackMemberId,
};

