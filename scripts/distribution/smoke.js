const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { root, surface, pin, compareManifest } = require('./release');
const { compare, parseTarget } = require('./native');
const { collectDesktop, collectMedia } = require('./notices');
const { build } = require('./site');
const { editSample } = require('../../distribution/web/demo');

const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const r = surface(pin);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scriptcut-distribution-'));

function checkDownloadStrings() {
  for (const name of ['README.md', 'README.es.md', 'docs/FIRST_EXPORT.md', 'docs/VERIFY_RELEASE.md']) {
    const doc = read(name);
    assert(doc.includes(r.dmg), 'Download is stale in ' + name);
    assert(!doc.includes('/releases/latest'), name);
    assert(!/\/Users\/|\/private\/tmp\/|\bxattr\s+-d/.test(doc), name);
    for (const [, link] of doc.matchAll(/(?:\]\(|(?:src|href)=")([^")]+)/g)) {
      if (/^(https:|#)/.test(link)) continue;
      assert(fs.existsSync(path.resolve(root, path.dirname(name), link.split('#')[0])), link);
    }
  }
  for (const [name, slug] of [['README.md', ''], ['README.es.md', 'es.html']]) {
    const readme = read(name);
    assert(readme.includes('https://blog.triherm.com/ScriptCut/' + slug + '#verify'));
    assert(readme.includes('macOS ' + r.os) && readme.includes(r.sizeMB + ' MB') && readme.includes(r.modelMB + ' MB'));
    assert(readme.includes(r.release) && readme.includes('AGPL-3.0-or-later') && readme.includes('LICENSES/CutScript-MIT.txt'));
  }
  for (const expected of [r.commit, r.artifact.sha256, r.artifact.bytes.toLocaleString('en-US'), r.sums]) {
    assert(read('docs/VERIFY_RELEASE.md').includes(expected), 'Update the verification guide');
  }
  const cask = read('Casks/scriptcut.rb');
  const version = r.releaseTag.slice(1);
  assert(cask.includes('version "' + version + '"'));
  assert(cask.includes('sha256 "' + r.artifact.sha256 + '"'));
  assert(cask.replaceAll('#{version}', version).includes('url "' + r.dmg + '"'));
  assert(cask.includes('depends_on arch: :arm64') && cask.includes('app "ScriptCut.app"'));
  assert.equal(r.minimumMacOS, '15.0', 'Review the cask and support matrix for a new deployment target');
  assert(cask.includes('depends_on macos: :sequoia'));
  assert(!/\b(?:zap|preflight|postflight|system_command|installer)\b/.test(cask));
  assert.throws(() => surface({ ...pin, commit: 'main' }));
  assert.throws(() => surface({ ...pin, releaseTag: 'latest' }));
  assert.throws(() => surface({ ...pin, artifact: { ...pin.artifact, filename: '../ScriptCut.dmg' } }));
  assert.throws(() => surface({ ...pin, artifact: { ...pin.artifact, sha256: 'no_check' } }));
  assert.throws(() => compareManifest(pin, { ...pin, commit: 'a'.repeat(40) }), /commit/);
}

function checkSite() {
  const dir = build(path.join(temp, 'site'));
  for (const lang of ['en', 'es']) {
    const html = fs.readFileSync(path.join(dir, lang === 'es' ? 'es.html' : 'index.html'), 'utf8');
    assert(html.includes('lang="' + lang + '"'));
    assert(html.includes('data-sha256="' + r.artifact.sha256 + '"'));
    assert(html.includes('data-bytes="' + r.artifact.bytes + '"'));
    assert(html.includes(r.dmg) && html.includes(r.sums) && html.includes(r.release) && html.includes(r.source));
    assert(html.includes("connect-src 'none'") && html.includes("form-action 'none'"));
    assert(!/<form\b|<iframe\b|src="https?:|\/Users\/|\bundefined\b|\bnull\b/.test(html));
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, 'Duplicate ID breaks tabs, hash or label targets');
    for (const [,ref] of html.matchAll(/(?:href="#|aria-(?:controls|describedby|labelledby)="|for=")([^"]+)"/g)) {
      assert(ids.includes(ref), ref);
    }
    for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (ref.startsWith('https://') || ref.startsWith('#')) continue;
      assert(fs.statSync(path.join(dir, ref)).size > 0, ref);
    }
  }
  const original = new Float32Array(100).map((_, i) => i);
  const words = [{ start: 0, end: .1 }, { start: .1, end: .2 }, { start: .4, end: .6 }];
  const edit = editSample(original, words, 100, new Set([0, 1]));
  assert.equal(edit.duration, .8);
  assert.equal(edit.times[2].start, .2);
  assert.equal(edit.samples[0], 20);
  assert.equal(edit.samples[79], 99);
  const separated = editSample(original, words, 100, new Set([0, 2]));
  assert.equal(separated.samples[30], 60);
  assert.equal(separated.samples.length, 70);
  assert.deepEqual(editSample(original, words, 100, new Set()).samples, original);
}

function checkPackaging() {
  assert(compare('15.10', '15.9') > 0);
  assert(compare('15.0.1', '15.0') > 0);
  assert.equal(compare('15.0', '15.0.0'), 0);
  assert.equal(parseTarget('platform MACOS\n   minos 15.2\n sdk 15.4\n version 8.3'), '15.2');
  assert.equal(parseTarget('LC_VERSION_MIN_MACOSX\n cmdsize 16\n version 11.0'), '11.0');
  assert.throws(() => parseTarget('platform IOS\n minos 17.0'));
  const keg = path.join(temp, 'Cellar', 'demo', '1');
  fs.mkdirSync(path.join(keg, 'bin'), { recursive: true });
  const file = path.join(keg, 'bin/demo');
  fs.writeFileSync(file, 'sample');
  fs.writeFileSync(path.join(keg, 'COPYING'), 'test');
  fs.writeFileSync(path.join(keg, 'sbom.spdx.json'), JSON.stringify({ packages: [{
    name: 'demo', SPDXID: 'SPDXRef-Archive-demo-src', downloadLocation: 'https://example.org/source.tar.gz?private=test',
  }] }));
  const dest = path.join(temp, 'media');
  const out = collectMedia(new Map([[file, { target: 'demo' }], [__filename, { target: '/tmp/manual' }]]), dest);
  assert.deepEqual(out.unknown, ['manual']);
  assert.equal(out.components[0].source, null);
  assert.equal(fs.readFileSync(path.join(dest, 'demo/COPYING'), 'utf8'), 'test');
  assert(!fs.readFileSync(path.join(dest, 'inventory.json'), 'utf8').includes(temp));

  // No Electron development binary or dist/version file exists on a clean CI machine.
  const scratch = path.join(temp, 'clean-build');
  const extracted = path.join(scratch, 'mac-arm64');
  fs.mkdirSync(path.join(scratch, 'frontend'), { recursive: true });
  fs.mkdirSync(extracted);
  fs.writeFileSync(path.join(scratch, 'frontend/package-lock.json'), '{"packages":{}}');
  fs.writeFileSync(path.join(scratch, 'package-lock.json'), '{"packages":{"node_modules/electron":{"version":"1.2.3"}}}');
  fs.writeFileSync(path.join(extracted, 'LICENSE'), 'Electron notice');
  assert.throws(() => collectDesktop(scratch, extracted, '1.2.3'), /incomplete/);
  fs.writeFileSync(path.join(extracted, 'LICENSES.chromium.html'), 'Chromium notices');
  assert.throws(() => collectDesktop(scratch, extracted, '9.9.9'), /version/);
  collectDesktop(scratch, extracted, '1.2.3');
  const folder = path.join(extracted, 'Electron.app/Contents/Resources/LICENSES/desktop');
  assert.equal(fs.readFileSync(path.join(folder, 'electron/LICENSES.chromium.html'), 'utf8'), 'Chromium notices');
  assert.equal(JSON.parse(fs.readFileSync(path.join(folder, 'inventory.json'), 'utf8')).electron.version, '1.2.3');
}

try {
  checkDownloadStrings();
  checkSite();
  checkPackaging();
  console.log('Distribution checks passed for the READMEs, cask, site, sample edits and macOS packaging.');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
