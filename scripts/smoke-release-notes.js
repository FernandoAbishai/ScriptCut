#!/usr/bin/env node

const fs = require('fs');
const os = require('os');
const path = require('path');
const { selectReleaseNotes, parseChangelog } = require('./release-notes');
const { preparePublicRelease } = require('./prepare-public-release');

const root = path.join(__dirname, '..');
const productVersion = require('./release-identity').readProductVersion();

function fail(message) {
  throw new Error(`Release notes smoke failed: ${message}`);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function expectFailure(callback, label) {
  try {
    callback();
  } catch (_error) {
    return;
  }
  fail(`${label} was accepted`);
}

async function expectFailureAsync(callback, label) {
  try {
    await callback();
  } catch (_error) {
    return;
  }
  fail(`${label} was accepted`);
}

function writeChangelog(directory, content) {
  const filePath = path.join(directory, 'CHANGELOG.md');
  fs.writeFileSync(filePath, content, 'utf8');
  return filePath;
}

function writeCandidate(directory) {
  const candidateDir = path.join(directory, 'candidate');
  fs.mkdirSync(candidateDir, { recursive: true });
  const content = Buffer.from('release notes fixture dmg\n');
  const filename = `ScriptCut-${productVersion}-arm64.dmg`;
  fs.writeFileSync(path.join(candidateDir, filename), content);
  const crypto = require('crypto');
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');
  fs.writeFileSync(path.join(candidateDir, 'release-manifest.json'), `${JSON.stringify({
    schema: 'scriptcut.release.v1',
    version: productVersion,
    signed: false,
    notarized: false,
    artifact: { filename, bytes: content.length, sha256 },
    runtime: {
      mode: 'packaged-bundled',
      pythonSource: 'bundled',
      target: { platform: 'darwin', arch: 'arm64' },
      schema: 'scriptcut.runtime.v1',
      pythonVersion: '3.11.15',
      pythonBuild: '20260807',
      manifestSha256: '1'.repeat(64),
      dependencyLock: {
        source: 'runtime/core-darwin-arm64-py311.lock.txt',
        sha256: '6'.repeat(64),
        requireHashes: true,
        buildIsolation: false,
      },
    },
    coreInventorySha256: '2'.repeat(64),
    codeSignature: { type: 'ad-hoc', structurallyValid: true, hardenedRuntime: false },
    ffmpeg: { platform: 'darwin', architecture: 'arm64', manifestSha256: '3'.repeat(64) },
    model: { id: 'whisper-base', revision: '4'.repeat(64), expectedBytes: 10, sha256: '4'.repeat(64), manifestSha256: '5'.repeat(64), embedded: false },
  }, null, 2)}\n`, 'utf8');
  return candidateDir;
}

async function main() {
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const sections = parseChangelog(changelog);
  assert(sections.has('Unreleased'), 'repository changelog lacks Unreleased');
  assert(sections.has('v0.1.0-alpha.3'), 'repository changelog lacks alpha.3 history');
  assert(sections.has('v0.1.0-alpha.5'), 'repository changelog lacks alpha.5 release notes');
  const firstTag = 'v' + productVersion + '-alpha.1';
  assert(selectReleaseNotes({ releaseTag: firstTag, publicationNotesRequired: true }).source === firstTag, 'the first alpha needs exact publication notes');
  const repositoryDryRun = selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.5' });
  assert(repositoryDryRun.source === 'v0.1.0-alpha.5', 'repository dry-run did not select exact alpha.5 notes');
  assert(repositoryDryRun.markdown.trim().length > 0, 'repository alpha.5 notes are empty');
  const repositoryPublication = selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.5', publicationNotesRequired: true });
  assert(repositoryPublication.source === 'v0.1.0-alpha.5', 'repository publication did not select exact alpha.5 notes');
  assert(selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.3' }).source === 'v0.1.0-alpha.3', 'exact release section did not win');

  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'scriptcut-release-notes-'));
  try {
    const fixture = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n### Added\n\n- Planned.\n\n## v0.1.0-alpha.4\n\n- Exact.\n');
    assert(selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.4', changelogPath: fixture }).markdown.includes('Exact.'), 'exact fixture section was not selected');
    expectFailure(() => selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.5', publicationNotesRequired: true, changelogPath: fixture }), 'publication missing section');

    const duplicate = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n- One.\n\n## v0.1.0-alpha.4\n\n- First.\n\n## v0.1.0-alpha.4\n\n- Second.\n');
    expectFailure(() => selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.4', changelogPath: duplicate }), 'duplicate release section');
    const malformed = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n- One.\n\n## v0.1.0-alpha.x\n\n- Bad.\n');
    expectFailure(() => selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.4', changelogPath: malformed }), 'malformed release heading');
    const empty = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n- One.\n\n## v0.1.0-alpha.4\n\n');
    expectFailure(() => selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.4', publicationNotesRequired: true, changelogPath: empty }), 'empty exact release section');

    const headingOnlyExact = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n- Planned.\n\n## v0.1.0-alpha.4\n\n### Added\n');
    expectFailure(() => selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.4', publicationNotesRequired: true, changelogPath: headingOnlyExact }), 'heading-only exact publication section');

    const headingOnlyUnreleased = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n### Fixed\n');
    expectFailure(() => selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.5', changelogPath: headingOnlyUnreleased }), 'heading-only Unreleased section');

    const headingAndBullet = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n### Fixed\n\n- A real fix.\n');
    assert(selectReleaseNotes({ releaseTag: 'v0.1.0-alpha.5', changelogPath: headingAndBullet }).markdown.includes('- A real fix.'), 'subsection heading plus bullet was rejected');

    const plannedFixture = writeChangelog(fixtureRoot, '# Changelog\n\n## Unreleased\n\n### Added\n\n- Planned.\n\n');
    const candidateDir = writeCandidate(fixtureRoot);
    const outputDir = path.join(fixtureRoot, 'public');
    const result = await preparePublicRelease({
      tag: `v${productVersion}-alpha.4`,
      existingTags: [`v${productVersion}-alpha.1`, `v${productVersion}-alpha.2`, `v${productVersion}-alpha.3`],
      candidateDir,
      outputDir,
      commit: 'a'.repeat(40),
      changelogPath: plannedFixture,
    });
    const notes = fs.readFileSync(path.join(result.outputDir, 'RELEASE_NOTES.md'), 'utf8');
    const downloadIndex = notes.indexOf('## Download');
    const installIndex = notes.indexOf('## Install');
    const whatsNewIndex = notes.indexOf("## What's new");
    const verifyIndex = notes.indexOf('## Verify download');
    const provenanceIndex = notes.indexOf('## Build provenance');
    const expectedDownloadUrl = `https://github.com/FernandoAbishai/ScriptCut/releases/download/${result.manifest.releaseTag}/${result.manifest.artifact.filename}`;
    assert(notes.startsWith(`# ScriptCut ${result.manifest.releaseTag}\n\n## Download`), 'generated notes do not begin with creator download path');
    assert(downloadIndex >= 0, 'generated notes lack Download section');
    assert(installIndex >= 0, 'generated notes lack Install section');
    assert(whatsNewIndex >= 0, 'generated notes lack What\'s new section');
    assert(verifyIndex >= 0, 'generated notes lack verification section');
    assert(provenanceIndex >= 0, 'generated notes lack provenance section');
    assert(notes.includes(expectedDownloadUrl), 'generated notes lack exact direct DMG URL');
    assert(downloadIndex < installIndex, 'Download must precede Install');
    assert(installIndex < whatsNewIndex, 'Install must precede What\'s new');
    assert(whatsNewIndex < verifyIndex, 'What\'s new must precede verification');
    assert(whatsNewIndex < provenanceIndex, 'What\'s new must precede provenance');
    assert(notes.includes("## What's new"), 'generated notes lack curated section');
    assert(notes.includes('Dry-run / planned release-note content'), 'Unreleased dry-run content is not labeled');
    assert(notes.includes('Planned.'), 'generated notes omit Unreleased content');
    assert(!notes.includes('/releases/latest'), 'generated notes use a moving latest-release URL');
    assert(notes.includes('Privacy & Security → Open Anyway'), 'generated notes omit Open Anyway guidance');
    assert(notes.includes('shasum -a 256 -c SHA256SUMS.txt'), 'generated notes omit checksum verification command');
    assert(notes.includes('gh attestation verify'), 'generated notes omit attestation verification command');
    const exactChangelog = writeChangelog(fixtureRoot, `# Changelog\n\n## Unreleased\n\n- Planned.\n\n## v${productVersion}-alpha.4\n\n- Exact selected.\n`);
    const publicationResult = await preparePublicRelease({
      tag: `v${productVersion}-alpha.4`,
      existingTags: [`v${productVersion}-alpha.1`, `v${productVersion}-alpha.2`, `v${productVersion}-alpha.3`],
      candidateDir,
      outputDir: path.join(fixtureRoot, 'publication-with-exact-notes'),
      commit: 'a'.repeat(40),
      changelogPath: exactChangelog,
      publicationNotesRequired: true,
    });
    const publicationNotes = fs.readFileSync(path.join(publicationResult.outputDir, 'RELEASE_NOTES.md'), 'utf8');
    assert(publicationNotes.includes('Exact selected.'), 'generated publication notes omit the exact CHANGELOG section');
    assert(!publicationNotes.includes('Planned.'), 'generated publication notes used Unreleased despite an exact section');
    await expectFailureAsync(() => preparePublicRelease({
      tag: `v${productVersion}-alpha.5`,
      existingTags: [`v${productVersion}-alpha.1`, `v${productVersion}-alpha.2`, `v${productVersion}-alpha.3`],
      candidateDir,
      outputDir: path.join(fixtureRoot, 'publication'),
      commit: 'a'.repeat(40),
      changelogPath: plannedFixture,
      publicationNotesRequired: true,
    }), 'publication without exact release notes');
  } finally {
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
  }
  console.log('Release changelog parser, selection, dry-run, publication, and generated-note checks passed.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
