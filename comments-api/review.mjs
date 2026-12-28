// node comments-api/review.mjs: shows each new comment and asks whether to publish or delete it.
// node comments-api/review.mjs all: goes through the published ones too, to remove one later.
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

function sql(command) {
  const out = execFileSync('npx', ['--yes', 'wrangler', 'd1', 'execute', 'photomosaic-comments', '--remote', '--json', '--command', command],
    { cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results;
}

const all = process.argv[2] === 'all', rows = sql(`SELECT * FROM comments ${all ? '' : 'WHERE approved = 0 '}ORDER BY id`);
if (!rows.length) console.log(all ? 'No comments.' : 'No new comments.');
const io = createInterface({ input: process.stdin, output: process.stdout }), publish = [], remove = [];
for (const c of rows) {
  console.log(`\n${'★'.repeat(c.stars)}${'☆'.repeat(5 - c.stars)}  ${c.name}  (${c.lang}, ${c.created.slice(0, 10)}${c.approved ? ', published' : ''})\n${c.text}`);
  const answer = (await io.question('[p]ublish, [d]elete, Enter = decide later: ')).trim().toLowerCase();
  if (answer === 'p') publish.push(Number(c.id)); else if (answer === 'd') remove.push(Number(c.id));
}
io.close();
if (publish.length) sql(`UPDATE comments SET approved = 1 WHERE id IN (${publish})`);
if (remove.length) sql(`DELETE FROM comments WHERE id IN (${remove})`);
if (rows.length) console.log(`\nPublished: ${publish.length}, deleted: ${remove.length}`);
