const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');

const COURSE_COLUMNS = [
  { key: 'Status Completion Data Protection', label: 'Data Protection' },
  { key: 'Status Completion ABC Policy', label: 'ABC Policy' },
  { key: 'Status Completion Staff Dealing', label: 'Staff Dealing' },
  { key: 'Status Completion Whistleblowing Policy', label: 'Whistleblowing Policy' },
  { key: 'HR Pulse Using AI Responsibly', label: 'Using AI Responsibly' },
  { key: 'DCL Market Abuse Staff Training', label: 'DCL Market Abuse' },
  { key: 'DIEL Market Abuse Staff Training', label: 'DIEL Market Abuse' },
];

const SLACK_ID_HEADERS = [
  'Slack User IDs',
  'Slack User ID',
  'Slack Member ID',
  'Slack Member Id',
  'Slack ID',
  'Member ID',
];
const EMAIL_HEADERS = ['Email', 'Work Email', 'Company Email'];
const NAME_HEADERS = ['Team Member: Name', 'Full Legal Name', 'Name'];

function cleanHeader(value) {
  return String(value || '')
    .replace(/^\uFEFF/, '')
    .replace(/^\*\*(.*?)\*\*$/, '$1')
    .trim();
}

function delimiterCounts(line) {
  const counts = { ',': 0, '\t': 0, ';': 0 };
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (inQuotes && line[index + 1] === '"') index += 1;
      else inQuotes = !inQuotes;
    } else if (!inQuotes && Object.prototype.hasOwnProperty.call(counts, character)) {
      counts[character] += 1;
    }
  }

  return counts;
}

function detectDelimiter(content) {
  const firstNonEmptyLine = String(content)
    .split(/\r?\n/)
    .find((line) => line.trim().length > 0);
  if (!firstNonEmptyLine) return ',';

  const counts = delimiterCounts(firstNonEmptyLine);
  return Object.entries(counts).sort((left, right) => right[1] - left[1])[0][0];
}

function firstValue(record, headers) {
  for (const header of headers) {
    if (record[header] !== undefined && String(record[header]).trim() !== '') {
      return String(record[header]).trim();
    }
  }
  return '';
}

function parseCsvContent(content) {
  const rows = parse(content, {
    bom: true,
    delimiter: detectDelimiter(content),
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  });

  if (rows.length === 0) throw new Error('The CSV file is empty.');

  const headers = rows[0].map(cleanHeader);
  const missingCourses = COURSE_COLUMNS.filter(({ key }) => !headers.includes(key)).map(
    ({ key }) => key,
  );
  if (missingCourses.length > 0) {
    throw new Error(`CSV is missing course columns: ${missingCourses.join(', ')}`);
  }

  const members = rows.slice(1).map((row, rowIndex) => {
    const record = {};
    headers.forEach((header, columnIndex) => {
      if (header) record[header] = row[columnIndex] === undefined ? '' : String(row[columnIndex]).trim();
    });

    return {
      rowNumber: rowIndex + 2,
      uniqueId: firstValue(record, ['Unique Id', 'Unique ID']),
      name: firstValue(record, NAME_HEADERS),
      email: firstValue(record, EMAIL_HEADERS).toLowerCase(),
      slackMemberId: firstValue(record, SLACK_ID_HEADERS),
      courses: COURSE_COLUMNS.map(({ key, label }) => ({
        key,
        label,
        status: String(record[key] || '').trim(),
      })),
    };
  });

  const populatedMembers = members.filter(
    (member) => member.name || member.email || member.slackMemberId || member.uniqueId,
  );
  if (populatedMembers.length === 0) throw new Error('The CSV contains headers but no member rows.');

  return populatedMembers;
}

function discoverCsvFile(projectDirectory = process.cwd()) {
  const csvFiles = fs
    .readdirSync(projectDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.csv'))
    .map((entry) => path.join(projectDirectory, entry.name));

  if (csvFiles.length === 0) {
    throw new Error('No .csv file found in the project folder. Add the file or set CSV_FILE in .env.');
  }
  if (csvFiles.length > 1) {
    throw new Error('More than one .csv file was found. Set CSV_FILE in .env to choose one.');
  }
  return csvFiles[0];
}

function loadMembers(csvFile) {
  const resolvedFile = csvFile || discoverCsvFile();
  if (!fs.existsSync(resolvedFile)) throw new Error(`CSV file not found: ${resolvedFile}`);
  return { csvFile: resolvedFile, members: parseCsvContent(fs.readFileSync(resolvedFile, 'utf8')) };
}

module.exports = {
  COURSE_COLUMNS,
  cleanHeader,
  detectDelimiter,
  discoverCsvFile,
  loadMembers,
  parseCsvContent,
};
