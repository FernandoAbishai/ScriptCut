# Changelog

## Unreleased

## v1.0.0-alpha.1

### Added

- Correct a transcript word in place, or replace every exact match. Captions follow the correction and the recorded audio stays intact.
- Mark chapters with **M**, play a section, turn it into a clip, save a chapter list, or embed chapter markers in the full video. Their times follow your cuts.
- Save or copy the edited transcript, SRT subtitles and WebVTT subtitles directly from the editor.
- Find clip suggestions on this device using pauses and sentence breaks. Choose a target of 15, 30 or 60 seconds without configuring an AI provider.
- Export a dialogue track or edited recording as 48 kHz, 16-bit WAV. Turn an audio recording into a video or clip with an animated waveform.
- Save reusable clip presets and copy settings to other drafts while keeping each crop, title and time range.

### Changed

- Resume the last session from the start screen and switch between projects without relaunching ScriptCut.
- Search with or without accents, including phrases corrected inside a single word. Automatic filenames keep accents and non-Latin letters.
- Subtitles break at sentence endings, speaker changes and pauses.
- Use the fixed selection toolbar to preview, cut or draft a clip.
- Check the edited duration before export. Numbered filenames keep subtitles paired with the right edit, even across video and audio formats.
- The waveform now streams through the local media engine. The editor keeps a compact amplitude overview instead of decoding the whole recording into browser memory.
- Prepare one draft at a time with live framing and an explicit caption fallback when burn-in is unavailable.

### Fixed

- Cutting a filtered speaker selection preserves intervening speech. Undo restores the selected turns together.
- Undo during an autosave keeps the most recent edit on disk. Canceling recovery leaves the existing project alone.
- Overlapping cuts skip as a single range. Clip exports re-encode to preserve boundaries between keyframes.
- MP4 and MOV exports re-encode low-rate voice tracks at 48 kHz for playback in Apple media apps.
- Compatible FFmpeg builds with three filter flags now report burn-in caption support correctly.
- Overlapping voices keep their subtitle timing. Canceling as a finished export is saved keeps the final file path available.
- Studio Sound keeps WebM exports playable with VP9 video and Opus audio.
- Reopen the AI panel to cancel a running task.
- Switch panels during batch export without losing progress. The batch transcript omits cuts and words hidden from captions.

### Before installing

- This is an Apple Silicon Mac prerelease, ad-hoc signed and unnotarized. macOS may require **Open Anyway**.
- The bundled sample opens without a transcription model. The first transcription of your own recording downloads the local model.
- Keep a copy of existing projects before editing them. Earlier versions may drop chapters when saving.

## v0.1.0-alpha.7

### Added

- Try a sample project with an included recording and editable transcript before downloading a transcription model.
- Select transcript words with the arrow keys and Shift. Review cuts by source time, play the removed range, or restore the cut.

### Changed

- A clearer start screen puts editing, clip creation, recent projects, and recovery within reach.
- The editor gives the transcript more room and keeps it usable alongside the preview and clips panel at the minimum desktop window size.
- Draft clip opens the selected moment directly in Prepare so you can adjust the range, framing, and captions.

### Fixed

- Full-video export and preview use the same retained source ranges. Exports with transcript cuts re-encode for accurate cut boundaries.
- The waveform marks cut ranges once, including after reopening a saved project.
- Playback shortcuts respect keyboard activation on focused controls.

### Current alpha notes

- This prerelease is for Apple Silicon Macs. It is ad-hoc signed and unnotarized, so macOS may ask for **Open Anyway** approval.
- Importing your first recording downloads and verifies the local transcription model. The included sample has its transcript ready to edit.

## v0.1.0-alpha.6

### Added

- Release qualification now includes one consolidated golden creator-path gate plus a packaged, provider-independent creator smoke that exercises authenticated clip export and project write/read round-trip through the packaged Electron boundary.
- Packaged creator qualification verifies that the exported clip is non-empty, probeable, fully decodable, and reachable only through the expected capability-scoped local-file transport.

### Changed

- Create Clips presentation, review, draft-domain, prepare/export controls, export-file handling, and review actions are now separated behind focused feature boundaries while preserving the existing Find → Review → Prepare → Export workflow.
- Desktop QA now treats the manual transcript-selection clip path as the required provider-independent qualification path and explicitly covers save, close, relaunch, and project-state restoration.

### Fixed

- Electron renderer and IPC trust now require the exact ScriptCut renderer/main frame instead of accepting arbitrary local `file://` documents.
- Local media reads now use capability-scoped URLs, and the captions API no longer accepts arbitrary output-path authority.
- Project saves and autosaves are serialized and atomically replaced to reduce stale-write races and partial project files.
- Edit-operation IDs remain collision-safe after project reopen, including migration of duplicate legacy IDs.
- Undo history now tracks durable editing state instead of playback/transient state, and resets at media/project boundaries.
- The toolbar Open action no longer allows a React event object to be interpreted as a workflow intent.

### Current alpha notes

- Product version remains `0.1.0`; this release identity is `v0.1.0-alpha.6`.
- The public build remains macOS Apple Silicon (arm64) only, ad-hoc signed, and not notarized; macOS **Open Anyway** approval may be required.
- AI providers remain optional for the manual creator path. Baseline local transcription still downloads and verifies its managed model on first use.

## v0.1.0-alpha.5

### Added

- Create Clips is now a clearer first-class workflow, with full-video editing and clip export easier to distinguish.
- Clip preparation keeps framing and captions close at hand, with resolution, format, audio enhancement, and background-removal controls under Advanced export settings.
- Successful clip exports surface the video output and, when caption burn-in is unavailable, a matching `.srt` sidecar directly.

### Changed

- Transcript-selected clips move directly into Prepare, and newly created manual clips become the active clip immediately.
- Clip queues distinguish Prepare, Exporting, retry/failure, and Exported states; successful exports show a clearer result while batch retry and recovery remain available.
- Publishing copy is clearly optional and does not block clip export.
- Installation and first-export guidance now follows the current alpha4+ desktop workflow.

### Fixed

- Opening new media clears media-specific AI and clip state while preserving reusable provider and preference settings; reopened projects restore relevant Clips context.
- Stale AI and transcription work can no longer attach results or UI state from old media or projects to the current workspace.

### Current alpha notes

- Product version remains `0.1.0`; this release identity is `v0.1.0-alpha.5`.
- The public build remains macOS Apple Silicon (arm64) only, ad-hoc signed, and not notarized; macOS **Open Anyway** approval may be required. There is no Windows/Linux public build or social publishing API.
- Publishing copy remains optional, and caption burn-in may fall back to a real `.srt` sidecar.

## v0.1.0-alpha.4

### Added

- Clip discovery validates, ranks, bounds, and diversifies transcript-grounded suggestions, targeting a small review queue of useful moments.
- Clip review provides bounded preview with recoverable Approve and Skip decisions.
- Crop/framing and caption composition can be previewed before export.

### Changed

- Publishing copy is optional and resilient, so AI copy generation does not block clip export.
- Batch export preserves completed clips and supports recovery and continuation after interruption or failure.

### Fixed

- Diarization compatibility is restored across supported pyannote APIs, with source video audio normalized where required.
- Exported caption timestamps align with the trimmed and concatenated output timeline, with honest sidecar SRT fallback when burn-in is unavailable.
- Release notes, public release identity, post-publication verification, and bundle-size evidence now have canonical validation and attribution.

## v0.1.0-alpha.3

- First qualified self-contained public macOS Apple Silicon alpha with local baseline Whisper transcription, bundled runtime and FFmpeg, and verifiable GitHub release provenance.
