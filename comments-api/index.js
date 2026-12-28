// Cloudflare Worker for comments/: GET lists approved comments, POST takes a new one, which waits for approval: by the link in the mail to the owner (/review) or with review.mjs.
const PAGE = 20, MAX_NAME = 40, MAX_TEXT = 1000, MAX_BODY = 10000;

const allowed = (origin, env) => env.ALLOWED_ORIGINS.split(' ').includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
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

const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n), bytes = s => new TextEncoder().encode(s);
const secret = env => crypto.subtle.importKey('raw', bytes(env.REVIEW_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

/** Tells the owner. The link comes first, so a link inside the comment can't pass for it. */
async function mail(c, id, env, origin) {
  const key = [...new Uint8Array(await crypto.subtle.sign('HMAC', await secret(env), bytes(`review:${id}`)))].map(b => b.toString(16).padStart(2, '0')).join('');
  await env.EMAIL.send({
    from: { email: env.MAIL_FROM, name: 'PhotoMosaic' }, to: env.MAIL_TO, subject: `PhotoMosaic: neuer Kommentar ${stars(c.stars)}`,
    text: `Veröffentlichen oder löschen:\n${origin}/review?id=${id}&key=${key}\n\n${stars(c.stars)}  ${c.name} (${c.lang})\n\n${c.text}\n`,
  });
}

const escape = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const page = (status, body) => new Response(`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kommentar prüfen | PhotoMosaic</title>
<style>:root{color-scheme:light dark}body{font:1.1rem/1.5 system-ui;max-width:36rem;margin:2rem auto;padding:0 1rem}blockquote{margin:1rem 0;white-space:pre-wrap;overflow-wrap:anywhere}button{font:inherit;padding:.6rem 1.2rem;margin:0 .6rem .6rem 0}</style>
<h1>Kommentar prüfen</h1>${body}</html>`, { status, headers: {
  'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
} });

/** The page behind the link in the mail. Opening it changes nothing, because mail programs open links by themselves; only its buttons do. */
async function review(req, url, env) {
  const id = Number(url.searchParams.get('id')), key = url.searchParams.get('key') ?? '';
  const valid = env.REVIEW_KEY && Number.isSafeInteger(id) && /^[0-9a-f]{64}$/.test(key)
    && await crypto.subtle.verify('HMAC', await secret(env), Uint8Array.from(key.match(/../g), h => parseInt(h, 16)), bytes(`review:${id}`));
  if (!valid) return page(403, '<p>Dieser Link ist ungültig.</p>');
  if (req.method === 'POST') {
    const action = new URLSearchParams(await req.text()).get('action');
    if (action === 'publish') await env.DB.prepare('UPDATE comments SET approved = 1 WHERE id = ?').bind(id).run();
    else if (action === 'delete') await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(id).run();
    else return page(400, '<p>Unbekannte Aktion.</p>');
  } else if (req.method !== 'GET') return page(405, '<p>Nicht erlaubt.</p>');
  const c = await env.DB.prepare('SELECT name, stars, text, lang, approved FROM comments WHERE id = ?').bind(id).first();
  if (!c) return page(req.method === 'POST' ? 200 : 404, '<p>Der Kommentar ist gelöscht.</p>');
  return page(200, `<p>${c.approved ? 'Veröffentlicht.' : 'Noch nicht veröffentlicht.'}</p><p>${stars(c.stars)} <b>${escape(c.name)}</b> (${escape(c.lang)})</p><blockquote>${escape(c.text)}</blockquote>
<form method="post">${c.approved ? '' : '<button name="action" value="publish">Veröffentlichen</button>'}<button name="action" value="delete">Löschen</button></form>`);
}

async function add(req, env, cors, ctx) {
  const { success } = await env.LIMIT.limit({ key: req.headers.get('cf-connecting-ip') ?? '' });
  if (!success) return reply(429, { error: 'limit' }, cors);
  if (!(Number(req.headers.get('content-length') ?? NaN) <= MAX_BODY)) return reply(413, { error: 'size' }, cors);
  const body = await req.json().catch(() => null), c = check(body);
  if (!c) return reply(400, { error: 'invalid' }, cors);
  // Only programs fill in the hidden field. They get the same answer, so they don't try again.
  if (!body.website) {
    const { id } = await env.DB.prepare('INSERT INTO comments (name, stars, text, lang, created) VALUES (?, ?, ?, ?, ?) RETURNING id')
      .bind(c.name, c.stars, c.text, c.lang, new Date().toISOString()).first();
    // The comment is safe by now: without a mail it still shows up in review.mjs.
    if (env.REVIEW_KEY && env.MAIL_TO) ctx.waitUntil(mail(c, id, env, new URL(req.url).origin).catch(e => console.error('mail', e.code, e.message)));
  }
  return reply(201, { ok: true }, cors);
}

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('origin') ?? '', url = new URL(req.url), known = allowed(origin, env);
    const cors = { vary: 'origin', ...known && { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' } };
    try {
      if (url.pathname === '/review') return await review(req, url, env);
      if (url.pathname !== '/comments') return reply(404, { error: 'path' }, cors);
      if (req.method === 'OPTIONS') return reply(204, null, cors);
      if (req.method === 'GET') return await list(url, env, cors);
      if (req.method !== 'POST') return reply(405, { error: 'method' }, cors);
      return known ? await add(req, env, cors, ctx) : reply(403, { error: 'origin' }, cors);
    } catch (e) {
      console.error(e.message);
      return reply(500, { error: 'server' }, cors);
    }
  },
};
