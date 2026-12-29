# Verify ScriptCut for Mac

Get the DMG and checksum from the [official GitHub Releases feed](https://github.com/FernandoAbishai/ScriptCut/releases). This guide uses [v1.0.0-alpha.1](https://github.com/FernandoAbishai/ScriptCut/releases/tag/v1.0.0-alpha.1). For another release, use its own files, tag, digest and source commit.

## Check the installer

Open the [local DMG checker](https://blog.triherm.com/ScriptCut/#verify) and select your downloaded file. The browser compares its byte count and SHA-256 with the featured release on your device. The file stays on your computer. This verifies a match with the published digest. Use the separate GitHub attestation check below to verify the build origin.

### Using Terminal

Download [the DMG](https://github.com/FernandoAbishai/ScriptCut/releases/download/v1.0.0-alpha.1/ScriptCut-v1.0.0-alpha.1-arm64.dmg) and [SHA256SUMS.txt](https://github.com/FernandoAbishai/ScriptCut/releases/download/v1.0.0-alpha.1/SHA256SUMS.txt) into the same folder. In Terminal, open that folder and run these commands for v1.0.0-alpha.1.

```sh
shasum -a 256 -c SHA256SUMS.txt
shasum -a 256 ScriptCut-v1.0.0-alpha.1-arm64.dmg
```

The first command should print `ScriptCut-v1.0.0-alpha.1-arm64.dmg: OK`. Compare the second result with the expected SHA-256 below.

**For v1.0.0-alpha.1 only**, the DMG is 277,727,691 bytes and its SHA-256 is `d6043f1e7f515f0dfe2a7aa71b26a0a80af80d6440ac2696f9b7647e35c6aa73`. For another release, use that version’s filename and compare the digest with its entry in that release’s `SHA256SUMS.txt`. If either check fails, stop. Check the filename and the release tag, then download fresh copies from GitHub.

## First launch

This alpha has an ad hoc signature. It has no Apple Developer ID signature or notarization. macOS can block it. Only for the verified official file you trust, use **System Settings → Privacy & Security → Open Anyway** and confirm the prompt. If macOS reports malware or damage, stop and [report the problem](https://github.com/FernandoAbishai/ScriptCut/issues/new?template=beta_feedback.yml). Keep Gatekeeper and quarantine protections enabled. [Apple’s guidance on opening Mac apps](https://support.apple.com/en-us/102445).

## Check build provenance

Save the [release manifest](https://github.com/FernandoAbishai/ScriptCut/releases/download/v1.0.0-alpha.1/release-manifest.json) as `release-manifest.json` in the same folder as the DMG and checksum file. From that folder, use GitHub CLI to verify both the DMG and manifest against the expected workflow and [source commit](https://github.com/FernandoAbishai/ScriptCut/tree/5efe1dcc992dcc30c12f3e3c55ad6209cddcf8b6) for v1.0.0-alpha.1.

```sh
for file in ScriptCut-v1.0.0-alpha.1-arm64.dmg release-manifest.json
do
  gh attestation verify "$file" \
    -R FernandoAbishai/ScriptCut \
    --signer-workflow FernandoAbishai/ScriptCut/.github/workflows/release-unsigned.yml \
    --source-digest 5efe1dcc992dcc30c12f3e3c55ad6209cddcf8b6 || break
done
```

Check for a successful verification of **both** files. An attestation verifies the build origin and does not prove that the software is free of vulnerabilities. See [distribution checks](./DISTRIBUTION.md) for maintainer verification of all six assets.
