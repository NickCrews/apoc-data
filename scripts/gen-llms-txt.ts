/**
 * Writes `llms.txt`, and the agent skill's `SKILL.md`, from the current manifest.
 *
 * Two callers, for two reasons:
 *
 * - `scripts/build_site.sh` passes a manifest and an output path, to write
 *   `llms.txt` into `_site/`, so the published file is always built from the
 *   same manifest as the data next to it.
 * - A human runs it with no arguments after editing `web/src/aiGuide.ts`, to
 *   refresh the copies committed in the repo: `llms.txt` at the root, and
 *   `skills/apoc-data/SKILL.md`, which `npx skills add` installs straight from
 *   the repo. Neither holds row counts or timestamps, so they only change when
 *   someone changes them, and their diffs are worth reviewing.
 *
 * Either way it checks that the gotchas and the queries in
 * `skills/apoc-data/quirks/` name each other, so no claim loses its evidence.
 *
 * Usage: npx tsx scripts/gen-llms-txt.ts [manifest.json] [out.txt]
 * Run it from `web/` (or via `npm exec`) so `tsx` resolves.
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLlmsTxt, buildSkillMd, GOTCHAS } from '../web/src/aiGuide';
import type { Manifest } from '../web/src/manifest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skillDir = join(root, 'skills', 'apoc-data');

const quirkFiles = readdirSync(join(skillDir, 'quirks'))
  .filter((f) => f.endsWith('.sql'))
  .map((f) => f.slice(0, -'.sql'.length));
const cited = GOTCHAS.flatMap((g) => (g.quirk ? [g.quirk] : []));
const uncited = quirkFiles.filter((q) => !cited.includes(q));
const missing = cited.filter((q) => !quirkFiles.includes(q));
if (uncited.length || missing.length) {
  throw new Error(
    `GOTCHAS in web/src/aiGuide.ts and skills/apoc-data/quirks/ disagree.\n` +
      `  quirks no gotcha cites: ${uncited.join(', ') || 'none'}\n` +
      `  gotchas citing a missing quirk: ${missing.join(', ') || 'none'}`,
  );
}

const manifestPath =
  process.argv[2] ?? join(root, 'web', 'public', 'data', 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;

const outputs: [string, string][] = process.argv[3]
  ? [[process.argv[3], buildLlmsTxt(manifest)]]
  : [
      [join(root, 'llms.txt'), buildLlmsTxt(manifest)],
      [join(skillDir, 'SKILL.md'), buildSkillMd(manifest)],
    ];
for (const [path, text] of outputs) {
  writeFileSync(path, text);
  console.log(`Wrote ${path} from ${manifestPath}`);
}
