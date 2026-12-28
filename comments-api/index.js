// Cloudflare Worker for comments/: GET lists approved comments, POST takes a new one, which waits for approval (review.mjs).
const PAGE = 20, MAX_NAME = 40, MAX_TEXT = 1000, MAX_BODY = 10000;

const allowed = (origin, env) => origin === env.ALLOWED_ORIGIN || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
const reply = (status, data, cors) => new Response(data && JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...cors },
});

/** Without control characters and marks that turn the reading direction, they could garble the page or the terminal. */
const clean = s => typeof s !== 'string' ? '' : s.replace(/\r\n?/g, '\n').replace(/[^\P{C}\n\u200c\u200d]/gu, '').replace(/\n{3,}/g, '\n\n').trim();

/** The comment as it is stored, or null if something is missing or too long. */
export function check(d) {
  const name = clean(d?.name).replace(/\s+/g, ' '), text = clean(d?.text), stars = d?.stars;
  if (!name || [...name].length > MAX_NAME || !text || [...text].length > MAX_TEXT) return null;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return null;
  return { name, stars, text, lang: /^[a-z]{2}$/.test(d.lang) ? d.lang : 'en' };
}

async function list(url, env, cors) {
  const before = Number(url.searchParams.get('before') ?? Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before)) return reply(400, { error: 'before' }, cors);
  const [{ results }, sum] = await Promise.all([
    env.DB.prepare('SELECT id, name, stars, text, lang, created FROM comments WHERE approved = 1 AND id < ? ORDER BY id DESC LIMIT ?').bind(before, PAGE + 1).all(),
    env.DB.prepare('SELECT COUNT(*) AS count, AVG(stars) AS average FROM comments WHERE approved = 1').first(),
  ]);
  return reply(200, { ...sum, comments: results.slice(0, PAGE), more: results.length > PAGE }, cors);
}

async function add(req, env, cors) {
  const { success } = await env.LIMIT.limit({ key: req.headers.get('cf-connecting-ip') ?? '' });
  if (!success) return reply(429, { error: 'limit' }, cors);
  if (!(Number(req.headers.get('content-length') ?? NaN) <= MAX_BODY)) return reply(413, { error: 'size' }, cors);
  const body = await req.json().catch(() => null), c = check(body);
  if (!c) return reply(400, { error: 'invalid' }, cors);
  // Only programs fill in the hidden field. They get the same answer, so they don't try again.
  if (!body.website) await env.DB.prepare('INSERT INTO comments (name, stars, text, lang, created) VALUES (?, ?, ?, ?, ?)')
    .bind(c.name, c.stars, c.text, c.lang, new Date().toISOString()).run();
  return reply(201, { ok: true }, cors);
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') ?? '', url = new URL(req.url), known = allowed(origin, env);
    const cors = { vary: 'origin', ...known && { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' } };
    try {
      if (url.pathname !== '/comments') return reply(404, { error: 'path' }, cors);
      if (req.method === 'OPTIONS') return reply(204, null, cors);
      if (req.method === 'GET') return await list(url, env, cors);
      if (req.method !== 'POST') return reply(405, { error: 'method' }, cors);
      return known ? await add(req, env, cors) : reply(403, { error: 'origin' }, cors);
    } catch (e) {
      console.error(e.message);
      return reply(500, { error: 'server' }, cors);
    }
  },
};
