import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { discoverHtmlPages, locFor, renderSitemap, sitemapEntries } from './generate-sitemap.mjs';

test('locFor maps the home page and encodes other paths', () => {
  assert.equal(locFor('index.html'), 'https://royaengine.com/');
  assert.equal(locFor('licensees/index.html'), 'https://royaengine.com/licensees/');
  assert.equal(locFor('privacy.html'), 'https://royaengine.com/privacy.html');
  assert.equal(locFor('guides/royalty reporting.html'), 'https://royaengine.com/guides/royalty%20reporting.html');
});

test('discoverHtmlPages lists real pages and skips backups, noindex, and dependencies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'roya-sitemap-'));
  try {
    writeFileSync(join(dir, 'index.html'), '<html></html>');
    writeFileSync(join(dir, 'privacy.html'), '<html></html>');
    writeFileSync(join(dir, 'index-backup-old.html'), '<html></html>');
    writeFileSync(join(dir, 'draft.html'), '<meta name="robots" content="noindex, nofollow">');
    mkdirSync(join(dir, 'node_modules', 'pkg'), { recursive: true });
    writeFileSync(join(dir, 'node_modules', 'pkg', 'index.html'), '<html></html>');
    mkdirSync(join(dir, 'guides'));
    writeFileSync(join(dir, 'guides', 'start.html'), '<html></html>');

    assert.deepEqual(discoverHtmlPages(dir), ['index.html', 'guides/start.html', 'privacy.html']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('renderSitemap emits valid urlset XML without prices', () => {
  const xml = renderSitemap([
    { loc: 'https://royaengine.com/', lastmod: '2026-11-29', changefreq: 'weekly', priority: '1.0' },
    { loc: 'https://royaengine.com/privacy.html', lastmod: null, changefreq: 'yearly', priority: '0.3' },
  ]);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<loc>https:\/\/royaengine\.com\/<\/loc>/);
  assert.match(xml, /<lastmod>2026-11-29<\/lastmod>/);
  assert.doesNotMatch(xml, /<lastmod><\/lastmod>/);
  assert.doesNotMatch(xml, /price|offer/i);
  assert.equal(xml.endsWith('\n'), true);
});

test('sitemapEntries assigns home and legal metadata', () => {
  const dir = mkdtempSync(join(tmpdir(), 'roya-sitemap-meta-'));
  try {
    writeFileSync(join(dir, 'index.html'), '<html></html>');
    writeFileSync(join(dir, 'terms.html'), '<html></html>');
    writeFileSync(join(dir, 'about.html'), '<html></html>');
    const entries = sitemapEntries(dir);
    const byLoc = Object.fromEntries(entries.map((entry) => [entry.loc, entry]));
    assert.equal(byLoc['https://royaengine.com/'].priority, '1.0');
    assert.equal(byLoc['https://royaengine.com/'].changefreq, 'weekly');
    assert.equal(byLoc['https://royaengine.com/terms.html'].priority, '0.3');
    assert.equal(byLoc['https://royaengine.com/terms.html'].changefreq, 'yearly');
    assert.equal(byLoc['https://royaengine.com/about.html'].priority, '0.5');
    assert.equal(byLoc['https://royaengine.com/about.html'].changefreq, 'monthly');
    assert.equal(byLoc['https://royaengine.com/'].lastmod, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('lastmod uses the git date for committed pages and today for uncommitted edits', () => {
  const dir = mkdtempSync(join(tmpdir(), 'roya-sitemap-git-'));
  const git = (args, env = {}) => execFileSync('git', args, {
    cwd: dir,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
  try {
    git(['init']);
    git(['config', 'user.email', 'sitemap-test@example.com']);
    git(['config', 'user.name', 'Sitemap Test']);
    writeFileSync(join(dir, 'index.html'), '<html></html>');
    git(['add', 'index.html']);
    git(['commit', '-m', 'init'], {
      GIT_AUTHOR_DATE: '2020-01-02T00:00:00Z',
      GIT_COMMITTER_DATE: '2020-01-02T00:00:00Z',
    });
    assert.equal(sitemapEntries(dir)[0].lastmod, '2020-01-02');

    writeFileSync(join(dir, 'index.html'), '<html>changed</html>');
    assert.equal(sitemapEntries(dir)[0].lastmod, new Date().toISOString().slice(0, 10));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
