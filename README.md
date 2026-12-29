<p align="center">
  <img src="frontend/public/brand/scriptcut-wordmark.svg" width="280" alt="ScriptCut" />
</p>

<h1 align="center">Edit video by editing the transcript</h1>

<p align="center">
  Cut a sentence from a recording, turn a chapter into a short clip, or save the finished audio.<br />
  ScriptCut runs on your Mac. The open-source editor is free to use without an account.
</p>

<p align="center">
  <strong><a href="https://github.com/FernandoAbishai/ScriptCut/releases/download/v1.0.0-alpha.1/ScriptCut-v1.0.0-alpha.1-arm64.dmg">Download ScriptCut for Mac ↓</a></strong>
  &nbsp; · &nbsp; <a href="https://blog.triherm.com/ScriptCut/">Try a cut in your browser</a>
  &nbsp; · &nbsp; <a href="README.es.md">Español</a>
  &nbsp; · &nbsp; <a href="docs/FIRST_EXPORT.md">First export</a>
  &nbsp; · &nbsp; <a href="docs/INSTALL.md#homebrew">Homebrew</a>
</p>

<p align="center">
  Apple Silicon · macOS 15+ · <a href="https://github.com/FernandoAbishai/ScriptCut/releases/tag/v1.0.0-alpha.1">v1.0.0-alpha.1</a> · 278 MB<br />
  Ad hoc signature, no Apple notarization. <a href="https://blog.triherm.com/ScriptCut/#verify">Check the DMG locally</a> before launching.
</p>

![ScriptCut on Mac with “Well,” cut from the recording, the next sentence selected and three chapter markers on the waveform](docs/assets/scriptcut-1-transcript.png)

## Make a cut with the sample

1. [Verify the DMG](docs/VERIFY_RELEASE.md), open it and drag **ScriptCut** to **Applications**. If macOS blocks the app, use **System Settings → Privacy & Security → Open Anyway** only for the verified official copy you trust.
2. Choose **Try sample project**. Select **Well,** and press <kbd>Delete</kbd>. Press <kbd>Space</kbd> to hear the cut. Use **Review cuts** to bring the word back.
3. Select **Keep the moment that tells the story.** Choose **Draft clip** to preview a shorter version, or **Export → Export Video** to save the full edit.

The [sample](samples/transcript-basics) works offline. The first transcription of your own recording downloads and verifies Whisper Base (about 145 MB). Later sessions can use that model offline. An AI provider is not required for editing, local clip suggestions or export.

## What you can make

| Start with | In ScriptCut | Take away |
| --- | --- | --- |
| An interview or tutorial | Double-click a word to correct it. Press <kbd>M</kbd> to mark a chapter. | A full video with chapter times adjusted to your cuts. |
| A long recording | **Create Clips → Find clips locally** suggests 15, 30 or 60 second edits based on pauses and sentences. Review the crop and save a preset. | A batch of vertical, square or original-frame clips. |
| A voice recording | Edit a WAV, M4A, MP3 or FLAC by selecting words. | A 48 kHz WAV or a video with an animated waveform. |
| A finished edit | Choose **Export text**. | TXT, SRT, WebVTT or a chapter list. This DMG delivers video captions as a separate SRT file. |

<details>
<summary>See the clip and export workspaces</summary>

![Preparing a clip from a chapter, with its timing, crop and caption options](docs/assets/scriptcut-1-clips.png)

![Exporting the edited video with chapter markers and separate subtitles](docs/assets/scriptcut-1-workspace.png)

</details>

[User guide](docs/USER_GUIDE.md) · [Keyboard shortcuts](docs/USER_GUIDE.md#keyboard-shortcuts) · [What changed](CHANGELOG.md) · [Troubleshooting](docs/TROUBLESHOOTING.md)

## Privacy, updates and support

- **Local editing.** The media, transcript edits and exports stay on your Mac in the core workflow. Optional AI actions can use Ollama or send the requested transcript or prompt context to a configured external provider.
- **Updating.** Save your project and back up the `.scriptcut` file and original media. Quit ScriptCut and [replace the app](docs/INSTALL.md#updating-scriptcut). Older builds can drop chapters on save. Use the same update method you used to install.
- **Compatibility.** The linked release is explicitly identified as self-contained. Python and FFmpeg are included. Older alpha releases may predate this packaging. Check the official [GitHub Releases feed](https://github.com/FernandoAbishai/ScriptCut/releases) and [platform support](docs/PLATFORM_SUPPORT.md) for other builds.
- **Feedback.** [Report a problem](https://github.com/FernandoAbishai/ScriptCut/issues/new?template=beta_feedback.yml) with your release tag, Mac chip and macOS version. Keep private recordings, transcripts and keys out of public issues. [External beta walkthrough](docs/EXTERNAL_BETA.md).

## Contributor quick start

Use Node.js 24, Python 3.11 and FFmpeg for source development. See [setup](docs/INSTALL.md#source-development-requirements) for environment options and [development](docs/DEVELOPMENT.md) for the repository layout and local API.

```sh
npm run setup
npm run doctor
npm run dev
```

[Contribute](CONTRIBUTING.md) · [Creator tests](docs/DESKTOP_QA.md) · [Distribution](docs/DISTRIBUTION.md) · [Releases](docs/RELEASE.md) · [Security](SECURITY.md)

## License and credits

ScriptCut is open source under [AGPL-3.0-or-later](LICENSE). It began as a continuation of [DataAnts-AI/CutScript](https://github.com/DataAnts-AI/CutScript). Derived portions retain the [upstream MIT notice](LICENSES/CutScript-MIT.txt).

[Third-party notices](THIRD_PARTY_NOTICES.md) · [Acknowledgements](ACKNOWLEDGEMENTS.md) · [Trademarks](TRADEMARKS.md) · [Alternative licensing](COMMERCIAL-LICENSING.md)
