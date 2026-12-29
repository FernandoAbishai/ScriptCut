# Development

## Common Commands

```bash
npm run setup
npm run doctor
npm run dev
npm run lint
npm run smoke:backend
npm run qa:desktop
npm run build
python -m compileall -q backend
```

## App Layout

- `electron/` starts the desktop shell and Python backend.
- `frontend/` contains the React editor UI.
- `backend/` contains FastAPI routes and media/AI services.
- `backend/scripts/smoke_backend.py` contains fast backend smoke checks.

## Local Workflow

1. Run `npm run doctor` before making changes.
2. Keep changes scoped to one feature or fix.
3. Run `npm run qa:desktop` before shipping desktop workflow changes.
4. Update docs when commands, setup, or user-visible behavior changes.

## Backend Notes

The backend is launched from `electron/run-backend.js`, which uses `electron/python-runtime.js` to find Python 3.10-3.12.

Prefer adding fast smoke coverage for backend behavior that can be tested without large media fixtures. Use small mocked route/service tests for export options, job lifecycle, and caption behavior.

## Frontend Notes

The frontend is a Vite React app with Zustand stores. Keep UI behavior close to the existing editor surfaces rather than adding standalone marketing screens inside the product.

## Project structure and local API

```text
scriptcut/
├── electron/   # desktop shell, IPC, and local backend lifecycle
├── frontend/   # React/Vite creator interface; creator features live under src/features/
├── backend/    # FastAPI transcription, AI, caption, audio, and export services
└── shared/     # project schema and shared contracts
```

The main technical pieces are Electron + React, a local FastAPI backend, Parakeet/WhisperX/Whisper transcription, and FFmpeg export. The Create Clips workflow is progressively isolated under `frontend/src/features/clips/` while stores, project schema, and backend authority remain explicit boundaries. The local API includes health, transcription, export, job lifecycle, AI helper, caption, audio, and background-capability endpoints. See the backend routers for the current endpoint contract.

Project files are canonical JSON with `schema: "scriptcut.project.v1"` and `version: 1`. Manual saves and autosaves use the same serializer, with compatibility for legacy `.aive` and `.cutscript` files.

### Local API surface

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| POST | `/transcribe` | Transcribe media |
| POST | `/jobs/transcribe` | Start a transcription job |
| POST | `/export` | Export edited video |
| POST | `/jobs/export` | Start an export job |
| GET | `/jobs/{job_id}` | Read job progress, logs, result, or error |
| POST | `/jobs/{job_id}/cancel` | Request job cancellation |
| POST | `/jobs/{job_id}/retry` | Retry a failed or canceled job |
| POST | `/ai/filler-removal` | Detect filler words |
| POST | `/ai/create-clip` | Suggest clips |
| POST | `/ai/clip-metadata` | Suggest title, hook, caption, and hashtags |
| POST | `/ai/edit-plan` | Create a reviewable AI edit plan |
| GET | `/ai/ollama-models` | List local Ollama models |
| POST | `/ai/9router-models` | List models exposed by 9Router |
| POST | `/captions` | Generate captions |
| POST | `/audio/clean` | Noise reduction |
| GET | `/audio/capabilities` | Audio processing availability |
| GET | `/background/capabilities` | Background removal availability |

Long-running jobs use `queued`, `running`, `canceling`, `succeeded`, `failed`, and `canceled` states. A canceled job is retryable after it reaches final `canceled` state.
