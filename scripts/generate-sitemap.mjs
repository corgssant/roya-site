import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE_ORIGIN = 'https://royaengine.com';

const SKIP_DIRS = new Set(['.git', 'node_modules', 'scripts']);

function isNoindex(html) {
  const metas = html.match(/<meta\b[^>]*>/gi) || [];
  return metas.some((tag) => {
    if (!/name\s*=\s*["']robots["']/i.test(tag)) return false;
    const content = /content\s*=\s*["']([^"']*)["']/i.exec(tag);
    return content ? /\bnoindex\b/i.test(content[1]) : false;
  });
}

export function discoverHtmlPages(rootDir) {
  const pages = [];

  function walk(dir) {
    for (const name of readdirSync(dir)) {
      if (name.startsWith('.')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(full);
        continue;
      }
      if (!name.endsWith('.html') || name.includes('backup')) continue;
      const rel = relative(rootDir, full).split('\\').join('/');
      if (isNoindex(readFileSync(full, 'utf8'))) continue;
      pages.push(rel);
    }
  }

  walk(rootDir);
  pages.sort((a, b) => {
    if (a === 'index.html') return -1;
    if (b === 'index.html') return 1;
    return a.localeCompare(b);
  });
  return pages;
}

export function locFor(rel) {
  if (rel === 'index.html') return `${SITE_ORIGIN}/`;
  if (rel.endsWith('/index.html')) {
    const dir = rel.slice(0, -'index.html'.length);
    const encoded = dir.split('/').filter(Boolean).map((part) => encodeURIComponent(part)).join('/');
    return `${SITE_ORIGIN}/${encoded}/`;
  }
  const encoded = rel.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `${SITE_ORIGIN}/${encoded}`;
}

function pageMeta(rel) {
  if (rel === 'index.html') return { changefreq: 'weekly', priority: '1.0' };
  if (rel === 'privacy.html' || rel === 'terms.html') return { changefreq: 'yearly', priority: '0.3' };
  if (/^(licensees|licensors|pricing|security|faqs)\/index\.html$/.test(rel)) {
    return { changefreq: 'monthly', priority: '0.8' };
  }
  return { changefreq: 'monthly', priority: '0.5' };
}

function utcToday() {
  return new Date().toISOString().slice(0, 10);
}

function lastmod(rootDir, rel) {
  let porcelain;
  try {
    porcelain = execFileSync('git', ['status', '--porcelain', '--', rel], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
  if (porcelain.trim()) return utcToday();
  try {
    const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', rel], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  } catch {
    return null;
  }
}

export function sitemapEntries(rootDir) {
  return discoverHtmlPages(rootDir).map((rel) => ({
    loc: locFor(rel),
    lastmod: lastmod(rootDir, rel),
    ...pageMeta(rel),
  }));
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function renderSitemap(entries) {
  const urls = entries.map((entry) => {
    const lines = ['  <url>', `    <loc>${escapeXml(entry.loc)}</loc>`];
    if (entry.lastmod) lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
    lines.push(
      `    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`,
      `    <priority>${escapeXml(entry.priority)}</priority>`,
      '  </url>',
    );
    return lines.join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export function writeSitemap(rootDir) {
  const xml = renderSitemap(sitemapEntries(rootDir));
  writeFileSync(join(rootDir, 'sitemap.xml'), xml);
  return xml;
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
}

if (isDirectRun()) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  writeSitemap(root);
}
