// Cloudflare Worker for mosaic.lorenzmaierhofer.com: shows the site from GitHub Pages, so a push to main is all it takes to publish.
const SITE = 'https://maierhoferl.github.io/PhotoMosaic';

export default {
  async fetch(req) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    const { pathname, search } = new URL(req.url);
    const res = await fetch(new Request(SITE + pathname + search, req), { redirect: 'manual' });
    const to = res.headers.get('location');
    if (!to?.startsWith(`${SITE}/`)) return res;
    const own = new Response(res.body, res); // GitHub redirects /de to its own address of /de/
    own.headers.set('location', to.slice(SITE.length));
    return own;
  },
};
