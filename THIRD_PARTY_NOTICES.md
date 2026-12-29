# Third-Party Notices

## CutScript / DataAnts-AI

ScriptCut began as a fork and continuation of [DataAnts-AI/CutScript](https://github.com/DataAnts-AI/CutScript).

Portions derived from that project were made available under the MIT License and continue to carry the applicable upstream copyright and license notice. The exact upstream notice is preserved in [LICENSES/CutScript-MIT.txt](LICENSES/CutScript-MIT.txt). The project history and attribution are also documented in [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md).

This notice is factual attribution only. It does not imply that DataAnts-AI endorses ScriptCut or transferred its copyright to ScriptCut.

## Distribution components

- The desktop UI uses [Electron](https://github.com/electron/electron), Chromium and frontend packages pinned in the [frontend lockfile](frontend/package-lock.json). The Python runtime and core dependencies are described by the [runtime inputs](runtime). [Whisper Base](runtime/models/whisper-base.json) is downloaded separately on first transcription.
- The [practice project](samples/transcript-basics) and the download page use a CC0 recording and transcript. See the sample credits for the voice and model sources.
- The macOS package carries FFmpeg, FFprobe and their linked libraries. The media bundle in [v1.0.0-alpha.1](https://github.com/FernandoAbishai/ScriptCut/releases/tag/v1.0.0-alpha.1) reports FFmpeg 9.1 with GPL, version 3, libx264 and libx265 enabled. See [FFmpeg licensing](https://ffmpeg.org/legal.html) and the [media packaging script](scripts/prepare-ffmpeg-bundle.js). The licenses and review of these components remain separate from ScriptCut's own licensing.
- For builds made with the updated [packaging process](docs/DISTRIBUTION.md#mac-distribution-checks), inspect the desktop and media inventories inside the app. Earlier packages can have a different set of notices. The [source tree for the featured app](https://github.com/FernandoAbishai/ScriptCut/tree/5efe1dcc992dcc30c12f3e3c55ad6209cddcf8b6) identifies ScriptCut's code separately from third-party sources.
