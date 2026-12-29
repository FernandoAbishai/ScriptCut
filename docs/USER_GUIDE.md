# ScriptCut User Guide

This guide covers the ScriptCut desktop workspace in the current source tree. Features in a published build are listed in its release notes.

## What ScriptCut Does

ScriptCut lets you edit spoken video by editing the transcript. Delete words to cut the video, review playback, create social-ready clips, and export files from your own computer.

## Install the App

1. Check your Mac chip and macOS version against [Platform Support](./PLATFORM_SUPPORT.md).
2. [Find the official Apple Silicon DMG and its release notes](https://github.com/FernandoAbishai/ScriptCut/releases).
3. [Verify the download](./VERIFY_RELEASE.md), open the DMG and move ScriptCut to Applications.
4. Launch ScriptCut. If macOS blocks the first launch, use **System Settings → Privacy & Security → Open Anyway** after confirming you downloaded the official file.

The supported self-contained public-alpha path includes the application runtime, Python runtime, core dependencies, FFmpeg, and FFprobe. Check the release notes for the installer’s platform support, signing and runtime details. ScriptCut downloads and verifies the baseline transcription model on first transcription, then can reuse that verified local model.

## First Launch

On Home you can open a new recording, resume an autosave with **Continue editing**, or return to a saved project.

- **Edit a Video** — Edit spoken video by editing the transcript.
- **Create Clips** — Find, review and export social-ready moments.
- **Open Project** reopens an existing ScriptCut project.
- **Try sample project** opens a short practice recording with its transcript already loaded.

ScriptCut checks the packaged baseline readiness before you edit. Open **Setup details** to check readiness. Background removal is optional. An AI provider is not required for core transcript editing or export.

## Try the Sample Project

Choose **Try sample project** on Home. Select **Well,** in the transcript and choose **Cut**. Use **Review cuts** to preview or restore it. Play the edited preview, then choose **Export** to save a video. The sample’s transcript ships with the app, so this walkthrough can run before the first model download.

## Make Your First Edit

1. From Home, click **Edit a Video**.
2. Choose a video or audio file.
3. Wait for transcription to finish.
4. Select words with the mouse, or Tab to **Transcript words**, use the arrow keys to move the selection and hold Shift to extend it.
5. Press Delete to cut selected words from the edit.
6. Press Space to preview playback.
7. Open **Export**. For a video, choose **Video**, check the duration, frame, captions and location, then click **Export Video**. For a sound file, choose **Audio · WAV** and click **Export WAV**.
8. Use **Reveal in Finder** or **Open file** to find the finished file.

Open **Review cuts** to see removed words and their source times. **Preview source** plays just the removed range, and **Restore cut** puts that range back in the edit.

### Edit a voice recording or save a soundtrack

Open **Edit a Video** and choose a WAV, M4A, MP3 or FLAC recording. Select words, listen back and edit the transcript as usual.

- **Audio · WAV** saves the edited audio at 48 kHz, 16-bit PCM. Cuts, mutes and room tone carry over. Use **Export text** separately for subtitles. You can also select this output to take the soundtrack from an edited video.
- **Video** turns the recording into a 16:9, 9:16 or square waveform video. The preview uses an amplitude overview. Export draws each frame from the edited audio, so the bars can look different. Choose captions and optional chapters before rendering.
- **Draft clip** uses the same waveform for audio-only sources. Choose the frame shape and review the beginning and end before exporting.

### Correct the transcript

Press **⌘F** to search. An unaccented search such as “edicion” also finds “edición”. Double-click a word or press Enter with a single word selected. Choose **Apply correction** to change the transcript and captions while keeping the recorded voice and timing. To fix a recurring name, check the exact match count before replacing all. You can search for a corrected phrase such as “Nueva York” even if both words share one timestamp. **⌘Z** undoes the change. **?** opens the shortcuts.

### Mark chapters and deliver text

1. Seek to a word or click the waveform and press **M**. Give the section a short title.
2. Open **Chapters** to jump, rename, play, remove or draft a clip from a section. A chapter runs to the next surviving marker or the end. A cut hides markers inside it until the cut is restored.
3. Use **Export text** above the transcript to copy or save the edited TXT, SRT, WebVTT or chapter list. Times account for cuts. The list groups titles in the same whole second and adds an opening Intro when needed.
4. To make the full video navigable in compatible players, enable **Embed chapters** in the export panel. The video can include an opening Intro ahead of the first marker. Review titles before sharing.

Cut words and words hidden from captions are omitted from the edited text. Muting audio alone leaves the words in the text. Hiding a caption leaves the voice in the recording. When removing sensitive content, review the audio, subtitles, chapter titles, filenames and publishing copy separately. A project file retains the source transcript for editing.

## Create Clips

Create Clips follows **Find → Review → Prepare → Export**. To start from the full-video editor, select transcript words and choose **Draft clip**. ScriptCut opens that draft in **Prepare**.

### Find

1. From Home, click **Create Clips**.
2. Choose a local video file and wait for transcription.
3. In **Find**, pick a 15, 30 or 60 second target and choose **Find clips locally**. ScriptCut uses pauses and sentence boundaries to propose up to five non-overlapping moments. Lengths can vary. Try a shorter target or select words yourself if you get no new results.

Manual drafting and local discovery work without an AI provider. **Find moments with AI** uses the provider you configured. An external provider may receive the relevant transcript or prompt.

### Review

Use **Preview** for each suggested moment. Choose **Approve** for moments worth preparing or **Skip** for moments you do not want. Use **Restore** to reconsider a skipped moment. When the review is complete, choose **Prepare approved clips**.

### Prepare

Pick the draft you want to edit. Enter **In** and **Out** in source seconds, including decimals. Press Enter to commit, or Escape to cancel the typed value. Choose a **Frame** and use **Adjust crop** to position a vertical or square shot. Check **Preview** and the **Captions** settings. **Advanced export settings** includes resolution, format and optional processing.

Under **Clip presets**, save frame shape, captions and style, resolution, file format and audio enhancement on this device. **Copy to other drafts** asks before applying these choices to other unprepared drafts. Each clip keeps its own crop position, range, title and publishing text. Publishing copy is optional.

### Export

Choose **Ready for export** and review the export folder. Export one clip or use **Export all ready clips**. **Stop** finishes the current clip and leaves the rest in the queue. Reopen **Exporting clips…** to follow a batch while working in another panel. A batch manifest records the results, local file paths and publishing information. Review it before sharing.

Use **Reveal in Finder** to locate each finished file. When burn-in is unavailable, the result can include a matching `.srt` sidecar. ScriptCut adds a number when another recording or subtitle already uses that name, even in another format. For example, if `Edition.mp4` exists, the next pair can be `Edition (2).mov` and `Edition (2).srt`. This keeps players from loading the wrong subtitles.

You can cancel during rendering. Once **Finishing export** starts saving the final files, wait for the result and check the path shown. If a shutdown interrupts this step, check the destination for a **ScriptCut Recovery** folder. It can contain the finished media, subtitles or both. Check the files before moving them, and keep the titles together. A new export leaves that folder alone.

## Save Projects

Use **Save Project** or **⌘S** to save a `.scriptcut` file. Keep the source media in place. Projects reference the recording and preserve transcript edits, chapter markers, clip drafts, settings and optional publishing copy. Older projects open without chapters. Keep a copy before editing across versions because an older build may drop new fields when saving.

Use the home icon to return to projects. Removing a recent entry leaves its file on disk. Desktop autosaves can recover interrupted work the next time you open the media. Save a named project for work you want to archive.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| Space | Play / Pause |
| J / K / L | Back 2 seconds / Pause and reset speed / Play faster |
| ← / → | Seek ±5 seconds, or move by word in the transcript |
| Shift + ← / → | Extend a transcript selection |
| Enter | Correct one selected word |
| Ctrl+F / Cmd+F | Search the transcript |
| M | Add a chapter at the playhead |
| [ / ] | Jump to the start / end |
| Delete | Delete selected words |
| Ctrl+Z / Cmd+Z | Undo |
| Ctrl+Shift+Z / Cmd+Shift+Z | Redo |
| Ctrl+S / Cmd+S | Save project |
| Ctrl+E / Cmd+E | Export |
| ? | Shortcut cheatsheet |

## Browser Mode

The browser page at `localhost:5173` is for development and quick testing. Use the desktop app for real editing because it has native file access, export folders, autosave, and Finder reveal actions.

## Common Fixes

If transcription is unavailable, wait for the baseline model preparation to finish and check the first-launch readiness messages. If AI discovery does nothing, check that an AI provider is configured; local Ollama and configured cloud providers are optional helpers, not requirements for manual transcript editing or manual clip drafting.

For more details, see [Troubleshooting](./TROUBLESHOOTING.md).
