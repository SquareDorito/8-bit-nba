import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildOgCopy, fetchGameMeta } from './_gameMeta.js';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function replaceMetaTag(html, attrName, attrValue, content) {
  const escaped = escapeHtml(content);
  const re = new RegExp(
    `<meta\\s+${attrName}="${attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s+content="[^"]*"\\s*\\/?>`,
    'i'
  );
  const tag = `<meta ${attrName}="${attrValue}" content="${escaped}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace('</head>', `    ${tag}\n  </head>`);
}

let cachedIndexHtml = null;

async function getBaseHtml(origin) {
  if (cachedIndexHtml) return cachedIndexHtml;
  try {
    cachedIndexHtml = readFileSync(join(process.cwd(), 'dist', 'index.html'), 'utf8');
    return cachedIndexHtml;
  } catch {
    const res = await fetch(`${origin}/index.html`);
    if (res.ok) {
      cachedIndexHtml = await res.text();
      return cachedIndexHtml;
    }
    throw new Error('Could not load built index.html');
  }
}

export default async function handler(req, res) {
  const rawEvent = Array.isArray(req.query?.event) ? req.query.event[0] : req.query?.event;
  const eventId = String(rawEvent || '999000').replace(/[^a-zA-Z0-9_-]/g, '');

  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'hoopbit.kennoh.xyz';
  const origin = `${proto}://${host}`;

  try {
    const [baseHtml, meta] = await Promise.all([getBaseHtml(origin), fetchGameMeta(eventId)]);
    const { title, description } = buildOgCopy(meta);

    const canonicalUrl = `${origin}/watch/game/${eventId}`;
    const ogImageUrl = meta
      ? `${origin}/api/og?event=${encodeURIComponent(meta.id)}`
      : `${origin}/og-image.png`;

    let html = baseHtml.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`);
    html = replaceMetaTag(html, 'name', 'description', description);
    html = replaceMetaTag(html, 'property', 'og:title', title);
    html = replaceMetaTag(html, 'property', 'og:description', description);
    html = replaceMetaTag(html, 'property', 'og:url', canonicalUrl);
    html = replaceMetaTag(html, 'property', 'og:image', ogImageUrl);
    html = replaceMetaTag(html, 'property', 'og:image:alt', title);
    html = replaceMetaTag(html, 'name', 'twitter:title', title);
    html = replaceMetaTag(html, 'name', 'twitter:description', description);
    html = replaceMetaTag(html, 'name', 'twitter:image', ogImageUrl);

    const cacheControl =
      meta?.phase === 'post'
        ? 'public, s-maxage=3600, stale-while-revalidate=86400'
        : meta?.phase === 'in'
          ? 'public, s-maxage=10, stale-while-revalidate=20'
          : 'public, s-maxage=30, stale-while-revalidate=120';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('X-Hoopbit-OG', meta ? `${meta.phase}:${meta.away.abbr}@${meta.home.abbr}` : 'default');
    return res.status(200).send(html);
  } catch {
    res.setHeader('Location', `/#/watch/game/${eventId}`);
    return res.status(302).end();
  }
}
