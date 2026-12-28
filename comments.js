// The page comments/: rate PhotoMosaic, tell what you built, and browse what others wrote. Server side in comments-api/.
import { LANGS, FLAGS, setLang, startLang, t, num } from './i18n.js?v=4d2f67d6';

const API = 'https://photomosaic-comments.maierhofer-l.workers.dev/comments'; // also in the security policy of comments/index.html
const $ = id => document.getElementById(id);
let loaded = [], sum = null, failed = false, answer = '', busy = false;

function make(tag, props, ...children) { const el = Object.assign(document.createElement(tag), props); el.append(...children); return el; }

/** Comments are strangers' text: only ever set as text, never as HTML. */
function card(c) {
  const stars = make('span', { className: 'rated', role: 'img', ariaLabel: t('cStar', { n: c.stars }) }, '★'.repeat(c.stars), make('span', {}, '★'.repeat(5 - c.stars)));
  const day = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', numberingSystem: 'latn' }).format(new Date(c.created));
  return make('article', {}, stars, make('p', { lang: c.lang, dir: 'auto' }, c.text), make('footer', {}, make('b', { dir: 'auto' }, c.name), make('time', { dateTime: c.created }, day)));
}

function show() {
  $('average').textContent = failed && !loaded.length ? t('cLoadBad') : !sum ? '' : sum.count ? t('cAverage', { avg: num.format(sum.average), n: num.format(sum.count) }) : t('cNone');
  $('list').replaceChildren(...loaded.map(card));
  $('more').hidden = !sum?.more && !failed;
  $('answer').textContent = answer && t(answer);
}

async function load() {
  $('more').disabled = true;
  try {
    const res = await fetch(API + (loaded.length ? `?before=${loaded.at(-1).id}` : ''));
    if (!res.ok) throw new Error(res.status);
    sum = await res.json(); loaded.push(...sum.comments); failed = false;
  } catch { failed = true; }
  $('more').disabled = false; show();
}

function relabel() {
  document.title = `${t('comments')} | PhotoMosaic`;
  $('flag').textContent = FLAGS[$('lang').value];
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-aria]')) el.ariaLabel = t(el.dataset.aria);
  for (const el of $('stars').querySelectorAll('input')) el.ariaLabel = t('cStar', { n: el.value });
  $('home').ariaLabel = t('cBack'); show();
}

$('write').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  busy = $('send').disabled = true; answer = ''; show();
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
      name: $('name').value, text: $('text').value, stars: Number(new FormData($('write')).get('stars')), lang: $('lang').value, website: $('website').value,
    }) });
    answer = res.ok ? 'cThanks' : res.status === 429 ? 'cWait' : 'cBad';
    if (res.ok) $('write').hidden = true;
  } catch { answer = 'cBad'; }
  busy = $('send').disabled = false; show();
};
$('more').onclick = load;
$('stars').append(...[1, 2, 3, 4, 5].map(n => make('label', {}, make('input', { type: 'radio', name: 'stars', value: n, required: true }), '★')));
$('lang').append(...Object.entries(LANGS).map(([code, name]) => make('option', { value: code, lang: code }, name)));
$('lang').onchange = async () => { if (await setLang($('lang').value)) relabel(); };
$('lang').value = await startLang();
relabel();
await load();
