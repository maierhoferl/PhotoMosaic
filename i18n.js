/** English, the other nine most spoken languages, and German. Only the one in use is loaded. */
export const LANGS = {
  en: 'English', zh: '中文', hi: 'हिन्दी', es: 'Español', fr: 'Français', ar: 'العربية',
  bn: 'বাংলা', pt: 'Português', ru: 'Русский', ur: 'اردو', de: 'Deutsch',
};
// ponytail: emoji flags, Windows shows them as country letters (GB). Draw SVG flags if that matters.
export const FLAGS = { en: '🇬🇧', zh: '🇨🇳', hi: '🇮🇳', es: '🇪🇸', fr: '🇫🇷', ar: '🇸🇦', bn: '🇧🇩', pt: '🇧🇷', ru: '🇷🇺', ur: '🇵🇰', de: '🇩🇪' };
export const RTL = ['ar', 'ur'];

let texts = {}, wanted = '';
export let num, pct;

/** Keep a name or measurement in its own reading direction inside any sentence. */
export const iso = v => `\u2068${v}\u2069`;

/** Text for key. {x} takes values.x, or else the text with key x. */
export const t = (key, values = {}) => (texts[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => k in values ? iso(values[k]) : t(k));

/** Fill el with text that may hold **bold** and [host/path] links. */
export function rich(el, text) {
  el.replaceChildren(...text.split(/(\*\*.+?\*\*|\[.+?\])/).filter(Boolean).map(part => {
    if (part.startsWith('**')) { const b = document.createElement('b'); b.textContent = part.slice(2, -2); return b; }
    if (!part.startsWith('[')) return part;
    const a = document.createElement('a'); a.textContent = part.slice(1, -1); a.href = `https://${a.textContent}`;
    a.target = '_blank'; a.rel = 'noreferrer'; a.dir = 'ltr'; return a;
  }));
}

/** Returns false if a newer choice overtook this one while loading. */
export async function setLang(code) {
  wanted = code;
  const loaded = (await import(`./lang/${code}.js?v=55842473`)).default;
  if (wanted !== code) return false;
  texts = loaded;
  num = new Intl.NumberFormat(code, { maximumFractionDigits: 1, numberingSystem: 'latn' });
  pct = new Intl.NumberFormat(code, { style: 'percent', maximumFractionDigits: 0, numberingSystem: 'latn' });
  document.documentElement.lang = code; document.documentElement.dir = RTL.includes(code) ? 'rtl' : 'ltr';
  document.title = t('title');
  try { localStorage.setItem('lang', code); } catch { /* storage blocked: choice lasts for this visit */ }
  return true;
}

/** Address of the page in that language, see pages.mjs. */
export const pageOf = code => new URL(code === 'en' ? './' : `./${code}/`, import.meta.url).href;

/** Language of the address (/de/ or ?lang=de, for pages that embed comments/), else last choice, else the first browser language there is a translation for, else English. */
export async function startLang() {
  let saved; try { saved = localStorage.getItem('lang'); } catch { /* storage blocked */ }
  const code = [location.pathname.match(/\/(\w\w)\/(index\.html)?$/)?.[1], new URLSearchParams(location.search).get('lang'), saved, ...navigator.languages.map(l => l.split('-')[0])].find(l => Object.hasOwn(LANGS, l)) ?? 'en';
  await setLang(code); return code;
}
