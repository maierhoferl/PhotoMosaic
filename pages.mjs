// node pages.mjs: writes the texts and search engine tags into index.html, one page per language, and sitemap.xml,
// and stamps the version (?v=) on every script and style address, so browsers never mix cached files of an older version.
// index.html is the template and the English page at once. Run again after every change.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LANGS, RTL } from './i18n.js';

const SITE = 'https://mosaic.lorenzmaierhofer.com/'; // the address search engines should list; GitHub Pages serves the same files
const url = code => SITE + (code === 'en' ? '' : `${code}/`);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Same markup as rich() in i18n.js, as HTML. */
const html = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/\[(.+?)\]/g, '<a href="https://$1" target="_blank" rel="noreferrer" dir="ltr">$1</a>');

function head(code, t) {
  const app = {
    '@context': 'https://schema.org', '@type': 'WebApplication', name: 'PhotoMosaic', url: url(code), description: t('desc'), inLanguage: code,
    image: `${SITE}og.png`, applicationCategory: 'MultimediaApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
    featureList: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(i => t(`why${i}`).replaceAll('**', '')),
  };
  return `<title>${esc(t('title'))}</title>
<meta name="description" content="${esc(t('desc'))}">
<link rel="canonical" href="${url(code)}">
${Object.keys(LANGS).map(l => `<link rel="alternate" hreflang="${l}" href="${url(l)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="PhotoMosaic">
<meta property="og:title" content="${esc(t('title'))}">
<meta property="og:description" content="${esc(t('desc'))}">
<meta property="og:url" content="${url(code)}">
<meta property="og:image" content="${SITE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(app).replace(/</g, '\\u003c')}</script>`;
}

const MODES = ['photo', 'stone', 'word'].map(m => `mode-${m}.jpg`); // examples on the start screen
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const list = dir => readdirSync(new URL(dir, import.meta.url)).filter(f => f.endsWith('.js')).sort();
/** Put version v on every address of an own script. libheif (.mjs) stays without: big, and it does not change. */
const stamp = (js, v) => js.replace(/((?:from |import\(|new URL\()(['`])[^'`\n]+?\.js)(?:\?v=\w*)?\2/g, (_, start, quote) => start + v + quote);

/** All generated files as [path, content]. */
export async function pages() {
  const template = read('index.html'), scripts = list('.').map(f => [f, read(f)]), out = [];
  const hash = createHash('sha256'); // of the contents without stamps, so running twice changes nothing
  for (const [f, js] of scripts) hash.update(f + stamp(js, ''));
  for (const f of [...list('lang/').map(l => `lang/${l}`), 'style.css', 'icon.svg', 'logo.svg', ...MODES]) hash.update(f + read(f));
  const v = `?v=${hash.digest('hex').slice(0, 8)}`;
  for (const [f, js] of scripts) out.push([f, stamp(js, v)]);
  for (const code of Object.keys(LANGS)) {
    const texts = (await import(`./lang/${code}.js`)).default;
    const t = key => { if (!(key in texts)) throw new Error(`${code}: no text ${key}`); return texts[key].replace(/\{(\w+)\}/g, (_, k) => t(k)); };
    let page = template
      .replace(/<html[^>]*>/, `<html lang="${code}"${RTL.includes(code) ? ' dir="rtl"' : ''}>`)
      .replace(/(<!-- seo[^>]*-->\n)[\s\S]*?(\n<!-- \/seo -->)/, (_, a, b) => a + head(code, t) + b)
      .replace(/<(\w+)([^>]*\sdata-t="(\w+)"[^>]*)>[\s\S]*?<\/\1>/g, (_, tag, attrs, key) => `<${tag}${attrs}>${html(t(key))}</${tag}>`);
    page = page.replace(/(href|src)="(icon\.svg|style\.css|app\.js|logo\.svg|mode-\w+\.jpg)(?:\?v=\w*)?"/g, `$1="${code === 'en' ? '' : '../'}$2${v}"`)
      .replace(/href="comments\/"/g, `href="${code === 'en' ? '' : '../'}comments/"`);
    out.push([code === 'en' ? 'index.html' : `${code}/index.html`, page]);
  }
  out.push(['comments/index.html', read('comments/index.html').replace(/(href|src)="\.\.\/([\w.]+\.(?:svg|css|js))(?:\?v=\w*)?"/g, `$1="../$2${v}"`)]); // one page for all languages, comments.js fills in the texts
  out.push(['sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(LANGS).map(l => `  <url><loc>${url(l)}</loc></url>`).join('\n')}
  <url><loc>${SITE}comments/</loc></url>
</urlset>
`]);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) for (const [path, content] of await pages()) {
  const file = new URL(path, import.meta.url);
  mkdirSync(new URL('.', file), { recursive: true }); writeFileSync(file, content);
}
