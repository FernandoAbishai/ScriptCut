# Distributing ScriptCut

The [GitHub Releases feed](https://github.com/FernandoAbishai/ScriptCut/releases) is the authority for published downloads. The [English demo](https://blog.triherm.com/ScriptCut/), [Spanish demo](https://blog.triherm.com/ScriptCut/es.html), both READMEs and [Homebrew cask](../Casks/scriptcut.rb) point to a reviewed build. They may lag a new release while verification is in progress.

## Promote a published alpha

1. Complete [publication and live verification](./RELEASE.md). Keep the six downloaded assets together in a clean folder. Use the release-specific source commit, even when the default branch has moved on. [Verify attestations](./VERIFY_RELEASE.md#check-build-provenance) separately.
2. Mount the downloaded DMG read-only. Run `npm run distribution:inspect -- "/Volumes/…/ScriptCut.app"` on an Apple Silicon build Mac with Xcode command-line tools. Check the minimum OS of the complete bundle. Inspect `Contents/Resources/bin/darwin-arm64/bundle-manifest.json` for the actual caption mode.
3. Update [the featured release](../distribution/alpha.json) from the verified public manifest and the inspection. Update the download links, checksums and support notes in both READMEs, the [install guide](./INSTALL.md), [platform matrix](./PLATFORM_SUPPORT.md), [verification guide](./VERIFY_RELEASE.md), [first export](./FIRST_EXPORT.md), [cask](../Casks/scriptcut.rb) and issue form examples. Recheck the sample and screenshots. A change in platform, caption mode or signing requires reviewing the page copy and corresponding tests.
4. Run the following checks from the repository root. The verification command reads GitHub through the authenticated `gh` CLI. Pass the actual folder and mounted app paths. It checks the six assets, tag, release state, file hashes, application integrity and packaged runtime metadata. Use the app on the mounted image to avoid testing a different installation.

```sh
npm run smoke:distribution
npm run distribution:verify -- "$RELEASE_DIR" "$MOUNTED_APP"
npm run distribution:build
brew style Casks/scriptcut.rb
```

5. Test the [Homebrew instructions](./INSTALL.md#homebrew) in an isolated environment. Run `brew audit --cask fernandoabishai/scriptcut/scriptcut` and `brew fetch --cask fernandoabishai/scriptcut/scriptcut`. Compare the downloaded file byte for byte with the verified DMG. Check the OS constraint and install destination. Leave existing installs, tap trust, quarantine and projects intact.
6. Review the changes through the normal PR and CI path. Confirm the live README and cask at the merge commit, update the site and record the site commit independently. Keep the original release tag and assets immutable.

## Download site

The site is static. Node and FFmpeg build `dist/download` from [the templates](../distribution/web), [the sample](../samples/transcript-basics) and actual screenshots. The demo uses the timed CC0 words and voice from the sample project. It cuts the bundled recording in browser memory. The optional DMG check uses the browser's SHA-256 implementation over the selected file. No file upload, analytics script, account, billing or external AI provider is involved. A matching digest checks the file against the site's pin. See [GitHub build verification](./VERIFY_RELEASE.md) for independent evidence.

- Preview with `python3 -m http.server 4100 --bind 127.0.0.1 --directory dist/download`. Check English and Spanish, keyboard focus, cut/restore, seek, the three workspace views and correct and incorrect DMGs. Test the file verifier over HTTPS or localhost.
- GitHub Pages serves the **root of the separate `gh-pages` branch** from this repository. The account domain supplies the prefix `/ScriptCut/`. Use relative asset links. Do not add a CNAME file or make changes to the account's main blog.
- For an authorized update, use a clean checkout of `gh-pages` and copy only the generated `.nojekyll`, HTML, CSS, JavaScript, SVG and screenshots from a fresh build. Inspect the diff. Commit and push only that branch. Exclude apps, DMGs, test output, tester records, customer files, credentials and commercial proposals. Use a normal revert of the site commit for rollback.
- Verify that the active Pages deployment points to that exact commit. Confirm HTTP 200 and compare the public bytes with the generated files for both HTML pages and every asset. Check the release links independently. Keep [Pages usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) in mind. Commercial transactions need another host.

## Mac distribution checks

The public alpha is ad hoc signed. Keep the existing [Developer ID and notarization checks](./RELEASE.md) separate. A preview built on a newer machine may have newer Homebrew deployment targets than the CI-produced release.

- The release hook reads all arm64 Mach-O deployment targets before signing. It raises the staged app's `LSMinimumSystemVersion` to the highest required value and preserves an already higher value. Verify the target on the intended minimum macOS version before making support claims.
- Future packages include Electron and Chromium notices and the frontend dependency licenses under `Contents/Resources/LICENSES/desktop`. Python package notices stay in the embedded runtime. The media preparation step copies the available Homebrew notices and formula records under `Contents/Resources/bin/darwin-arm64/notices`. Review non-Homebrew inputs and missing metadata individually.
- These inventories support a release review. They do not include a complete archive of corresponding source. Before broader distribution, reconcile exact source archives, recipes, patches, redistribution rights and attribution for the versions actually shipped. See [third-party notices](../THIRD_PARTY_NOTICES.md).
- Keep [external beta evidence](./BETA_QUALIFICATION.md) separate from download totals and maintainer tests. A request for a file can also be a CI job or another download by the same person.
