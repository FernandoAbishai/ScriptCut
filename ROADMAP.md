# Roadmap

ScriptCut’s roadmap is organized around outcomes for creators moving from recording to publishing. Existing capabilities are foundations to mature, simplify, and connect; roadmap language does not imply that every item starts from zero.

## 1.0 alpha — Edit once, deliver a full video and clips

The first alpha series established a self-contained Apple Silicon app, a practice project, transcript cuts, cut review, local transcription and export. The 1.0 workspace adds in-place corrections, chapter markers, edited text delivery, on-device clip discovery and reusable clip settings. A 1.0 product version still follows the alpha qualification process.

### What to validate

1. **First export on a physical Mac.** Follow the [beta checklist](docs/BETA_QUALIFICATION.md) with the exact installer under test. Record the build, model download, time to first export and any point where help was needed. Repeat with a warm model cache.
2. **The edit survives a round trip.** Start with a project from the earlier alpha line. Correct a word, add chapters, cut across a marker, undo and reopen. Compare the edited preview, text, chapter times and exported audio.
3. **One recording produces several deliverables.** Compare a manual selection, a chapter draft and an on-device suggestion. Check the crop and captions for each, then verify numbered outputs when repeating an export.
4. **Recovery is understandable.** Check canceled recovery, interrupted exports, a failed item and an individual retry. Keep the original material and previously completed results accessible.

Use the [earlier workspace qualification](docs/CREATOR_WORKSPACE_QUALIFICATION.md) as historical context. Record new installer results separately.

## Next — Repurpose

### Goal

> Turn long-form spoken content into multiple publishable assets with minimal repetitive editing.

Focus areas:

- Improve clip discovery, ranking, review, trimming, and approval. Compare the local timing pass with manual selections and optional provider suggestions.
- Unify vertical framing, reframe controls, captions, hooks, titles, descriptions, hashtags, and publishing metadata into a clearer creator workflow.
- Mature creator presets, batch workflows, and batch export so repeated work is easier to review and recover.
- Make the long-form-to-short-form path feel cohesive from transcript selection through packaged output.

These are improvements and workflow cohesion work around capabilities that already exist in part, not a promise that the ideal workflow is fully automated today.

## Later — Automate

### Goal

> Make repeatable ScriptCut workflows programmable without compromising the creator-first desktop experience.

Later-stage possibilities include:

- CLI and headless operation.
- Batch automation and reusable workflows.
- A documented project format and public/local API.
- Plugin architecture or MCP integration.

This is future scope, not an implementation commitment for the current alpha.

## Future / Not Yet Prioritized

- Windows packaging maturity.
- Linux packaging maturity.
- A plugin ecosystem.
- A broader automation ecosystem.
- Additional advanced workflows that do not clearly reduce the work between recording and publishing.

Do not treat this section as a feature wishlist or as a release schedule.
