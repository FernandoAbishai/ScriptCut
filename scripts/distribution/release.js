const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { formatPublicArtifactFilename } = require('../release-identity');
const { verifyPublishedRelease } = require('../check-published-release');
const { inspect } = require('./native');

const root = path.resolve(__dirname, '../..');
const repo = 'FernandoAbishai/ScriptCut';
const github = 'https://github.com/' + repo;
const pin = require('../../distribution/alpha.json');

function surface(release) {
  const { version, releaseTag, commit, modelBytes, artifact, minimumMacOS, captions } = release;
  const file = formatPublicArtifactFilename(releaseTag, version, 'arm64');
  assert.equal(file, artifact.filename);
  assert.match(commit, /^[a-f0-9]{40}$/);
  assert.match(artifact.sha256, /^[a-f0-9]{64}$/);
  assert.ok(Number.isSafeInteger(artifact.bytes) && artifact.bytes > 0);
  assert.ok(Number.isSafeInteger(modelBytes) && modelBytes > 0);
  assert.match(minimumMacOS, /^\d+\.\d+(\.\d+)?$/);
  assert.equal(captions, 'sidecar-srt', 'Review caption copy before changing the distribution channel');
  const download = github + '/releases/download/' + releaseTag + '/';
  return {
    ...release, github,
    release: github + '/releases/tag/' + releaseTag,
    dmg: download + file,
    sums: download + 'SHA256SUMS.txt',
    source: github + '/tree/' + commit,
    sizeMB: Math.round(artifact.bytes / 1e6),
    modelMB: Math.round(modelBytes / 1e6),
    os: minimumMacOS.replace(/^(\d+)\.0$/, '$1'),
  };
}

function compareManifest(release, manifest) {
  for (const key of ['releaseTag', 'version', 'commit', 'artifact']) assert.deepEqual(manifest[key], release[key], key);
  assert.equal(manifest.channel, 'ad-hoc-public-alpha');
  assert.equal(manifest.platform, 'darwin');
  assert.equal(manifest.architecture, 'arm64');
  assert.equal(manifest.distribution.appleDeveloperIdSigned, false);
  assert.equal(manifest.distribution.appleNotarized, false);
  assert.equal(manifest.model.expectedBytes, release.modelBytes);
  assert.equal(manifest.model.embedded, false);
  assert.equal(manifest.model.id, 'whisper-base');
  assert.equal(manifest.runtime.mode, 'packaged-bundled');
}

async function verify(dir, app) {
  if (!dir || !app) throw new Error('Provide the six-file release folder and the app from its mounted DMG');
  const release = surface(pin);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
  compareManifest(release, manifest);
  await verifyPublishedRelease({ repo, tag: release.releaseTag, commit: release.commit, dir });
  execFileSync('/usr/bin/codesign', ['--verify', '--strict', '--deep', app]);
  const native = inspect(app);
  assert.equal(native.version, release.version);
  assert.equal(native.minimum, release.minimumMacOS);
  const resources = path.join(app, 'Contents', 'Resources');
  for (const [file, digest] of [
    ['bin/darwin-arm64/bundle-manifest.json', manifest.ffmpeg.manifestSha256],
    ['manifests/runtime-manifest.json', manifest.runtime.manifestSha256],
    ['manifests/model-manifest.json', manifest.model.manifestSha256],
    ['manifests/core-installed-distributions.txt', manifest.coreInventorySha256],
  ]) {
    const bytes = fs.readFileSync(path.join(resources, file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, file);
    if (file.startsWith('bin/')) assert.equal(JSON.parse(bytes).capabilities.captionFallback, release.captions);
  }
  console.log('Verified public assets, tag, commit, runtime, model and media metadata, signature and deployment target.',
    release.releaseTag, release.minimumMacOS);
}

if (require.main === module) verify(...process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { root, pin, surface, compareManifest };
