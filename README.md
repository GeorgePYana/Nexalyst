# Course Progress Slack App

This is an installable Slack app that reads a CSV file from this project folder, matches each row to a Slack member, and privately sends each member a formatted Block Kit course-progress summary.

The broadcast starts only when an authorized person mentions the bot with:

```text
@Course Progress Bot start
```

## What it does

- Uses `Slack User IDs`, `Slack User ID`, `Slack Member ID`, `Slack ID`, or `Member ID` when one of those columns exists.
- Otherwise resolves the supplied `Email` to a Slack member ID.
- Sends seven course statuses in a formatted Slack DM.
- Prevents two broadcasts from running at once.
- Skips duplicate Slack members.
- Restricts the trigger to the Slack IDs in `AUTHORIZED_TRIGGER_USER_IDS`.
- Starts in dry-run mode, which validates the CSV and Slack accounts without sending DMs.

## 1. Create the Slack app

Install [Node.js 18 or newer](https://nodejs.org/) on the computer that will run the app.

1. Go to [Slack API: Your Apps](https://api.slack.com/apps) and select **Create New App**.
2. Choose **From an app manifest** and select your test workspace.
3. Choose YAML, paste the contents of `slack-manifest.yaml`, then create the app.
4. Open **Basic Information** in the app settings.
5. Under **App-Level Tokens**, select **Generate Token and Scopes**.
6. Name it `socket-mode` and add the `connections:write` scope.
7. Copy the generated `xapp-...` token.
8. Open **Install App**, select **Install to Workspace**, and approve the requested scopes.
9. Copy the **Bot User OAuth Token** beginning with `xoxb-...`.

Socket Mode means the app can run from your computer without a public web server or request URL.

## 2. Configure it

Create your local environment file:

```bash
cp .env.example .env
```

Fill in:

- `SLACK_BOT_TOKEN`: the `xoxb-...` token.
- `SLACK_APP_TOKEN`: the `xapp-...` token.
- `AUTHORIZED_TRIGGER_USER_IDS`: your Slack member ID. In Slack, open your profile, select **More**, then **Copy member ID**.
- `DRY_RUN=true`: keep this enabled for the first test.

Never commit `.env`; it contains secrets and is ignored by Git.

## 3. Add the CSV

Put the CSV file directly in this project folder. If there is exactly one `.csv` file, the app finds it automatically. If there are multiple CSV files, set the chosen path in `.env`:

```text
CSV_FILE=./your-file-name.csv
```

The included updated export is `mandatory-course-tracker-2026.csv`. Its `Slack User IDs` values are used directly; `Email` is only a fallback when an ID is absent or invalid.

Comma-separated, tab-separated, and semicolon-separated files are supported. The app requires these exact course headers:

- `Status Completion Data Protection`
- `Status Completion ABC Policy`
- `Status Completion Staff Dealing`
- `Status Completion Whistleblowing Policy`
- `HR Pulse Using AI Responsibly`
- `DCL Market Abuse Staff Training`
- `DIEL Market Abuse Staff Training`

It uses `Team Member: Name` for the greeting and `Email` for the Slack lookup. Headers wrapped in `**`, as in the supplied example, are also accepted.

## 4. Run and test it

Install and start the app:

```bash
npm install
npm test
npm run validate:csv
npm start
```

`npm run validate:csv` checks the real tracker locally and prints aggregate counts only. It exits with an error if any Slack IDs are missing, invalid, or duplicated.

Invite the bot to a test channel, then mention it:

```text
@Course Progress Bot start
```

With `DRY_RUN=true`, it reports how many Slack accounts were validated but sends no DMs. Check any failures in the terminal by CSV row number.

When the validation result is correct, stop the app, change this in `.env`, and start it again:

```text
DRY_RUN=false
```

Mention the bot with `start` again to send the DMs.

## Privacy and operational notes

- The CSV stays on the computer running the app; the app sends only each member's own progress to that member.
- The channel receives only aggregate success/failure counts, not employee course details.
- Keep the CSV and `.env` out of source control because they contain personal information and credentials.
- For a production rollout, run the app on a persistent service rather than a laptop and follow your organization's HR-data retention rules.
