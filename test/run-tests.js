const assert = require('assert');
const { parseCsvContent, detectDelimiter } = require('../src/csv');
const { buildProgressMessage, statusPresentation } = require('../src/progress');
const {
  mapWithConcurrency,
  resolveSlackMemberId,
  validSlackMemberId,
} = require('../src/broadcast');
const { loadConfig } = require('../src/config');

const courseHeaders = [
  'Status Completion Data Protection',
  'Status Completion ABC Policy',
  'Status Completion Staff Dealing',
  'Status Completion Whistleblowing Policy',
  'HR Pulse Using AI Responsibly',
  'DCL Market Abuse Staff Training',
  'DIEL Market Abuse Staff Training',
];

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test('detects comma, tab, and semicolon delimiters', () => {
  assert.strictEqual(detectDelimiter('a,b,c\n1,2,3'), ',');
  assert.strictEqual(detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
  assert.strictEqual(detectDelimiter('a;b;c\n1;2;3'), ';');
});

test('parses the expected CSV columns and maps course names', () => {
  const headers = ['Unique Id', 'Team Member: Name', 'Email', 'Slack User IDs', ...courseHeaders];
  const values = ['42', 'Alex Example', 'ALEX@example.com', 'U012ABCDEF', 'Completed', 'In Progress', '', 'No', '100%', 'Passed', 'Not Started'];
  const members = parseCsvContent(`${headers.join(',')}\n${values.join(',')}`);
  assert.strictEqual(members.length, 1);
  assert.strictEqual(members[0].email, 'alex@example.com');
  assert.strictEqual(members[0].slackMemberId, 'U012ABCDEF');
  assert.strictEqual(members[0].courses.length, 7);
  assert.strictEqual(members[0].courses[0].label, 'Data Protection');
});

test('accepts bold-looking and tab-separated headers', () => {
  const headers = ['**Unique Id**', '**Team Member: Name**', '**Email**', ...courseHeaders.map((header) => `**${header}**`)];
  const values = ['7', 'Sam Example', 'sam@example.com', ...Array(7).fill('Complete')];
  const members = parseCsvContent(`${headers.join('\t')}\n${values.join('\t')}`);
  assert.strictEqual(members[0].name, 'Sam Example');
  assert.strictEqual(members[0].courses[6].status, 'Complete');
});

test('builds a Slack Block Kit message without exposing unsafe markup', () => {
  const member = {
    name: 'Alex <Admin>',
    courses: courseHeaders.map((key, index) => ({ key, label: `Course ${index + 1}`, status: index === 0 ? 'Completed' : 'Not Started' })),
  };
  const message = buildProgressMessage(member);
  assert.strictEqual(message.blocks[0].type, 'header');
  assert.ok(message.blocks.some((block) => block.type === 'section' && Array.isArray(block.fields)));
  assert.ok(JSON.stringify(message.blocks).includes('Alex &lt;Admin&gt;'));
  assert.ok(!JSON.stringify(message.blocks).includes('Alex <Admin>'));
});

test('normalizes common status labels', () => {
  assert.strictEqual(statusPresentation('Completed').category, 'complete');
  assert.strictEqual(statusPresentation('In Progress').category, 'in_progress');
  assert.strictEqual(statusPresentation('Not Started').category, 'incomplete');
  assert.strictEqual(statusPresentation('Not Completed').category, 'incomplete');
  assert.strictEqual(statusPresentation('0%').category, 'incomplete');
  assert.strictEqual(statusPresentation('80%').category, 'in_progress');
  assert.strictEqual(statusPresentation('').category, 'unknown');
});

test('validates Slack member IDs', () => {
  assert.strictEqual(validSlackMemberId('U012ABCDEF'), true);
  assert.strictEqual(validSlackMemberId('person@example.com'), false);
});

test('uses the CSV Slack ID without performing an email lookup', async () => {
  let lookupCalls = 0;
  const client = {
    users: {
      lookupByEmail: async () => {
        lookupCalls += 1;
        return { user: { id: 'UOTHER' } };
      },
    },
  };
  const memberId = await resolveSlackMemberId(
    client,
    { slackMemberId: 'U012ABCDEF', email: 'alex@example.com', rowNumber: 2 },
    new Map(),
  );
  assert.strictEqual(memberId, 'U012ABCDEF');
  assert.strictEqual(lookupCalls, 0);
});

test('limits concurrent work and preserves result ordering', async () => {
  let active = 0;
  let peak = 0;
  const results = await mapWithConcurrency([1, 2, 3, 4], 2, async (value) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return value * 2;
  });
  assert.strictEqual(peak, 2);
  assert.deepStrictEqual(results.map((result) => result.value), [2, 4, 6, 8]);
});

test('defaults to dry-run mode', () => {
  const config = loadConfig({});
  assert.strictEqual(config.dryRun, true);
  assert.strictEqual(config.triggerPhrase, 'start');
});

(async () => {
  let failures = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`✓ ${name}`);
    } catch (error) {
      failures += 1;
      console.error(`✗ ${name}`);
      console.error(error.stack || error);
    }
  }

  if (failures > 0) {
    console.error(`\n${failures} test(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log(`\n${tests.length} tests passed.`);
  }
})();
