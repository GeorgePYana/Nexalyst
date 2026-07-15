require('dotenv').config();

const { validSlackMemberId } = require('./broadcast');
const { loadMembers } = require('./csv');

try {
  const { csvFile, members } = loadMembers(process.env.CSV_FILE);
  const validIds = members.filter((member) => validSlackMemberId(member.slackMemberId));
  const missingOrInvalidIds = members.length - validIds.length;
  const uniqueIds = new Set(validIds.map((member) => member.slackMemberId.toUpperCase()));
  const duplicateIds = validIds.length - uniqueIds.size;

  console.log(`CSV: ${csvFile}`);
  console.log(`Member rows: ${members.length}`);
  console.log(`Valid Slack IDs: ${validIds.length}`);
  console.log(`Missing or invalid Slack IDs: ${missingOrInvalidIds}`);
  console.log(`Duplicate Slack IDs: ${duplicateIds}`);

  if (missingOrInvalidIds > 0 || duplicateIds > 0) process.exitCode = 1;
} catch (error) {
  console.error(`CSV validation failed: ${error.message}`);
  process.exitCode = 1;
}
