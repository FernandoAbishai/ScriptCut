# Install ScriptCut

## Download the Mac app

[Check the Mac requirements and download the featured build](../README.md) or choose another published prerelease in the official [GitHub Releases feed](https://github.com/FernandoAbishai/ScriptCut/releases). Each release lists its DMG, checksum, notes, manifest and attestations. Use the version with the features and system requirements you need.

1. In **Apple menu → About This Mac**, check that **Chip** says Apple M1 or later and check your macOS version against [Platform Support](./PLATFORM_SUPPORT.md). The installer filename ends in `-arm64.dmg`.
2. [Verify the downloaded file](./VERIFY_RELEASE.md). Open the DMG, drag **ScriptCut** to **Applications**, eject the disk image and open the installed app.
3. This alpha uses an ad hoc signature without Apple Developer ID or notarization. If macOS blocks first launch, inspect the download before deciding whether to use **System Settings → Privacy & Security → Open Anyway**. Stop if the checksum differs or the warning reports malware.
4. Choose **Try sample project** for a first edit without a model download. The first transcription of your own file downloads and verifies Whisper Base. An AI provider is not required for local transcription, manual editing, finding clips locally or export.

A qualifying self-contained release includes Python, core dependencies, FFmpeg and FFprobe. Older alpha releases may predate this packaging. See the [first export guide](./FIRST_EXPORT.md) and [external beta walkthrough](./EXTERNAL_BETA.md). Keep the exact release tag when [reporting an issue](https://github.com/FernandoAbishai/ScriptCut/issues/new?template=beta_feedback.yml).

## Homebrew

Use this alternative if you already use Homebrew on Apple Silicon and have not installed the app by hand. The [ScriptCut cask](../Casks/scriptcut.rb) downloads the same official DMG and checks its SHA-256. The macOS first-launch warning still applies.

Homebrew can run code from third-party taps. Review the [cask](../Casks/scriptcut.rb) and [Homebrew’s trust guidance](https://docs.brew.sh/Tap-Trust) first. The explicit URL points Homebrew to this repository. Trust only this cask if you choose to proceed.

```sh
brew tap fernandoabishai/scriptcut https://github.com/FernandoAbishai/ScriptCut.git
brew trust --cask fernandoabishai/scriptcut/scriptcut
brew install --cask fernandoabishai/scriptcut/scriptcut
```

## Updating ScriptCut

Save your work, keep a backup of the `.scriptcut` project and original recordings, and quit ScriptCut. The project refers to the original media. Keep those files in place. Use the same installation method for updates.

- **DMG.** Verify the new download. Replace the app in Applications and eject the image.
- **Homebrew.** Run `brew update`, then `brew upgrade --cask fernandoabishai/scriptcut/scriptcut`. Homebrew follows the version pinned in the cask. It can lag behind a newly posted release.

Open a copy with **Open Project**. Preview a cut, check the chapter list and export a short section before continuing a large job. Keep the previous installer and project backup until satisfied. If you return to an earlier build, reopen the backup. Saving a newer project in an old build can drop chapters and other settings.

To remove a Homebrew installation, quit the app and run `brew uninstall --cask fernandoabishai/scriptcut/scriptcut`. The cask does not remove projects, media, preferences or models. For a manual installation, move only **ScriptCut.app** to the Trash.

## Source Development Requirements

The remaining sections are for contributors running ScriptCut from source; they
are not part of the supported external-beta installation path and do not imply
public Windows, Linux, or Intel Mac distribution.

- Node.js 18 or newer
- Python 3.10, 3.11, or 3.12
- FFmpeg available in `PATH`
- Optional: Ollama for local AI features

Python 3.11 is the recommended development runtime. Python 3.13 is not supported by the current transcription dependency stack.

## Quick Setup

```bash
npm run setup
npm run doctor
npm run dev
```

`npm run setup` installs root and frontend Node dependencies, creates a local Python virtualenv when needed, and installs backend Python dependencies.

`npm run doctor` checks the local environment without changing it.

## Manual Setup

```bash
npm install
npm install --prefix frontend
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
```

Then run:

```bash
npm run dev
```

## Runtime Selection

The backend launcher searches for a compatible Python runtime in local virtualenvs and common Python commands. To force a runtime:

```bash
export SCRIPTCUT_PYTHON_PATH=/absolute/path/to/python
```

## FFmpeg

ScriptCut desktop releases are intended to include FFmpeg so non-technical users can export without installing command-line tools. If you run from source, install FFmpeg or prepare the local bundle before packaging.

macOS:

```bash
brew install ffmpeg
```

Linux:

```bash
sudo apt install ffmpeg
```

Windows users should install FFmpeg and ensure `ffmpeg.exe` is available in `PATH`.

Release maintainers can create and verify a portable FFmpeg/FFprobe bundle in `build/bin/<platform>-<arch>/` with:

```bash
npm run release:ffmpeg
```
