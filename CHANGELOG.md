# Changelog

## Unreleased

- Released under the MIT License.
- Tests now run on GitHub Actions for every push and pull request, on Node.js 20 and 22.
- Split `bridge.js` into `src/styles.js`, `src/diff.js`, `src/replies.js` and `src/panel.js`, injected in that order.
- Redesigned the panel as a file folder with numbered steps that show what's done and highlight the next one. It follows the system's light or dark theme.
- The review list now shows a line-by-line diff for each file, with added and removed line counts, instead of the full before and after.
- Added a filter box and All / None buttons for choosing files.
- Status messages are coloured for success, warnings and errors, and the More menu is grouped by task. Several buttons were renamed: Send context → Send files to chat, More → More tools, Exit bridge → Close prompt-fs.
- Added support for ChatGPT, Claude, Gemini, DeepSeek, Microsoft Copilot, Mistral Le Chat, Grok and Perplexity alongside Google AI Studio.
- Applying a reply is refused when your newest message has no AI reply yet, on every supported site.
- Context filling now works with rich chat editors that turn line breaks into paragraphs.
- Renamed the project from Argon Bridge to prompt-fs, including the extension name, panel title, minimised icon label (`pf`), recovery download filenames (`prompt-fs-recovery-*.json`) and excluded backup folder (`.prompt-fs-backups`).

## 1.0.0 — 2026-10-22

Initial Chrome extension package.

- Added a Manifest V3 toolbar action that opens the bridge on Google AI Studio.
- Kept the three-button flow: Link folder, Send context, and Apply latest reply.
- Preserved automatic context filling while keeping existing chat drafts.
- Added latest-model-only code fetching, including AI Studio's plain `FILE:` headers and JSON manifests.
- Kept file previews, conflict checks, multi-batch undo, recovery downloads, and rollback reporting.
- Included a movable panel and a draggable minimised icon.
- Packaged installation instructions and regression tests for repository use.
