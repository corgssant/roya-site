import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';

const root = join(import.meta.dirname, '..');

const banned = [/AI-native/i, /\bagentic\b/i, /AI agents/i];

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

test('published text does not use banned phrases', () => {
  const files = walk(root).filter((file) => {
    const rel = relative(root, file).replaceAll('\\', '/');
    if (rel.endsWith('.test.mjs')) return false;
    return /\.(html|txt|xml|json|webmanifest|mjs|yml|yaml)$/.test(rel);
  });
  const hits = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of banned) {
      if (pattern.test(text)) hits.push(`${relative(root, file)}: ${pattern}`);
    }
  }
  assert.deepEqual(hits, []);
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
    const loc = rel === 'index.html'
      ? 'https://royaengine.com/'
      : `https://royaengine.com/${rel.split('/').map(encodeURIComponent).join('/')}`;
    assert.ok(locs.has(loc), `missing ${loc}`);
  }
});
