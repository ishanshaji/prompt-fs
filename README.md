# prompt-fs

[![Tests](https://github.com/ishanshaji/prompt-fs/actions/workflows/test.yml/badge.svg)](https://github.com/ishanshaji/prompt-fs/actions/workflows/test.yml)

A Chrome extension that connects AI chat sites to a local project folder.

Open the bridge from Chrome's toolbar on a supported chat, put selected project files into your chat draft, and save complete files from the latest model reply after reviewing the changes. No console pasting, API key, or local server is needed.

![prompt-fs reviewing changes from an AI reply](docs/preview.png)

## Install locally

1. Download and extract the ZIP, or download this repository.
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Open Chrome's extensions menu and pin **prompt-fs**.
6. Open a [supported AI chat](#supported-ai-chats) and click the prompt-fs toolbar icon, or press **Alt+Shift+P**. You can change the shortcut at `chrome://extensions/shortcuts`.

The extension is installed locally through Developer mode. This package is not a Chrome Web Store listing. Keep the extracted folder in place while the extension is installed.

If you used an older console-script version, export any backups and use **Exit bridge** (now **Close prompt-fs**) in that version before opening the extension.

## Supported AI chats

| Site | Address | Reading replies |
| --- | --- | --- |
| Google AI Studio | `aistudio.google.com` | Tuned and checked on the live site |
| ChatGPT | `chatgpt.com`, `chat.openai.com` | Tuned |
| Claude | `claude.ai` | Tuned |
| Gemini | `gemini.google.com` | Tuned |
| DeepSeek | `chat.deepseek.com` | Tuned |
| Microsoft Copilot | `copilot.microsoft.com` | Tuned |
| Mistral Le Chat | `chat.mistral.ai` | Best effort |
| Grok | `grok.com` | Best effort |
| Perplexity | `www.perplexity.ai` | Best effort |

**Send files to chat** works on all of them: it finds the chat's message box, or you pick it with **More tools → Choose chat box**.

**Apply latest reply** looks for each site's AI-reply markers. "Tuned" sites have their markers built in; apart from AI Studio, these were checked against simulated pages, not the live sites, which need a login. On "best effort" sites, or if a site changes its layout, select the reply on the page and use **More tools → Read selection**, or paste it into the manual response box.

Code that a site shows outside the reply itself, such as Claude artifacts or ChatGPT canvas, is not read automatically. Ask for the files as code blocks in the reply instead.

To add another site, add its address to `SUPPORTED_HOSTS` in `service-worker.js` and, if needed, its reply markers in `src/replies.js` and message-box markers (`PROMPT_BOXES`) in `src/panel.js`.

## Use the three steps

The panel looks like a file folder: the yellow tab shows the linked folder and is the handle for dragging the panel. Below it are three numbered steps. The next step to take is highlighted in dark, and finished steps get a green tick.

### 1. Link folder

Choose your project in the browser's folder picker. Files listed in your `.gitignore` files (root and nested, including `!` exceptions) are skipped; untick **Skip .gitignore files** to list them anyway. Open **Files to share** and tick the files you want to include. Type in the filter box to find files, or use **All** and **None**. Files start unticked, files that look like they hold a key or password are marked **possible secret** and are never ticked by **All**, and your choices are remembered while the panel stays open. **Rescan** reads the folder again. Each file shows an estimated token count, and step 2 shows the total for what you've ticked. After you've sent files once, **Changed** ticks only the files you've edited since, so a follow-up message stays small.

Your ticked files and options are remembered for each folder name, so linking the same project again later restores them. Only file paths are stored, never contents.

### 2. Send files to chat

Rereads the ticked files and adds them to your existing chat draft, along with the reply-format instructions and, if **Send folder tree** is ticked, a tree of every listed file so the AI knows the project's layout. Type your request and send the message yourself; the extension never sends it for you.

The panel then shrinks to a small yellow **pf** folder. Click it to bring the panel back. Both the panel and the folder icon can be dragged around the page.

### 3. Apply latest reply

Wait for the AI to finish, then click **Apply latest reply**. The panel reads code from the newest AI reply automatically; you do not need to copy, select, or paste it.

Each file in the reply is listed as **new file**, **modified**, **unchanged** or **edited since sharing**, with a count of added and removed lines. Click a file to see its changes, with removed lines in red and added lines in green. Untick anything you don't want, then click **Save N files**. Files you edited after sharing them are blocked; **Discard** drops the whole reply.

**More tools** holds undo and backup downloads, chat box choice and clipboard copy, the fallback for replies that aren't detected, and **Close prompt-fs**.

## How the model should return files

**Send files to chat** adds instructions that ask the AI for one of three formats, one code block per file. You don't need to explain them yourself.

**Complete file** (new files, small files, rewrites):

```javascript
FILE: src/main.js
console.log('Hello from prompt-fs');
```

**Edit blocks** (small changes to large files, so the AI doesn't have to repeat the whole file):

```text
FILE: src/main.js
<<<<<<< SEARCH
console.log('Hello from prompt-fs');
=======
console.log('Hello again');
>>>>>>> REPLACE
```

Each `SEARCH` must match the current file in exactly one place; differences in trailing spaces are tolerated and Windows line endings are kept. A block can hold several edits, applied in order. If an edit doesn't match, that file is marked **edit failed** and can't be saved, while the rest of the reply still can.

**Delete a file**:

```text
DELETE: src/old.js
```

Deletions appear in the review list in red and can be undone like any other change.

`FILE:` headers can also be written as comments, such as `// FILE: src/main.js`, `# FILE: script.py` or `<!-- FILE: index.html -->`, and paths may contain spaces and hyphens. A JSON manifest is also accepted:

```json
{
  "version": 1,
  "files": [
    { "path": "src/main.js", "content": "console.log('Hello from prompt-fs');\n" },
    { "path": "src/old.js", "delete": true }
  ]
}
```

If one code block has no filename, the bridge can infer its destination only when there is one compatible project file. Ambiguous destinations are refused.

## Undo and recovery

- Original contents are retained before a write begins.
- **Undo last batch** checks for newer edits before restoring files.
- Each batch stays tied to its original folder, including after switching projects.
- Failed writes attempt rollback. If recovery is incomplete, the bridge reports the affected files and retains the original snapshots.
- **Download backups** exports the recovery history as JSON. Verify that the download saved successfully.

Folder access, previews and recovery history live in the page session; only ticked paths and options are remembered. **Export backups before refreshing, navigating away, closing the tab, reloading the extension, or exiting the bridge.** These actions reset the in-memory session.

Writes are sequential rather than one atomic filesystem transaction. Browser folder APIs cannot lock files against an external editor changing them between a check and a write. Use version control for projects you care about.

## Permissions and privacy

| Permission | Purpose |
| --- | --- |
| `activeTab` | Access the current tab after you click the toolbar icon. |
| `scripting` | Run the bundled bridge on a supported AI chat page. |
| `clipboardWrite` | Provide the optional **Copy files to clipboard** fallback. |
| `storage` | Remember ticked file paths and options per folder. File contents are never stored. |

The extension does not automatically run on every website, and it makes no direct network requests. It has no backend, analytics, or API-key requirement. Local file access is granted separately through the browser's folder picker.

Selected code is inserted into the chat's editor. The chat site may save drafts, and sending the message sends that content to the company running that chat (Google, OpenAI, Anthropic and so on). Check your selections before adding context. Common sensitive filenames are excluded and possible secrets are flagged, but detection is a heuristic, not a guarantee. `.gitignore` support covers the common pattern forms but is not a full git implementation; check the list before sending.

Recovery downloads can contain private source code. Keep those files out of public repositories.

## Compatibility and limits

- Intended for the supported AI chats in desktop Chrome. A Chromium browser must support the File System Access API; Firefox and Safari are not supported by this package.
- Chat sites change their page structure. If automatic fetching stops working, use the fallback under **More tools** and report the page behavior.
- Context filling supports textareas and compatible rich text editors. Use **More tools → Choose chat box** if several editors are found, or **Copy files to clipboard** if the site rejects generated input.
- Only UTF-8 text files are supported. Binary content is refused.
- Up to 200 KB per file, 2 MB per response/context, and 100 file updates per batch.
- Scanning stops at 10,000 entries or 20 directory levels.
- Recovery history retains up to 20 batches or 20 MB of original/proposed contents. At the limit, export backups and start a new session.
- No background auto-save or automatic execution of generated code is provided. Files are only deleted when a reply asks for it and you save that change.

## Development

The extension uses plain JavaScript and Manifest V3. No build step is required.

```text
manifest.json       Extension configuration and permissions
service-worker.js   Supported sites, toolbar action and script injection
src/styles.js       Panel styles, light and dark themes
src/diff.js         Line diff for reviewing changes
src/replies.js      Finding the latest AI reply and the files in it
src/edits.js        SEARCH/REPLACE edit blocks and DELETE headers
src/context.js      .gitignore rules, folder tree, token estimates, shared instructions
src/panel.js        Floating panel, folder access, saving, undo and backups
icons/              Extension icons
tests/              Regression checks using simulated files
.github/workflows/  Runs the tests on every push and pull request
```

Run the packaged tests with Node.js and npm:

```sh
npm test
```

Node.js 20 or newer is needed only for development tests; installation and normal use need no Node.js or package installation. The included tests run 26 bridge regression checks and six extension-package checks against simulated APIs and files.

The unpacked extension was also loaded into a separate Chromium-based browser profile and exercised through its real toolbar action. That check verified the isolated folder-picker API, context filling, latest-reply import, simulated file writes, undo and toolbar restore. Native folder-picker dialogs and real project writes still need a manual trial in your Chrome installation.

After editing extension files, click **Reload** on `chrome://extensions`, then refresh the chat tab and reopen the bridge. Export session backups before doing this.

When reporting a bug, include the browser version, the button used, and the bridge's status message. Use a small example that does not contain private code or credentials.

## Project notes

prompt-fs began as a browser-console bridge prototype and was refactored into this extension with explicit file review, conflict checks, recovery history, and a compact interface.

Released under the [MIT License](LICENSE).
