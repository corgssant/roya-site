import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { locFor } from './generate-sitemap.mjs';

const root = join(import.meta.dirname, '..');

const CAL = 'https://calendar.app.google/Ambc848f9N7fUHzFA';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules' || name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      walk(full, out);
      continue;
    }
    out.push(full);
  }
  return out;
}

function htmlPages() {
  return walk(root).filter((file) => {
    const rel = relative(root, file).replaceAll('\\', '/');
    return rel.endsWith('.html') && !rel.split('/').includes('scripts') && !rel.includes('backup');
  });
}

function count(text, pattern) {
  return [...text.matchAll(pattern)].length;
}

test('published text keeps the revamp hard rules', () => {
  const files = walk(root).filter((file) => {
    const rel = relative(root, file).replaceAll('\\', '/');
    if (rel.endsWith('.test.mjs')) return false;
    return /\.(html|txt|xml|json|webmanifest|mjs|yml|yaml|css|js)$/.test(rel);
  });
  const phrases = [
    'fewer audits',
    'no more audits',
    '360 Forensic',
    'no payment until',
    'no implementation',
    'setup costs',
    'free pilot',
    'five-minute export',
    'Let us worry',
    'trusted by',
    '\u2014',
    '\u2013',
    '&mdash;',
    '&ndash;',
  ];
  const money = ['$402,945.00', '$321,155.00', '$81,790.00', '$12,846.20', '$100M+', '$100K', '$50M', '$100'];
  const hits = [];
  for (const file of files) {
    const rel = relative(root, file).replaceAll('\\', '/');
    const text = readFileSync(file, 'utf8');
    for (const phrase of phrases) {
      if (text.toLowerCase().includes(phrase.toLowerCase())) hits.push(`${rel}: ${phrase}`);
    }
    let stripped = text;
    for (const amount of money) stripped = stripped.replaceAll(amount, '');
    if (/\$\d/.test(stripped)) hits.push(`${rel}: unexpected dollar amount`);
    const replaced = text.replace(/does not replace an audit/gi, '');
    if (/replaces an audit|replaces audits|replace audits/i.test(replaced)) hits.push(`${rel}: audit-replacement claim`);
  }
  assert.deepEqual(hits, []);
});

test('AI-native and agentic stay in the allowed places', () => {
  const read = (rel) => readFileSync(join(root, rel), 'utf8');
  const headBody = (rel) => {
    const html = read(rel);
    return {
      head: html.match(/<head[\s\S]*?<\/head>/i)?.[0] || '',
      body: html.match(/<body[\s\S]*?<\/body>/i)?.[0] || '',
    };
  };
  const home = headBody('index.html');
  assert.equal(count(home.body, /\bagentic\b/gi), 1);
  assert.equal(count(home.head, /\bAI-native\b/gi), 0);
  assert.equal(count(home.body, /\bAI-native\b/gi), 0);
  assert.ok(count(home.head, /\bagentic\b/gi) >= 1);

  for (const rel of ['licensees/index.html', 'licensors/index.html']) {
    const page = headBody(rel);
    assert.equal(count(page.head, /\bagentic\b/gi), 0, rel);
    assert.equal(count(page.body, /\bagentic\b/gi), 1, rel);
    assert.equal(count(page.head + page.body, /\bAI-native\b/gi), 0, rel);
  }

  for (const rel of ['pricing/index.html', 'security/index.html', 'faqs/index.html', 'privacy.html', 'terms.html']) {
    const html = read(rel);
    assert.equal(count(html, /\bagentic\b/gi), 0, rel);
    assert.equal(count(html, /\bAI-native\b/gi), 0, rel);
  }

  const llms = read('llms.txt');
  assert.equal(count(llms, /\bAI-native\b/gi), 1);
  assert.equal(count(llms, /\bagentic\b/gi), 1);

  const chat = read('assets/site.js');
  assert.equal(count(chat, /\bAI-native\b/gi), 1);
  assert.equal(count(chat, /\bagentic\b/gi), 1);
});

test('primary pages book Vlad and keep the pilot line', () => {
  const primary = [
    'index.html',
    'licensees/index.html',
    'licensors/index.html',
    'pricing/index.html',
    'security/index.html',
    'faqs/index.html',
  ];
  for (const rel of primary) {
    const html = readFileSync(join(root, rel), 'utf8');
    assert.ok(html.includes(CAL), rel);
    assert.equal(html.includes('cM2LckjCnoHXDM2CA'), false, rel);
    assert.match(html, /data-chat="on"/, rel);
    assert.match(html, /<link\s+rel="describedby"\s+href="https:\/\/royaengine\.com\/llms\.txt">/, rel);
  }
  const licensees = readFileSync(join(root, 'licensees/index.html'), 'utf8');
  assert.match(licensees, /Start for free with one license/);
  assert.match(licensees, /not affiliated with, sponsored by, or endorsed by these licensors/);
  assert.match(readFileSync(join(root, 'index.html'), 'utf8'), /24 hours to a live workspace/);
  assert.match(readFileSync(join(root, 'licensors/index.html'), 'utf8'), /24 hours to a live workspace/);
  assert.match(readFileSync(join(root, 'licensors/index.html'), 'utf8'), /Start with one agreement/);
  assert.equal(readFileSync(join(root, 'privacy.html'), 'utf8').includes('data-chat="on"'), false);
});

test('every page links to llms.txt and robots.txt references it', () => {
  for (const file of htmlPages()) {
    const html = readFileSync(file, 'utf8');
    const rel = relative(root, file);
    assert.ok(
      /<link\s+rel="describedby"\s+href="https:\/\/royaengine\.com\/llms\.txt">/.test(html),
      `${rel} is missing the llms.txt describedby link`,
    );
  }
  const robots = readFileSync(join(root, 'robots.txt'), 'utf8');
  assert.match(robots, /^Sitemap: https:\/\/royaengine\.com\/sitemap\.xml$/m);
  assert.match(robots, /https:\/\/royaengine\.com\/llms\.txt/);
});

test('software schema names Roya Engine and has no price or offer', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) =>
    JSON.parse(match[1]),
  );
  assert.ok(blocks.length >= 2);
  for (const block of blocks) assert.equal(JSON.stringify(block).includes('"price"'), false);

  const software = blocks.find((block) => block['@type'] === 'SoftwareApplication');
  assert.ok(software);
  assert.equal(software.name, 'Roya Engine');
  assert.equal(software.alternateName, 'Roya');
  assert.equal(software.offers, undefined);
  assert.equal(software.price, undefined);
  assert.equal(software.creator.name, 'Roya Engine');
  assert.equal(software.creator.alternateName, 'Roya');
  assert.equal(software.creator.legalName, 'Roya Engine, Inc.');

  const linkedIn = 'https://www.linkedin.com/company/roya-royalty-reporting';
  const org = blocks.find((block) => block['@type'] === 'Organization');
  assert.ok(org);
  assert.equal(org.name, 'Roya Engine');
  assert.equal(org.alternateName, 'Roya');
  assert.equal(org.legalName, 'Roya Engine, Inc.');
  assert.equal(org.url, 'https://royaengine.com');
  assert.deepEqual(org.sameAs, [linkedIn]);
  assert.deepEqual(software.creator.sameAs, [linkedIn]);
  assert.doesNotMatch(html, /TODO: add the Roya Engine company LinkedIn URL/);
  assert.ok(readFileSync(join(root, 'llms.txt'), 'utf8').includes(linkedIn));
});

test('sitemap is well-formed XML and lists every HTML page', () => {
  const xml = readFileSync(join(root, 'sitemap.xml'), 'utf8');
  execFileSync('python3', ['-c', `
import sys, xml.etree.ElementTree as ET
tree = ET.parse(sys.argv[1])
root = tree.getroot()
assert root.tag == "{http://www.sitemaps.org/schemas/sitemap/0.9}urlset", root.tag
ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
locs = []
for url in root:
    assert url.tag == "{http://www.sitemaps.org/schemas/sitemap/0.9}url"
    loc = url.find("sm:loc", ns)
    assert loc is not None and loc.text.startswith("https://royaengine.com/")
    locs.append(loc.text)
    for child in url:
        assert child.tag in {
            "{http://www.sitemaps.org/schemas/sitemap/0.9}loc",
            "{http://www.sitemaps.org/schemas/sitemap/0.9}lastmod",
            "{http://www.sitemaps.org/schemas/sitemap/0.9}changefreq",
            "{http://www.sitemaps.org/schemas/sitemap/0.9}priority",
        }
print("\\n".join(locs))
`, join(root, 'sitemap.xml')], { encoding: 'utf8' });

  const locs = new Set(
    xml.match(/<loc>([^<]+)<\/loc>/g).map((line) => line.replace(/<\/?loc>/g, '')),
  );
  for (const file of htmlPages()) {
    const rel = relative(root, file).replaceAll('\\', '/');
    const loc = locFor(rel);
    assert.ok(locs.has(loc), `missing ${loc}`);
  }
});
