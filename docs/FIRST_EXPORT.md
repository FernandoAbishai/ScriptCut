# Your first export with ScriptCut 1.0

This guide is release-specific by design. It describes the `v1.0.0-alpha.1` desktop workspace. For other builds, check the notes in the [official GitHub Releases feed](https://github.com/FernandoAbishai/ScriptCut/releases).

See the [External Beta contract](./EXTERNAL_BETA.md) and [Beta Qualification record](./BETA_QUALIFICATION.md) for testing and feedback.

## Before you start

Use an Apple Silicon Mac running macOS 15 or later. [Download the v1.0.0-alpha.1 DMG](https://github.com/FernandoAbishai/ScriptCut/releases/download/v1.0.0-alpha.1/ScriptCut-v1.0.0-alpha.1-arm64.dmg). [Verify your download](./VERIFY_RELEASE.md), open the DMG and move ScriptCut to Applications. This alpha uses an ad-hoc signature. It has no Apple Developer ID signature or notarization. If macOS blocks the first launch, use **System Settings → Privacy & Security → Open Anyway** only for the official download you verified.

The supported self-contained app includes Python, core dependencies, FFmpeg and FFprobe. Older alpha releases may predate this packaging. Check their release notes. An AI provider is not required for core editing, local clip discovery or export.

## Edit a Video

1. Choose **Try sample project** for a short recording with its transcript ready. To use your own file, choose **Edit a Video** instead. The first transcription downloads and verifies the local model.
2. Select the first word you want to cut and press Delete. Press Space to listen. **Review cuts** lets you play or restore a removed section.
3. Double-click a word to fix its spelling. Press **M** at a section boundary to name a chapter.
4. Save a project with **⌘S**. Keep the original media alongside your work.
5. Open **Export**, review the edited duration, frame and captions, then choose **Export Video**. Pick a file in the Save dialog if prompted.
6. Choose **Reveal in Finder** and play the result. If the filename was already taken, look for the numbered copy. You can also use **Export text** to save subtitles or a chapter list.

## Save audio

Open **Export → Audio · WAV → Export WAV** to save the edited soundtrack from a video or recording. For voice-only files, this is the default. Choose **Video** for an animated waveform with optional captions.

## Create Clips

1. Open **Create Clips**. Under **Find**, choose the length and click **Find clips locally**. Alternatively, select transcript words and choose **Draft clip** to go directly to **Prepare**.
2. For suggested clips, preview each one. Approve or skip it, then select **Prepare approved clips**.
3. In **Prepare**, check the range, frame, crop and captions. Choose **Preview**, then **Ready for export**. You can save these settings as a preset. Publishing copy is optional.
4. Choose the export folder, then **Export all ready clips**. Open a result in Finder to check the picture, audio and captions.

## Captions

The FFmpeg bundled in this DMG exports a separate `.srt` file when you enable captions. Keep it beside the video and import the subtitle track in your player or publishing tool. The preview can display styled text even when the file has separate captions.

## When Export Is Blocked

1. Read the export preflight or readiness message first. It identifies what needs attention.
2. Adjust the source, clip range, destination, or selected export option it names.
3. Retry the export. If the issue continues, use **Settings → Copy report** to create a redacted support report, then open the [Beta feedback / bug report](https://github.com/FernandoAbishai/ScriptCut/issues/new?template=beta_feedback.yml) form. Do not paste API keys or other secrets.
