'use strict';
// Panel styles. The panel is styled as a file folder: a manila tab carries the
// name and drag handle, the body below holds the three steps. It follows the
// system light or dark theme.
globalThis.promptFs = globalThis.promptFs || {};
globalThis.promptFs.css = `
:host { all: initial; position: fixed; inset: 20px 20px auto auto; z-index: 2147483647;
  --bg: #f6f7f9; --raised: #ffffff; --ink: #161a22; --muted: #5b6270; --line: #dde0e6;
  --tab: #f0c54a; --tab-ink: #2a2105; --tab-edge: #d9ab2a;
  --ok: #1d7f53; --ok-bg: #e5f4ec; --bad: #b83232; --bad-bg: #fbe9e9; --warn-bg: #fdf3d7;
  --add: #e3f4e9; --add-ink: #155c3a; --del: #fbe7e7; --del-ink: #8c2424; --focus: #2d5be3;
  --shadow: 0 1px 2px rgba(16,20,30,.08), 0 12px 32px rgba(16,20,30,.16);
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
  --mono: ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace;
  color: var(--ink); font: 13px/1.45 var(--sans); }
@media (prefers-color-scheme: dark) { :host {
  --bg: #1b1e25; --raised: #23272f; --ink: #eceef2; --muted: #a0a7b4; --line: #343944;
  --tab: #e9bd43; --tab-ink: #231b03; --tab-edge: #b98f1c;
  --ok: #5fd09a; --ok-bg: #173327; --bad: #ff8a8a; --bad-bg: #3a1c1f; --warn-bg: #3a3119;
  --add: #16301f; --add-ink: #8fe0b0; --del: #3a1b1d; --del-ink: #ffaaa8; --focus: #8aa8ff;
  --shadow: 0 1px 2px rgba(0,0,0,.4), 0 14px 36px rgba(0,0,0,.5); } }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
section { width: min(360px, calc(100vw - 24px)); display: flex; flex-direction: column; max-height: calc(100dvh - 40px);
  filter: drop-shadow(0 10px 24px rgba(16,20,30,.18)); }
#drag { display: flex; align-items: center; gap: 8px; align-self: flex-start; max-width: 100%;
  padding: 7px 8px 6px 12px; background: var(--tab); color: var(--tab-ink); border: 1px solid var(--tab-edge); border-bottom: 0;
  border-radius: 9px 9px 0 0; cursor: grab; touch-action: none; user-select: none; }
#drag:active { cursor: grabbing; }
h1 { margin: 0; font: 700 14px/1 var(--mono); letter-spacing: -.01em; pointer-events: none; white-space: nowrap; }
#folder-name { font: 12px/1 var(--mono); opacity: .8; pointer-events: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#minimise { margin-left: 6px; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: transparent;
  color: var(--tab-ink); font: 600 16px/1 var(--sans); }
#minimise:hover { background: rgba(0,0,0,.1); }
.body { background: var(--bg); border: 1px solid var(--line); border-top: 3px solid var(--tab); border-radius: 0 12px 12px 12px;
  padding: 12px; overflow: auto; overscroll-behavior: contain; }
button { font: 500 13px/1.2 var(--sans); color: var(--ink); background: var(--raised); border: 1px solid var(--line);
  border-radius: 8px; padding: 8px 11px; cursor: pointer; }
button:hover { border-color: var(--muted); }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible, input:focus-visible, textarea:focus-visible, summary:focus-visible, #drag:focus-visible, #launcher:focus-visible {
  outline: 2px solid var(--focus); outline-offset: 2px; }
.primary { background: var(--ink); color: var(--bg); border-color: var(--ink); font-weight: 600; }
.primary:hover { border-color: var(--ink); opacity: .9; }
.steps { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.step { display: grid; grid-template-columns: 22px 1fr auto; align-items: center; gap: 10px; width: 100%; min-height: 46px;
  text-align: left; padding: 8px 12px 8px 10px; }
.num { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid currentColor;
  font: 600 11px/1 var(--mono); }
.step .label { font-weight: 600; }
.hint { font: 12px/1.2 var(--mono); color: var(--muted); max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.step.primary .hint { color: inherit; opacity: .75; }
.step.done .num { background: var(--ok); border-color: var(--ok); color: var(--raised); }
.step.done .num::before { content: "\\2713"; font-family: var(--sans); }
.step.done .num span { display: none; }
#status { margin: 10px 0 0; padding: 8px 10px; border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere;
  background: var(--raised); border: 1px solid var(--line); color: var(--muted); }
#status[data-tone="ok"] { background: var(--ok-bg); border-color: transparent; color: var(--ok); }
#status[data-tone="error"] { background: var(--bad-bg); border-color: transparent; color: var(--bad); }
#status[data-tone="warn"] { background: var(--warn-bg); border-color: transparent; color: var(--ink); }
details { margin-top: 10px; }
summary { cursor: pointer; padding: 4px 2px; color: var(--muted); font-weight: 600; border-radius: 4px; }
summary:hover { color: var(--ink); }
#context-files > summary, #advanced > summary { display: flex; justify-content: space-between; gap: 8px; }
#context-files > summary::marker, #advanced > summary::marker { content: ""; }
#context-files > summary::after, #advanced > summary::after { content: "Show"; font-weight: 500; }
#context-files[open] > summary::after, #advanced[open] > summary::after { content: "Hide"; }
.toolbar { display: flex; gap: 6px; margin: 6px 0; }
.toolbar input { flex: 1; min-width: 0; font: 13px var(--sans); color: var(--ink); background: var(--raised);
  border: 1px solid var(--line); border-radius: 8px; padding: 6px 9px; }
.toolbar button, .small { flex: 1; padding: 6px 9px; font-size: 12px; }
#files, #changes { max-height: 240px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--raised); }
#files:empty::before { content: "No files yet. Link a folder to list them."; display: block; padding: 10px; color: var(--muted); }
.row { margin: 0; border-top: 1px solid var(--line); }
.row:first-child { border-top: 0; }
.row > summary { display: flex; align-items: center; gap: 8px; padding: 6px 10px; color: var(--ink); font-weight: 400; border-radius: 0; }
.row > summary::marker { content: ""; }
.row input[type=checkbox] { margin: 0; accent-color: var(--ink); width: 15px; height: 15px; flex: none; }
.path { font: 12px/1.35 var(--mono); overflow-wrap: anywhere; flex: 1; }
.chip { flex: none; font: 600 11px/1 var(--sans); padding: 3px 6px; border-radius: 99px; background: var(--bg); color: var(--muted); border: 1px solid var(--line); }
.chip.new, .chip.modified { background: var(--ok-bg); color: var(--ok); border-color: transparent; }
.chip.conflict, .chip.secret, .chip.failed, .chip.delete { background: var(--bad-bg); color: var(--bad); border-color: transparent; }
.options { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0 2px 6px; color: var(--muted); font-size: 12px; }
.options label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.options input { margin: 0; accent-color: var(--ink); }
.stat { flex: none; font: 11px/1 var(--mono); color: var(--muted); }
pre { margin: 0; padding: 8px 0; max-height: 220px; overflow: auto; background: var(--bg); border-top: 1px solid var(--line);
  font: 11.5px/1.5 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
pre > span { display: block; padding: 0 10px; }
.add { background: var(--add); color: var(--add-ink); }
.del { background: var(--del); color: var(--del-ink); }
.gap { color: var(--muted); font-style: italic; }
.plain { padding: 8px 10px; }
#review-pane { margin-top: 10px; }
#review-pane h2 { margin: 0 0 6px; font-size: 13px; }
.review-actions { display: flex; gap: 6px; margin-top: 8px; }
.review-actions #write { flex: 1; }
#advanced .group { margin: 8px 0 12px; }
#advanced h3 { margin: 0 0 6px; font-size: 12px; color: var(--muted); font-weight: 600; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
#target-state { margin: 6px 0 0; color: var(--muted); font-size: 12px; }
textarea { display: block; width: 100%; height: 96px; margin-bottom: 6px; resize: vertical; padding: 8px 10px; color: var(--ink);
  background: var(--raised); border: 1px solid var(--line); border-radius: 8px; font: 12px/1.45 var(--mono); }
.footer { display: flex; justify-content: space-between; gap: 6px; padding-top: 10px; border-top: 1px solid var(--line); }
#exit { color: var(--bad); }
#launcher { position: relative; width: 52px; height: 40px; margin-top: 8px; padding: 0; border: 1px solid var(--tab-edge);
  border-radius: 3px 9px 9px 9px; background: var(--tab); color: var(--tab-ink); font: 700 14px/1 var(--mono);
  box-shadow: var(--shadow); cursor: grab; touch-action: none; user-select: none; }
#launcher::before { content: ""; position: absolute; left: -1px; top: -8px; width: 22px; height: 8px; background: var(--tab);
  border: 1px solid var(--tab-edge); border-bottom: 0; border-radius: 5px 5px 0 0; }
#launcher:active { cursor: grabbing; }
#target-hint { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); max-width: calc(100vw - 32px);
  padding: 10px 14px; background: var(--ink); color: var(--bg); border-radius: 10px; box-shadow: var(--shadow); font-size: 13px; }
@media (max-width: 500px) { :host { inset: 10px 10px auto auto; } button { min-height: 40px; } }
@media (prefers-reduced-motion: no-preference) { button, summary { transition: background-color .12s, border-color .12s, opacity .12s; } }
`;
