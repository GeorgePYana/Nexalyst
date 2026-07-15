function escapeSlackText(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function statusPresentation(rawStatus) {
  const status = String(rawStatus || '').trim();
  const normalized = status.toLowerCase();

  if (!status || ['n/a', 'na', '-', 'not applicable'].includes(normalized)) {
    return { icon: '⚪', label: status || 'No status recorded', category: 'unknown' };
  }
  if (
    /\b(not started|not completed|not complete|incomplete|overdue|expired|no|false)\b/.test(
      normalized,
    ) ||
    normalized === '0%'
  ) {
    return { icon: '🔴', label: status, category: 'incomplete' };
  }
  if (/\b(complete|completed|passed|done|yes|true)\b/.test(normalized) || normalized === '100%') {
    return { icon: '✅', label: status, category: 'complete' };
  }
  if (/\b(in progress|started|ongoing)\b/.test(normalized) || /^\d{1,2}%$/.test(normalized)) {
    return { icon: '🟡', label: status, category: 'in_progress' };
  }
  return { icon: '🔵', label: status, category: 'other' };
}

function buildProgressMessage(member) {
  const displayName = escapeSlackText(member.name || 'there');
  const presentations = member.courses.map((course) => ({
    ...course,
    presentation: statusPresentation(course.status),
  }));
  const completeCount = presentations.filter(
    ({ presentation }) => presentation.category === 'complete',
  ).length;

  const courseFields = presentations.flatMap(({ label, presentation }) => [
    {
      type: 'mrkdwn',
      text: `*${escapeSlackText(label)}*\n${presentation.icon} ${escapeSlackText(presentation.label)}`,
    },
  ]);

  return {
    text: `Course progress update for ${member.name || 'team member'}: ${completeCount} of ${presentations.length} complete.`,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: 'Your course progress', emoji: true },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `Hi ${displayName} 👋\nHere is your latest training and policy course status.`,
        },
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `*${completeCount} of ${presentations.length} complete*`,
          },
        ],
      },
      { type: 'divider' },
      { type: 'section', fields: courseFields },
      { type: 'divider' },
      {
        type: 'context',
        elements: [
          {
            type: 'plain_text',
            text: 'If anything looks incorrect, please contact your People or Compliance team.',
            emoji: true,
          },
        ],
      },
    ],
  };
}

module.exports = { buildProgressMessage, escapeSlackText, statusPresentation };
