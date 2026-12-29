# ScriptCut Release Guide

This guide is for preparing a desktop release from the repository.

The durable gate ownership and lifecycle matrix is documented in
[Release QA](./RELEASE_QA.md).

## Current Release Status

The release system uses an explicit identity contract while preserving the controlled public ad-hoc-signed macOS arm64 distribution path. This guide describes how qualifying public alphas are produced; it does not assert that every historical alpha already has the self-contained runtime. Inspect each release's notes and manifest. The workflow creates no tag or GitHub Release unless explicitly dispatched with publication gates. Apple Developer membership, Developer ID signing, and notarization are optional future enhancements, not prerequisites for the public ad-hoc alpha path. Source development is still supported with:

```bash
npm run setup
npm run doctor
npm run dev
```

That starts the local backend, frontend, and Electron desktop app.

## Current release identity

The current product version is `1.0.0`. The supported public release channel is alpha only. The live current public release is determined by the official GitHub Releases feed and its published release state; this guide intentionally does not hard-code a current public alpha tag.

The installed application and the public release are intentionally separate identities:

- `package.json.version`, Electron `app.getVersion()`, `CFBundleShortVersionString`, and the renderer product version all represent `productVersion` (`1.0.0`).
- The GitHub tag and public DMG filename represent `releaseTag` (`v1.0.0-alpha.<n>` and `ScriptCut-v1.0.0-alpha.<n>-arm64.dmg`).
- `sourceCommit` is the full 40-character Git SHA recorded in release metadata. Artifact identity is the exact filename, byte count, and SHA-256.

The prerelease tag must not be placed in the package version or macOS short version. `CFBundleVersion` remains the exact Electron Builder-emitted value recorded from each native candidate; the current release contract does not add a separate build counter. Beta, RC, and stable validators/publication are not currently supported; their naming can remain future-compatible.

## Release Checklist

Run these checks before creating a release:

```bash
npm run doctor
npm run release:ffmpeg
npm run lint
npm run build:frontend
npm run smoke:backend
python -m compileall -q backend
```

For a fuller desktop gate, run:

```bash
npm run qa:desktop
```

When packaging changes are included, run:

```bash
npm run qa:desktop:package
```

These local and developer commands produce QA builds only. They are not public
release artifacts. The authoritative candidate command is
`npm run release:rc:arm64`; the authoritative public release is the GitHub
Actions **Release unsigned alpha** workflow.

Check ad-hoc candidate readiness:

```bash
npm run release:trust:candidate
```

Credentialed signed-mode checks remain preserved as a future trust path and fail closed when credentials are absent:

```bash
npm run release:trust:signed
```

Then verify the creator workflow manually:

- Open the Electron desktop app with `npm run dev`.
- Open a local video file.
- Transcribe with the selected engine.
- Delete a few words and preview edited playback.
- Export a source-frame MP4.
- Export a vertical shorts MP4 with captions. Confirm the setup check and release manifest agree on whether captions are burned in or delivered as a sidecar `.srt` file.
- Create at least one clip draft and export it.
- Save a `.scriptcut` project and reopen it.

Use the detailed checklist in [Desktop QA](./DESKTOP_QA.md) for release candidates.

## macOS DMG Build

Prepare the self-contained arm64 release candidate:

```bash
npm run release:rc:arm64
```

That command prepares portable Python, the pinned core pack, bundled FFmpeg/FFprobe, the frontend, and the release-configured Electron app. The packaged Python is an execution-only private runtime: build/install tooling such as pip/ensurepip, development headers, venv/IDLE, and Tcl/Tk GUI assets are removed after the core pack has been assembled and verified. It runs the packaged runtime, backend, optional-capability, DMG, signing-readiness, and release-metadata gates, then writes `dist/release-candidate/SHA256SUMS.txt`, `dist/release-candidate/release-manifest.json`, and `dist/release-candidate/RELEASE_NOTES.md`.

Run the extended native model gate explicitly when requested:

```bash
npm run release:rc:arm64 -- --real-model
```

The release-candidate command supports exactly native macOS arm64. It disables certificate auto-discovery and removes signing/notarization credentials from its build environment, so a local Apple Development certificate cannot be selected accidentally. The candidate uses an ad-hoc code signature for package integrity and is not signed with Apple Developer ID or notarized; it is suitable for the controlled public alpha path after all launchability and provenance gates pass.

Build a local macOS DMG:

```bash
npm run dist:mac
```

The generated installer will be written under `dist/`.

Use `npm run dist:dir` when you only need an unpacked app bundle for local QA.

## Public ad-hoc GitHub prerelease

The dedicated `.github/workflows/release-unsigned.yml` workflow is `workflow_dispatch` only. It builds on a native `macos-15` arm64 runner using the existing `npm run release:rc:arm64` candidate machinery, then stages the exact public DMG, public manifest, notes, checksum, and Sigstore attestation bundles. The resulting app uses an ad-hoc code signature for package integrity; the workflow name and input identifiers retain their existing compatibility names.

Required inputs are `release_tag`, `publish`, `real_model`, and `confirmation`. Publication also requires the explicit human `creator_qualification` declaration `NOT_REQUIRED` or `PASSED_PHYSICAL_MAC`; the latter requires a non-empty `qualification_reference`. `NOT_REQUIRED` is valid only when [Release QA](./RELEASE_QA.md) says the physical creator gate is unnecessary. The declaration is not an automated physical test result. The tag must be `v<package.version>-alpha.<positive integer>` and must be greater than every existing alpha iteration for the same product version. `publish=false` is the safe dry-run mode: it may create attestations and a workflow artifact whose name includes `dry-run`, but it cannot create a tag, release, commit, or mutate `main`. Publication additionally requires `publish=true`, `real_model=true`, `confirmation=PUBLISH_UNSIGNED_ALPHA`, the workflow ref to be `main`, and a current `origin/main` equal to the dispatched commit. The publish job has contents write permission only, downloads the already verified artifact, creates a GitHub prerelease with `--prerelease --latest=false`, and runs the reusable `scripts/check-published-release.js` verifier after creation. It never rebuilds during publication.

## Changelog and release lifecycle

`CHANGELOG.md` is the single concise, human-maintained source for meaningful
creator-facing changes. Keep current work under `Unreleased`; do not record
every commit or internal refactor. Before publication, curate the relevant
entries into an exact `## v<package.version>-alpha.<n>` section in a normal
commit or PR. The public `RELEASE_NOTES.md` generator adds that section under
`What's changed` while retaining the authoritative technical sections.

The durable lifecycle is:

```text
Maintain CHANGELOG Unreleased
→ prepare an exact releaseTag section
→ merge to main
→ run the public dry-run
→ complete manual creator qualification when required
→ publish with an explicit qualification declaration
→ verify live GitHub release state
→ retain closure evidence in Actions
```

Dry-runs may render `Unreleased` when an exact release section is not present,
and label that content as planned. Publication refuses to proceed without the
exact release section. The workflow never edits `CHANGELOG.md` or commits back
to `main`.

`release-manifest.json` remains artifact/build provenance. The GitHub tag,
Release, and six public assets remain the published release authority.
`scripts/check-published-release.js` verifies that live state, while
`release-closure.json` records one successful verification and is retained as
workflow evidence only; it is not a public release asset.

After publication and successful live verification, manually update the
release-specific qualification record or issue with the public tag, source
SHA, workflow run, exact artifact digest, and qualification declaration. Close
that record only after the evidence is complete. This is an operator closure
step; the workflow and source smokes do not close issues or create human
qualification evidence.

After live verification, follow [the distribution checklist](./DISTRIBUTION.md) to update the featured download, both READMEs, the Homebrew cask and the project site. A site or documentation update never moves a release tag.

The closure procedure is a `publish=false` dry-run from current `main`. Run it
before any separately authorized public publication; it creates no tag or
GitHub Release.

### Repair a published release classification

If an already-published alpha is accidentally marked as a non-prerelease,
repair only the GitHub Release classification. For `v0.1.0-alpha.5`, capture
the state, apply the one-field edit, and read it back:

```bash
RELEASE_TAG=v0.1.0-alpha.5
gh release view "$RELEASE_TAG" \
  --repo FernandoAbishai/ScriptCut \
  --json tagName,isDraft,isPrerelease,targetCommitish,body,assets
gh release edit "$RELEASE_TAG" \
  --repo FernandoAbishai/ScriptCut \
  --prerelease
gh release view "$RELEASE_TAG" \
  --repo FernandoAbishai/ScriptCut \
  --json tagName,isDraft,isPrerelease,targetCommitish,body,assets
```

Confirm that only `isPrerelease` changed to `true`; `isDraft` remains `false`
and the tag, target commit, release notes, and six assets remain unchanged.
Do not rebuild, replace assets, change the tag, edit the release notes or
target commit, or create a new release. This repair is a separately
authorized maintainer action and is not performed by this PR.

Title:

```text
ScriptCut v1.0.0-alpha.<n>
```

Description:

```text
ScriptCut is an open-source, local-first desktop video editor for creators.

Highlights:
- Edit video by editing transcript text
- Export source, square, and vertical shorts clips
- Burn in creator captions when the bundled FFmpeg supports ASS subtitles; otherwise export a matching `.srt` caption file
- Package clip titles, captions, descriptions, hashtags, and hook frames
- Use optional AI helpers while keeping media local

Install:
1. Download the macOS Apple Silicon (arm64) DMG from the official ScriptCut Releases feed.
2. If macOS blocks the ad-hoc-signed first launch, use System Settings → Privacy & Security → Open Anyway.
3. Open ScriptCut and select a video; the baseline model is app-managed and downloaded on first transcription.

Status:
This is an ad-hoc-signed prerelease alpha that is not signed with Apple Developer ID or notarized. Keep original media and project backups.
```

Attach:

- `dist/public-release/ScriptCut-v<version>-alpha.<n>-arm64.dmg`
- `dist/public-release/SHA256SUMS.txt`
- `dist/public-release/release-manifest.json`
- `dist/public-release/RELEASE_NOTES.md`
- `dist/public-release/ScriptCut-v<version>-alpha.<n>-arm64.dmg.sigstore.json`
- `dist/public-release/release-manifest.sigstore.json`

The public release remains exactly these six assets. Closure evidence is
uploaded to GitHub Actions under a separate evidence artifact with operational
retention; it is not added to the GitHub Release.

Candidate builds also write `bundle-size-report.json` with deterministic
logical-byte attribution. The candidate artifact includes that report. Public
workflow runs retain it in a separate `scriptcut-<releaseTag>-bundle-size-evidence`
Actions artifact; it is not staged under `dist/public-release`, added to the
six public assets, or a publication blocker. See [Bundle-size measurement](./BUNDLE_SIZE.md).

The public release manifest uses schema `scriptcut.release.v2` and records the ad-hoc structural signature, Apple Developer ID, and notarization truth, bundled runtime/core/FFmpeg/model provenance, final DMG SHA-256, release tag, source commit, and the DMG attestation reference. The DMG and manifest are each attested with the official GitHub artifact-attestation action; the workflow artifact bundles are retained for independent verification.

## Signing And Notarization

Candidate mode requires no Apple credentials. It validates explicit Hardened Runtime configuration, minimal entitlements, and native Mach-O inventory without signing or contacting Apple.

Run:

```bash
npm run release:trust:candidate
```

Expected candidate results:

- App icon and package metadata should be `OK`.
- Developer ID and notarization state are reported as safe booleans and are not required.

Signed mode:

```bash
npm run release:trust:signed
npm run release:signed:arm64
```

Signed mode hard-fails without Developer ID and notarization credentials. The credentialed packaging path uses a separate `electron-builder.signed.cjs` configuration with Hardened Runtime, the minimal Electron JIT entitlements, distribution signing, and electron-builder notarization. Electron-builder notarizes and staples `ScriptCut.app`, then places that trusted app inside the DMG; the DMG container itself is integrity-checked with `hdiutil` and is not claimed to carry its own Developer ID signature or notarization ticket. After packaging the command reruns the packaged runtime, identity, FFmpeg, backend, renderer, creator, optional-capability, and transcription gates against the exact signed app, then verifies the app with strict `codesign`, `spctl`, and `xcrun stapler validate`. Add `-- --real-model` to `npm run release:signed:arm64` when the signed artifact also needs the first-download/offline/repair/reacquisition Whisper proof. It prepares an artifact only; it does not create a tag or GitHub Release.

This repository does not contain signing certificates, private keys, Apple credentials, or GitHub secrets. The path can be statically validated without them, but a real signed release is qualified only when the credentialed command completes successfully on macOS arm64.

Supported signing inputs:

- `CSC_LINK` for a certificate file, with `CSC_KEY_PASSWORD` when the file is password-protected.
- `CSC_NAME` when the certificate is already installed in the signing keychain.

Supported notarization inputs:

- `APPLE_API_KEY`, `APPLE_API_KEY_ID`, and `APPLE_API_ISSUER`.
- Or `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID`.
- Or `APPLE_KEYCHAIN_PROFILE`, with optional `APPLE_KEYCHAIN` for a non-default keychain.

## Notes

- Python 3.11 is the recommended runtime for local development.
- The supported arm64 release-candidate path includes its application runtime, core Python pack, and FFmpeg/FFprobe; creators do not install Python, pip, FFmpeg, or a virtual environment for that path.
- Baseline transcription is included and the verified Whisper base model downloads into app-managed storage on first transcription. Once installed, baseline transcription can run without model-network access.
- Optional capabilities may not be included. Do not claim all AI is offline or that all capabilities are bundled.
- The macOS arm64 runtime package inputs are version- and SHA-256-locked. Source-built Whisper uses the pinned portable Python toolchain without isolated build downloads. Generated wheels and the final DMG are still not claimed byte-for-byte reproducible.
- `npm run release:ffmpeg` verifies that FFmpeg/FFprobe execute from the release bundle and packages non-system macOS dylibs. Do not manually copy host FFmpeg executables into a release.
- The bundle manifest records whether the selected FFmpeg supports ASS burn-in captions. Releases without that filter use the tested sidecar `.srt` fallback and must state that in their notes.
- Parakeet TDT v3 requires optional NVIDIA NeMo ASR dependencies.
- Browser mode at `localhost:5173` is for development. The desktop app is the intended user version.
- Public ad-hoc alpha releases are not signed with Apple Developer ID or notarized. Apple trust may be added later without changing the public provenance and verification contract.
