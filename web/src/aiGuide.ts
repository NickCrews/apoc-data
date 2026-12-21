/**
 * What an AI needs to know to answer a question from this data.
 *
 * The same body of knowledge goes out in three shapes, so it lives in one place:
 *
 * - `buildPrompt` is what the "Ask an AI" badge copies to the clipboard, for a
 *   person to paste into a chat. It can't assume the tool on the other end can
 *   fetch a URL, so it opens by making the AI find that out.
 * - `buildLlmsTxt` is the `llms.txt` served at the root of the published site,
 *   for an agent that arrived on its own. That reader has already fetched a URL
 *   to be reading this, so it skips straight to the parquet.
 * - `buildSkillMd` is the `SKILL.md` of the agent skill in `skills/apoc-data/`,
 *   installed with `npx skills add`. It ships next to the SQL in
 *   `skills/apoc-data/quirks/`, which demonstrates each gotcha and is run
 *   against every release by `tests/test_quirks.py`.
 *
 * Neither one has a schema written down in it. Everything specific -- columns,
 * types, row counts, date ranges, which file is the big one -- is read out of
 * `manifest.json`, because a new scrape lands every day and a hand-copied
 * schema would be wrong within a week.
 *
 * The two then diverge on how much of that to inline. The prompt spells the
 * whole schema out, because its reader may be working from CSVs attached to a
 * chat with no way to fetch anything. llms.txt just links the manifest: its
 * reader demonstrably can fetch, and leaving the numbers out is what keeps the
 * committed copy at the repo root stable enough that its diffs mean something.
 * `scripts/gen-llms-txt.ts` writes that copy, the one in `_site/`, and SKILL.md.
 */

import {
  APOC_URL,
  CSV_ZIP_FILE,
  publicCsvUrl,
  publicDataUrl,
  PUBLIC_SITE_BASE_URL,
  REPO_URL,
  tableInfo,
} from './config';
import {
  formatBytes,
  formatCount,
  type Manifest,
  type ManifestTable,
} from './manifest';

/**
 * The prompt for a human to paste: how to get at the data, what the columns
 * mean, and the gotchas that would otherwise produce a confident-sounding wrong
 * answer.
 *
 * It covers both ways in rather than picking one, because the person pasting it
 * has no way of knowing which applies. The AI does, so it's told to find out by
 * trying, and to come back and ask for the zip rather than quietly answering
 * from memory -- which is what a chat assistant with no web access will
 * otherwise do with a prompt full of URLs it can't open.
 */
export function buildPrompt(manifest: Manifest, question: string): string {
  return `I'm analyzing Alaska campaign finance data published by the Alaska Public
Offices Commission (APOC) and mirrored at ${PUBLIC_SITE_BASE_URL}.

FIRST, work out how you can reach the data. Don't skip this and don't guess:

1. Try to fetch ${publicDataUrl('manifest.json')}
   If that works, you can read the Parquet files listed below over HTTPS.
   DuckDB queries them directly, for example:

${indent(EXAMPLE_QUERY, 5)}

2. If you can't fetch URLs then stop, tell me so, and ask me to download

     ${publicCsvUrl(CSV_ZIP_FILE)}

   and add the zip file to this chat. Then wait for me to do it.
   Do not answer from memory and do not estimate anything.

The tables. Each one is a Parquet file at the URL shown and a CSV of the same
name in the zip; the CSV's column headers are the quoted ones:

${describeTables(manifest)}

If you end up working from the CSVs rather than the Parquet, they are APOC's
raw exports and need cleaning first:

${csvCleaning({
  names: 'the lowercase names listed above',
  biggest: biggestCsv(manifest),
})}

Things to know about this data, either way:

${renderGotchas()}

My question: ${question || '<write your question here>'}

Analyze the data, possibly presenting your findings in tables and/or charts,
and point out any assumptions or ambiguities that might affect the answer.
`;
}

/**
 * The `llms.txt` for the published site, in the shape llmstxt.org describes: a
 * title, a one-paragraph summary of what this is, then the detail.
 *
 * Written for an agent that found the file itself, so it leads with the parquet
 * over HTTPS. Deliberately *not* a schema dump: every column, type, row count
 * and date range is already in `manifest.json` two lines down, and any reader
 * that can run the query above can equally run `DESCRIBE`. Repeating it here
 * would triple the file and make it churn on every scrape, which is what stops
 * a generated file from being reviewable in a diff.
 *
 * What's left is the part that lives nowhere else: what a row in each table
 * actually means, and the traps that turn a valid query into a confident wrong
 * answer. Those change when someone edits them, not when the data lands, so
 * this file is committed and its diffs are worth reading.
 */
export function buildLlmsTxt(manifest: Manifest): string {
  return `# Alaska Campaign Finance Data (APOC)

> Every contribution, expenditure, debt and registration reported to the Alaska
> Public Offices Commission, rescraped from the state's site daily and
> republished as typed Parquet and as APOC's raw CSVs. No key, no rate limit,
> CORS enabled, MIT licensed.

Query the Parquet directly over HTTPS — DuckDB fetches only the columns and row
groups a query touches, so counting rows doesn't mean downloading the file:

${indent(EXAMPLE_QUERY, 4)}

If you can't fetch URLs, stop and ask the person you're working for to attach

    ${publicCsvUrl(CSV_ZIP_FILE)}

to the conversation. Do not answer from memory and do not estimate anything.

## Tables

One Parquet file each, at the URL shown, plus a CSV of the same name in the zip.

${listTables(manifest)}

For columns, types, row counts, date ranges, and the CSV header each column was
parsed from, read ${publicDataUrl('manifest.json')}, or run
\`DESCRIBE SELECT * FROM '<url>'\` against any of the files above.

## Things to know before you trust an answer

Each of these links to a DuckDB query that demonstrates it. The queries are run
against every release, so the claims are current. Run
${SKILL_RAW_URL}/views.sql
first: it defines the table names they use.

${renderGotchas((quirk) => `${SKILL_RAW_URL}/quirks/${quirk}.sql`)}

## Working from the CSVs instead

They are APOC's raw exports, and need cleaning first:

${csvCleaning({
  names: 'the lowercase names in the manifest',
})}

## More

- [manifest.json](${publicDataUrl('manifest.json')}): every table's columns, types, row counts and date ranges, and when the data was scraped, as JSON
- [All CSVs, zipped](${publicCsvUrl(CSV_ZIP_FILE)}): for tools that can only read files attached to the chat
- [Interactive explorer](${PUBLIC_SITE_BASE_URL}): the same data as a browser dashboard, with a SQL editor, over DuckDB-WASM
- [Agent skill](${SKILL_URL}): all of the above, installable with \`npx skills add NickCrews/apoc-data\`
- [Source repository](${REPO_URL}): the scraper, the CSV-to-Parquet converter, and a Python API and CLI for the releases
- [APOC's own site](https://aws.state.ak.us/ApocReports/Campaign/): where this is scraped from, and the authority if the two ever disagree
`;
}

/** Each table's name, URL, and the one line saying what a row is. */
function listTables(manifest: Manifest): string {
  return manifest.tables
    .map((table) => {
      const blurb = tableInfo(table.name)?.blurb ?? '';
      return `- ${table.name} — ${blurb}\n  ${publicDataUrl(table.file)}`;
    })
    .join('\n');
}

/** The one query that shows the shape of every other one. */
const EXAMPLE_QUERY = `SELECT filer_name, sum(amount) AS raised
FROM '${publicDataUrl('income.parquet')}'
WHERE report_year = 2024
GROUP BY 1
ORDER BY raised DESC
LIMIT 10;`;

/**
 * The SKILL.md for `skills/apoc-data/`, the agent skill installed with
 * `npx skills add NickCrews/apoc-data`.
 *
 * Unlike llms.txt it is read from disk, next to `views.sql` and the `quirks/`
 * queries, so it points at them by relative path and tells the agent to run
 * them rather than take the gotchas on trust.
 */
export function buildSkillMd(manifest: Manifest): string {
  return `---
name: apoc-data
description: Query and analyze Alaska campaign finance data from the Alaska Public Offices Commission (APOC) -- contributions, expenditures, filed reports, debts and registrations for Alaska candidates, PACs and groups, as Parquet over HTTPS with DuckDB. Use for any question about Alaska political donations, campaign fundraising or spending, donors, PACs or APOC filings. Covers the data's traps (in-kind gifts split across tables, 24 Hour Reports counted twice, filers renamed mid-cycle, report totals that don't chain) that otherwise give confident wrong answers.
---

# Alaska Campaign Finance Data (APOC)

Every contribution, expenditure, debt and registration reported to the Alaska
Public Offices Commission, rescraped from the state's site daily and
republished at ${PUBLIC_SITE_BASE_URL} as typed Parquet and as APOC's raw
CSVs. No key, no rate limit.

## Getting at the data

Query the Parquet directly over HTTPS with DuckDB, which fetches only the
columns and row groups a query touches:

${indent(EXAMPLE_QUERY, 4)}

[views.sql](views.sql), next to this file, defines a view per table under the
names below, so queries can say \`FROM income\` instead of the URL. Every
query in [quirks/](quirks/) assumes it has run. From the DuckDB CLI:

    cat views.sql quirks/in_kind_split_across_tables.sql | duckdb

or from Python, \`con.execute(open("views.sql").read())\`, then query \`con\`.

If you can't reach the network, ask the person you're working for for

    ${publicCsvUrl(CSV_ZIP_FILE)}

Do not answer from memory and do not estimate anything.

## Tables

${listTables(manifest)}

For columns, types, row counts and date ranges, read
${publicDataUrl('manifest.json')}, or run \`DESCRIBE income\` after views.sql.

## Things to know before you trust an answer

Each of these points at a query in [quirks/](quirks/). Its header comment
states the claim and the workaround; running it shows the evidence, ending in
a \`holds\` column that is true while the claim is. They're run against every
release, so if one has stopped holding here, that's news: say so.

When an answer depends on one of these, run the query rather than trusting the
summary, and tell the person which workaround you applied.

${renderGotchas((quirk) => `quirks/${quirk}.sql`)}

## Working from the CSVs instead

${csvCleaning({
  names: 'the lowercase names in the manifest',
})}

## More

- [llms.txt](${PUBLIC_SITE_BASE_URL}llms.txt): this guide as a web page
- [Interactive explorer](${PUBLIC_SITE_BASE_URL}): the same data as a browser dashboard, with a SQL editor
- [Source repository](${REPO_URL}): the scraper, the converter, and the tests that run these quirks
- [APOC's own site](${APOC_URL}): where this is scraped from, and the authority if the two ever disagree
`;
}

const SKILL_URL = `${REPO_URL}/tree/main/skills/apoc-data`;
/** Raw rather than github.com's page, so an agent fetching it gets the SQL. */
const SKILL_RAW_URL =
  'https://raw.githubusercontent.com/NickCrews/apoc-data/main/skills/apoc-data';

/**
 * The traps, which are the part of this that an agent can't work out from the
 * schema and won't discover from a query that returns a plausible number.
 *
 * `quirk` names the file in `skills/apoc-data/quirks/` that demonstrates the
 * claim. `scripts/gen-llms-txt.ts` checks that every file there is named here
 * and every name here is a file, so a claim can't lose its evidence.
 */
export const GOTCHAS: { text: string; quirk?: string }[] = [
  {
    text: `Money columns are decimal amounts. Negative amounts are refunds or
corrections.`,
  },
  {
    text: `filer_name is the candidate or group that filed the report. In income and
expenditures, last_business_name/first_name are the other party: the donor
for income, the payee for expenditures.`,
  },
  {
    text: `In-kind (payment_type = 'Non-Monetary') contributions are split between
the two tables: each lands in only one of income or expenditures, so
income alone undercounts what a campaign raised and won't match the report's
total_income. To count every in-kind gift as income, UNION ALL BY NAME the
income table with the Non-Monetary rows of expenditures; do the reverse for
spending.`,
    quirk: 'in_kind_split_across_tables',
  },
  {
    text: `Transactions in 24 Hour Reports are re-reported in the filer's next
regular report, so leave report_type LIKE '24 Hour%' out of totals.`,
    quirk: 'twenty_four_hour_reports_repeat',
  },
  {
    text: `report_type is sometimes NULL, and \`report_type NOT LIKE '24 Hour%'\`
silently drops those rows. Write
\`coalesce(report_type, '') NOT LIKE '24 Hour%'\`.`,
    quirk: 'null_report_type',
  },
  {
    text: `A filer can change its name mid-cycle: a candidate for governor who picks a
running mate goes from "Dave Bronson" to "Dave Bronson / Josh Church", and
there is no filer ID. Map the names that belong together before grouping by
filer.`,
    quirk: 'filer_renamed_mid_cycle',
  },
  {
    text: `campaign_form's summary numbers are consistent within a report but don't
chain between reports: closing cash often isn't the next report's beginning
cash. Don't build a running balance by chaining reports; say which report a
total came from.`,
    quirk: 'report_totals_dont_chain',
  },
  {
    text: `campaign_form has no unique key and some exact duplicate rows, so
SELECT DISTINCT * EXCLUDE (result) before summing it, and watch for fan-out
when joining to it on (name, report_type, report_year, submitted). Amended
reports replace their originals, so there's no superseded version to filter.`,
    quirk: 'campaign_form_has_no_key',
  },
  {
    text: `The same person or business is often spelled several different ways, so
grouping by name alone undercounts. Group on a normalized name at least, and
consider fuzzy matching.`,
    quirk: 'names_spelled_many_ways',
  },
  {
    text: `Most income rows are small payroll deductions to union and employee PACs,
so counting rows isn't counting donors or donations.`,
    quirk: 'payroll_deduction_dominates_row_counts',
  },
  {
    text: `report_year is the reporting year, which is often not the year the
transaction happened — use the date column for that. A few dates are
data-entry typos (years like 1934 or 3015).`,
    quirk: 'dates_need_care',
  },
];

/**
 * The gotchas as a markdown list. With `evidence`, each one that has a quirk
 * query gets a line pointing at it.
 */
function renderGotchas(evidence?: (quirk: string) => string): string {
  return GOTCHAS.map(({ text, quirk }) => {
    const lines = text.split('\n');
    if (evidence && quirk) lines.push(`Evidence: ${evidence(quirk)}`);
    return `- ${lines.join('\n  ')}`;
  }).join('\n');
}

/**
 * What APOC's raw CSV exports need before they're queryable.
 *
 * The two callers point at different places for the real column names: the
 * prompt has just listed them, while llms.txt deliberately hasn't and sends the
 * reader to the manifest. `biggest` names the file worth warning about by size,
 * which only the prompt carries -- it's a row count, and row counts are the
 * churn that would stop the committed llms.txt from being worth reviewing.
 */
function csvCleaning({
  names,
  biggest,
}: {
  names: string;
  biggest?: string;
}): string {
  return `- Every column is text, under APOC's own headers. Rename them to
  ${names}, which is what everything here calls them.
- Money looks like "$1,234.56", with negatives in parentheses: "($1,234.56)".
  Strip the "$" and the commas, and turn a wrapping "(...)" into a minus sign.
- Dates are M/D/YYYY with no zero padding.
- Some files have a literal "--------" column separating the transaction's own
  fields from the fields describing the filer who reported it. Drop it. A
  header can repeat on either side of it — the one after the separator is the
  filer's.
${biggest ? `- The biggest file by far is ${biggest}.
  If that's too much to load whole, read it in chunks or with a library that
  streams (polars or duckdb rather than pandas defaults), or answer from the
  smaller tables and say which ones you used.` : `- income.csv is far bigger than the rest. If it's too much to load whole,
  read it in chunks or with a library that streams (polars or duckdb rather
  than pandas defaults), or answer from the smaller tables and say which
  ones you used.`}`;
}

/** The file worth warning about by name, and by how much it's the big one. */
function biggestCsv(manifest: Manifest): string {
  const table = manifest.tables.reduce<ManifestTable | undefined>(
    (largest, t) =>
      (t.csv_bytes ?? 0) > (largest?.csv_bytes ?? 0) ? t : largest,
    undefined,
  );
  if (!table) return 'income.csv';
  const size = table.csv_bytes ? `, ${formatBytes(table.csv_bytes)}` : '';
  return `${table.csv_file} (${formatCount(table.rows)} rows${size})`;
}

/** Every table: what a row is, how big it is, and what its columns are called. */
function describeTables(manifest: Manifest): string {
  return manifest.tables.map(describeTable).join('\n\n');
}

function describeTable(table: ManifestTable): string {
  const info = tableInfo(table.name);
  const range =
    table.date_min && table.date_max
      ? `, ${table.date_min} to ${table.date_max}`
      : '';
  const columns = table.columns
    .map((column) => {
      // The CSV header only earns a mention where it differs from the Parquet
      // name, which is most of them but not all.
      const header =
        column.csv_column && column.csv_column !== column.name
          ? ` — ${JSON.stringify(column.csv_column)}`
          : '';
      return `      ${column.name} ${column.type}${header}`;
    })
    .join('\n');

  return [
    `  ${table.name} — ${info?.blurb ?? ''}`,
    `    ${formatCount(table.rows)} rows${range}`,
    `    ${publicDataUrl(table.file)}`,
    `    or ${table.csv_file} in the zip`,
    '    columns:',
    columns,
  ].join('\n');
}

function indent(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((line) => (line ? pad + line : line))
    .join('\n');
}
