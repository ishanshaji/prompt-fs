// The floating panel: folder access, file selection, chat filling, review,
// saving, undo and backups. Loaded after styles.js, diff.js and replies.js.
(() => {
  'use strict';
  const existing = document.getElementById('prompt-fs');
  if (existing) {
    const launcher = existing.shadowRoot?.getElementById('launcher');
    if (launcher && !launcher.hidden) launcher.click();
    else existing.shadowRoot?.getElementById('drag')?.focus();
    if (existing.getAttribute('data-prompt-fs-version') !== 'simple-1') {
      const oldRoot = existing.shadowRoot;
      const status = oldRoot?.getElementById('status');
      if (status) status.textContent = 'An older version of this panel is open. Download any backups, click Close prompt-fs, then click the toolbar icon again.';
      const more = oldRoot?.getElementById('advanced'); if (more) more.open = true;
      console.info('To open the new version: download backups, click Close prompt-fs, then click the toolbar icon again.');
    }
    console.info('prompt-fs is already open. Its folder and recovery data have been kept.');
    return;
  }
  const LIMIT = 2_000_000, FILE_LIMIT = 200_000, BACKUP_LIMIT = 20_000_000;
  const excluded = /^(node_modules|\.git|dist|build|\.next|\.vscode|coverage|vendor|\.prompt-fs-backups)$/i;
  const sensitive = /(^|\/)(\.env(?:\..*)?|.*\.(pem|key|p12|pfx)|credentials(?:\..*)?|secrets?(?:\..*)?|id_(?:rsa|ed25519)|package-lock\.json|yarn\.lock)$/i;
  const secret = /-----BEGIN .*PRIVATE KEY-----|(?:api[_-]?key|secret|password|access[_-]?token)["']?\s*[=:]\s*["']?[^\s"']{12,}|\b(?:ghp_|sk_live_|sk-|AKIA)[A-Za-z0-9_-]{12,}/i;
  const extension = /\.(html|css|scss|js|mjs|cjs|jsx|ts|tsx|json|py|md|txt|yaml|yml|toml|rs|go|java|vue|svelte|sql)$/i;
  const bytes = text => new TextEncoder().encode(text).length;
  const pathKey = path => path.normalize('NFC').toLowerCase();
  let dir = null, busy = false, review = [], inventory = [], baseline = new Map(), history = [];
  let chatTarget = null, choosingChat = false, stagedReply = null;
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'className') e.className = v;
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v);
    }
    for (const child of kids) if (child != null) e.append(typeof child === 'string' ? document.createTextNode(child) : child);
    return e;
  };
  const host = h('div', { id: 'prompt-fs', 'data-prompt-fs-version': 'simple-1' });
  const root = host.attachShadow({ mode: 'open' });
  const { css, lineDiff, renderDiff, detectLatestReply, filesFromReply, deletePath, isEditScript, applyEdits,
    compileIgnore, isIgnored, folderTree, estimateTokens, formatTokens, buildContext } = globalThis.promptFs;
  // Remembered per folder name in the extension's own storage: ticked paths and options, never file contents.
  const store = globalThis.chrome?.storage?.local;
  const loadPrefs = async folder => { try { const key = 'folder:' + folder; return (await store?.get(key))?.[key] || {}; } catch { return {}; } };
  const savePrefs = folder => { if (!store || !folder) return; const selected = inventory.filter(f => f.check?.checked).map(f => f.path);
    store.set({ ['folder:' + folder]: { selected, gitignore: $('opt-gitignore').checked, tree: $('opt-tree').checked } }).catch(() => {}); };
  let restoreSelection = null;
  const step = (id, n, label, hint) => h('button', { id, className: 'step' },
    h('span', { className: 'num', 'aria-hidden': 'true' }, h('span', { text: String(n) })),
    h('span', { className: 'label', text: label }), h('span', { id: id + '-hint', className: 'hint', text: hint }));
  const group = (title, ...kids) => h('div', { className: 'group' }, h('h3', { text: title }), ...kids);
  root.append(h('style', { text: css }),
    h('section', { id: 'panel', 'aria-label': 'prompt-fs project bridge' },
      h('header', { id: 'drag', tabindex: '0', 'aria-label': 'Move panel: drag or use arrow keys' },
        h('h1', { text: 'prompt-fs' }), h('span', { id: 'folder-name' }),
        h('button', { id: 'minimise', text: '–', title: 'Minimise', 'aria-label': 'Minimise panel' })),
      h('div', { className: 'body' },
        h('p', { id: 'folder', hidden: '', text: 'No folder linked' }),
        h('div', { className: 'steps' },
          step('link', 1, 'Link folder', 'Choose…'),
          step('send', 2, 'Send files to chat', 'none selected'),
          step('latest', 3, 'Apply latest reply', '')),
        h('div', { id: 'review-pane', hidden: '' }, h('h2', { text: 'Changes in the latest reply' }), h('div', { id: 'changes' }),
          h('div', { className: 'review-actions' },
            h('button', { id: 'write', className: 'primary', text: 'Save files' }), h('button', { id: 'cancel', text: 'Discard' }))),
        h('div', { id: 'status', role: 'status', 'aria-live': 'polite', text: 'Link your project folder to start.' }),
        h('details', { id: 'context-files' }, h('summary', {}, h('span', { id: 'context-summary', text: 'Files to share' })),
          h('div', { className: 'toolbar' },
            h('input', { id: 'filter', type: 'search', placeholder: 'Filter files', 'aria-label': 'Filter files' })),
          h('div', { className: 'toolbar' },
            h('button', { id: 'select-all', text: 'All', title: 'Tick every listed file except possible secrets' }),
            h('button', { id: 'select-none', text: 'None' }),
            h('button', { id: 'changed', text: 'Changed', title: 'Tick only files edited since your last send' }),
            h('button', { id: 'scan', text: 'Rescan', title: 'Read the folder again' })),
          h('div', { className: 'options' },
            h('label', {}, h('input', { id: 'opt-gitignore', type: 'checkbox' }), 'Skip .gitignore files'),
            h('label', {}, h('input', { id: 'opt-tree', type: 'checkbox' }), 'Send folder tree')),
          h('div', { id: 'files' })),
        h('details', { id: 'advanced' }, h('summary', {}, h('span', { text: 'More tools' })),
          group('Undo and backups', h('div', { className: 'actions' },
            h('button', { id: 'undo', text: 'Undo last batch' }), h('button', { id: 'export', text: 'Download backups' }))),
          group('Chat box', h('div', { className: 'actions' },
            h('button', { id: 'target', text: 'Choose chat box' }), h('button', { id: 'copy', text: 'Copy files to clipboard' }),
            h('button', { id: 'fill', text: 'Fill without rescanning' })),
            h('p', { id: 'target-state', text: 'Send fills your draft. You send the message yourself.' })),
          group('Reply not detected?',
            h('textarea', { id: 'source', 'aria-label': 'Manual response', placeholder: 'Paste the AI reply here, or select it on the page and click Read selection.' }),
            h('div', { className: 'actions' }, h('button', { id: 'grab', text: 'Read selection' }), h('button', { id: 'selection', text: 'Use selected text' }),
              h('button', { id: 'preview', text: 'Preview pasted reply' }), h('button', { id: 'apply', text: 'Save checked files' }))),
          h('div', { className: 'footer' },
            h('button', { id: 'close', text: 'Minimise' }),
            h('button', { id: 'exit', text: 'Close prompt-fs', title: 'Remove the panel and discard its in-memory state, including undo history' }))))),
    h('button', { id: 'launcher', hidden: '', title: 'Restore prompt-fs (drag to move)', 'aria-label': 'Restore prompt-fs', 'aria-expanded': 'false', 'aria-controls': 'panel' },
      h('span', { text: 'pf', 'aria-hidden': 'true' })),
    h('div', { id: 'target-hint', hidden: '', role: 'status' }, 'Click your chat message box. Press Escape to cancel.'));
  document.body.append(host);
  const $ = id => root.getElementById(id);
  // Status tone: errors come from failed actions; success and warnings are read from the message.
  const say = (text, tone) => {
    tone ??= /^(Applied|Added|Copied|Original file contents restored|Found \d)/.test(text) ? 'ok'
      : /failed|incomplete|blocked|conflict|changed since|refused|exceeds|Cannot|No supported|still generating|newest message is your prompt/i.test(text) ? 'warn' : 'info';
    $('status').textContent = text; $('status').setAttribute('data-tone', tone);
  };
  // The three steps show what is done and highlight the next one to press.
  function refreshSteps() {
    const selected = inventory.filter(f => f.check?.checked).length, sent = baseline.size > 0, reviewing = review.length > 0;
    const next = !dir ? 'link' : reviewing ? null : sent ? 'latest' : 'send';
    const state = { link: !!dir, send: sent, latest: history.some(b => b.state === 'applied') };
    for (const id of ['link', 'send', 'latest']) $(id).className = 'step' + (id === next ? ' primary' : '') + (state[id] && id !== next ? ' done' : '');
    $('link-hint').textContent = dir ? dir.name : 'Choose…';
    const tokens = inventory.reduce((sum, f) => sum + (f.check?.checked ? f.tokens || 0 : 0), 0);
    $('send-hint').textContent = !dir ? '' : selected ? `${selected} file${selected === 1 ? '' : 's'} · ~${formatTokens(tokens)} tok` : 'none selected';
    $('send-hint').title = selected ? `About ${tokens.toLocaleString()} tokens of file contents` : '';
    $('latest-hint').textContent = reviewing ? 'reviewing' : '';
    $('folder-name').textContent = dir ? '/ ' + dir.name : '';
  }
  let drag = null, minimised = false, expandedPosition = null, launcherPosition = null, suppressLauncherClick = false;
  function move(left, top) {
    const rect = host.getBoundingClientRect(), margin = 8;
    host.style.right = 'auto'; host.style.bottom = 'auto';
    host.style.left = Math.max(margin, Math.min(left, document.documentElement.clientWidth - rect.width - margin)) + 'px';
    host.style.top = Math.max(margin, Math.min(top, window.innerHeight - rect.height - margin)) + 'px';
  }
  function minimise() {
    if (minimised) return;
    const rect = host.getBoundingClientRect();
    expandedPosition = { left: rect.left, top: rect.top };
    minimised = true; $('panel').hidden = true; $('launcher').hidden = false;
    move(launcherPosition?.left ?? rect.right - 56, launcherPosition?.top ?? rect.top);
    $('launcher').focus();
  }
  function restore() {
    if (!minimised) return;
    if (choosingChat) stopChoosingChat();
    const rect = host.getBoundingClientRect(); launcherPosition = { left: rect.left, top: rect.top };
    minimised = false; $('launcher').hidden = true; $('panel').hidden = false;
    move(expandedPosition?.left ?? rect.left, expandedPosition?.top ?? rect.top);
    $('drag').focus();
  }
  $('minimise').onclick = minimise; $('close').onclick = minimise;
  $('launcher').onclick = event => {
    if (suppressLauncherClick && event.detail !== 0) { suppressLauncherClick = false; return; }
    suppressLauncherClick = false; restore();
  };
  $('launcher').onpointerdown = event => {
    if (event.button !== 0 || drag) return;
    const rect = host.getBoundingClientRect(); suppressLauncherClick = false;
    drag = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top,
      startX: event.clientX, startY: event.clientY, launcher: true };
    $('launcher').setPointerCapture(event.pointerId);
  };
  $('launcher').onpointermove = event => {
    if (drag?.id !== event.pointerId || !drag.launcher) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 4) suppressLauncherClick = true;
    if (suppressLauncherClick) move(event.clientX - drag.x, event.clientY - drag.y);
  };
  $('drag').onpointerdown = event => {
    if (event.button !== 0 || event.target.closest('button') || drag) return;
    const rect = host.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top };
    $('drag').setPointerCapture(event.pointerId); event.preventDefault();
  };
  $('drag').onpointermove = event => { if (drag?.id === event.pointerId) move(event.clientX - drag.x, event.clientY - drag.y); };
  const stopDrag = event => { if (drag?.id === event.pointerId) drag = null; };
  $('drag').onpointerup = stopDrag; $('drag').onpointercancel = stopDrag; $('drag').onlostpointercapture = stopDrag;
  $('launcher').onpointerup = stopDrag; $('launcher').onpointercancel = stopDrag; $('launcher').onlostpointercapture = stopDrag;
  const moveWithKeys = event => {
    if (event.target !== $('drag') && event.target !== $('launcher')) return;
    const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!offsets[event.key]) return;
    event.preventDefault(); const rect = host.getBoundingClientRect(), step = event.shiftKey ? 40 : 10;
    move(rect.left + offsets[event.key][0] * step, rect.top + offsets[event.key][1] * step);
  };
  $('drag').onkeydown = moveWithKeys; $('launcher').onkeydown = moveWithKeys;
  const keepVisible = () => { const rect = host.getBoundingClientRect(); move(rect.left, rect.top); };
  refreshSteps();
  const sizeObserver = new ResizeObserver(keepVisible); sizeObserver.observe(host);
  window.addEventListener('resize', keepVisible);
  function pathCheck(path) {
    if (typeof path !== 'string' || !path || path.length > 240 || path !== path.trim() || /[\\:\x00-\x1f<>"|?*]/.test(path)) throw Error('Invalid file path: ' + path);
    if (path.split('/').some(p => !p || p === '.' || p === '..' || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(p) || excluded.test(p))) throw Error('Unsafe file path: ' + path);
    if (sensitive.test(path)) throw Error('Sensitive destination blocked: ' + path);
    return path;
  }
  function headerPath(line) {
    const plain = line.match(/^\s*FILE:\s*(.*?)\s*$/i);
    if (plain) return plain[1];
    const match = line.match(/^\s*(\/\/|#|<!--|\/\*)\s*FILE:\s*(.*?)\s*$/i);
    if (!match) return null;
    let path = match[2];
    if (match[1] === '<!--') { if (!path.endsWith('-->')) throw Error('Close the FILE header HTML comment.'); path = path.slice(0, -3).trim(); }
    if (match[1] === '/*') { if (!path.endsWith('*/')) throw Error('Close the FILE header block comment.'); path = path.slice(0, -2).trim(); }
    return path;
  }
  function validateFiles(files) {
    if (!Array.isArray(files) || !files.length || files.length > 100) throw Error('Provide 1–100 files with FILE headers or a JSON manifest.');
    const seen = new Set(); let total = 0;
    for (const f of files) {
      if (!f || typeof f !== 'object') throw Error('Every file needs a path and content.');
      pathCheck(f.path);
      if (f.delete === true) { f.content = ''; }
      if (typeof f.content !== 'string' || f.content.includes('\0') || new TextDecoder('utf-8', { ignoreBOM: true }).decode(new TextEncoder().encode(f.content)) !== f.content || bytes(f.content) > FILE_LIMIT) throw Error('Invalid UTF-8 text content or file over 200 KB: ' + f.path);
      total += bytes(f.content); const key = pathKey(f.path);
      if (seen.has(key)) throw Error('Duplicate destination: ' + f.path); seen.add(key);
    }
    if (total > LIMIT) throw Error('Combined file content exceeds 2 MB.');
    for (const key of seen) {
      const parts = key.split('/');
      for (let i = 1; i < parts.length; i++) if (seen.has(parts.slice(0, i).join('/'))) throw Error('A destination is also a parent directory.');
    }
    return files.map(({ path, content, delete: remove }) => remove === true ? { path, content: '', delete: true } : { path, content });
  }
  function parse(text) {
    if (bytes(text) > LIMIT) throw Error('Response exceeds 2 MB.');
    const trimmed = text.trim();
    if (trimmed.startsWith('{')) {
      const obj = JSON.parse(trimmed);
      if (!obj || obj.version !== 1) throw Error('Manifest needs version: 1 and files: [].');
      return validateFiles(obj.files);
    }
    const lines = text.replace(/\r\n/g, '\n').split('\n'), files = [];
    for (let i = 0; i < lines.length; i++) {
      const fence = lines[i].match(/^\s*(`{3,}|~{3,})[^`~]*$/); if (!fence) continue;
      const marker = fence[1], body = []; let closed = false;
      while (++i < lines.length) {
        if (new RegExp('^\\s*' + marker[0] + '{' + marker.length + ',}\\s*$').test(lines[i])) { closed = true; break; }
        body.push(lines[i]);
      }
      if (!closed) throw Error('Unclosed code fence.');
      const path = headerPath(body[0] || ''), removed = deletePath(body[0] || '');
      if (removed !== null && !body.slice(1).join('').trim()) files.push({ path: removed, content: '', delete: true });
      else if (path !== null) files.push({ path, content: body.slice(1).join('\n') + '\n' });
      else if (body.join('\n').trim().startsWith('{')) {
        let obj; try { obj = JSON.parse(body.join('\n')); } catch { continue; }
        if (obj?.version === 1 && Array.isArray(obj.files)) files.push(...obj.files);
      }
    }
    return validateFiles(files);
  }
  async function parent(path, directory, create = false) {
    const parts = path.split('/'); let current = directory;
    for (const part of parts.slice(0, -1)) current = await current.getDirectoryHandle(part, { create });
    return [current, parts.at(-1)];
  }
  async function fileText(file, path) {
    if (file.size > FILE_LIMIT) throw Error('Existing file exceeds 200 KB: ' + path);
    let content;
    try { content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer()); }
    catch { throw Error('Only UTF-8 text files are supported: ' + path); }
    if (content.includes('\0')) throw Error('Binary file blocked: ' + path);
    return content;
  }
  async function read(path, directory = dir) {
    try { const [p, name] = await parent(path, directory); return await fileText(await (await p.getFileHandle(name)).getFile(), path); }
    catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
  }
  async function write(path, content, directory = dir) {
    const [p, name] = await parent(path, directory, true);
    const stream = await (await p.getFileHandle(name, { create: true })).createWritable();
    try { await stream.write(content); await stream.close(); }
    catch (e) { try { await stream.abort(); } catch {} throw e; }
  }
  async function permission(directory = dir) {
    if (!directory) throw Error('Link a folder first.');
    if (await directory.requestPermission({ mode: 'readwrite' }) !== 'granted') throw Error('Folder permission was not granted.');
  }
  function clearReview() { review = []; stagedReply = null; $('changes').replaceChildren(); $('review-pane').hidden = true; if ($('link-hint')) refreshSteps(); }
  $('cancel').onclick = clearReview;
  function updateSaveLabel() { const count = review.filter(f => f.check.checked && !f.check.disabled).length; $('write').textContent = count ? `Save ${count} file${count === 1 ? '' : 's'}` : 'Nothing to save'; }
  function latestBatch() { return [...history].reverse().find(batch => batch.state === 'applied' || batch.state === 'recovery'); }
  function updateUndoLabel() { const batch = latestBatch(); $('undo').textContent = batch ? 'Undo last batch: ' + batch.folder : 'Undo last batch'; }
  function action(id, fn) {
    $(id).onclick = async () => {
      if (busy) return;
      busy = true; $('source').disabled = true;
      root.querySelectorAll('button').forEach(b => { if (!['minimise', 'close', 'launcher'].includes(b.id)) b.disabled = true; });
      try { await fn(); } catch (e) { e.name === 'AbortError' ? say('Cancelled.', 'info') : say(e.message, 'error'); }
      finally { busy = false; $('source').disabled = false; root.querySelectorAll('button').forEach(b => b.disabled = false); updateUndoLabel(); refreshSteps(); }
    };
  }
  $('source').oninput = clearReview;
  const warnBeforeLeave = event => { if (history.length || busy) { event.preventDefault(); event.returnValue = ''; } };
  window.addEventListener('beforeunload', warnBeforeLeave);
  $('exit').onclick = () => {
    if (busy) return;
    if (history.length && !confirm('Closing discards in-memory undo and recovery backups. Download all recovery backups first if needed. Close anyway?')) return;
    stopChoosingChat(); sizeObserver.disconnect(); window.removeEventListener('resize', keepVisible);
    window.removeEventListener('beforeunload', warnBeforeLeave); host.remove();
  };
  action('link', async () => {
    if (!window.showDirectoryPicker) throw Error('Folder access needs a supported desktop Chromium browser and a secure page.');
    if (history.some(batch => batch.state === 'recovery')) throw Error('Finish recovery or download all backups before closing and switching projects.');
    const next = await window.showDirectoryPicker({ mode: 'readwrite' });
    dir = next; baseline.clear(); inventory = []; clearReview(); $('files').replaceChildren(); $('source').value = '';
    $('folder').textContent = 'Linked: ' + dir.name;
    const prefs = await loadPrefs(dir.name);
    $('opt-gitignore').checked = prefs.gitignore ?? true; $('opt-tree').checked = prefs.tree ?? true;
    restoreSelection = prefs.selected || null;
    await scanContext(); $('context-files').open = inventory.length > 0;
    say(inventory.length ? 'Folder linked. Tick the files to share, then press Send files to chat.' : 'Folder linked. It has no shareable text files, but Apply latest reply can create files here.', 'ok');
  });
  async function scanContext() {
    await permission(); const nextInventory = [], useGitignore = $('opt-gitignore').checked; let total = 0, count = 0, skipped = 0, ignored = 0;
    const selected = new Set((restoreSelection ?? inventory.filter(f => f.check?.checked).map(f => f.path)).map(pathKey)); restoreSelection = null;
    async function walk(handle, prefix = '', depth = 0, rules = []) {
      if (depth > 20) throw Error('Directory depth limit reached; link a smaller folder.');
      const entries = [];
      for await (const pair of handle.entries()) { if (++count > 10000) throw Error('Project exceeds 10,000 entries; link a smaller folder.'); entries.push(pair); }
      const gitignore = useGitignore && entries.find(([name, entry]) => name === '.gitignore' && entry.kind === 'file');
      if (gitignore) { try { rules = [...rules, compileIgnore(await (await gitignore[1].getFile()).text(), prefix)]; } catch {} }
      for (const [name, entry] of entries) {
        const path = prefix + name;
        if (excluded.test(name) || sensitive.test(path)) { skipped++; continue; }
        if (rules.length && isIgnored(path, entry.kind === 'directory', rules)) { ignored++; continue; }
        if (entry.kind === 'directory') { await walk(entry, path + '/', depth + 1, rules); continue; }
        if (!extension.test(name)) { skipped++; continue; }
        const file = await entry.getFile();
        if (file.size > FILE_LIMIT || total + file.size > LIMIT) { skipped++; continue; }
        let content; try { content = await fileText(file, path); } catch { skipped++; continue; }
        total += file.size; nextInventory.push({ path, content, flag: secret.test(content) });
      }
    }
    await walk(dir); inventory = nextInventory; $('files').replaceChildren();
    for (const f of inventory) {
      const check = h('input', { type: 'checkbox', 'aria-label': 'Share ' + f.path }); check.checked = selected.has(pathKey(f.path)) && !f.flag; f.check = check;
      check.onclick = event => event.stopPropagation();
      check.onchange = updateContextLabel;
      f.tokens = estimateTokens(f.content);
      f.row = h('details', { className: 'row' }, h('summary', { title: 'Click to preview' }, check, h('span', { className: 'path', text: f.path }),
        f.flag ? h('span', { className: 'chip secret', text: 'possible secret', title: 'Looks like it contains a key or password. Review before sharing.' }) : null,
        h('span', { className: 'stat', text: formatTokens(f.tokens), title: 'Estimated tokens' })),
        h('pre', { className: 'plain', text: f.content }));
      $('files').append(f.row);
    }
    applyFilter(); updateContextLabel();
    const notes = [skipped && `${skipped} skipped`, ignored && `${ignored} in .gitignore`].filter(Boolean).join(', ');
    say(`${inventory.length} files found${notes ? ` (${notes})` : ''}. Tick the ones to share.${inventory.some(f => f.flag) ? ' Possible secrets start unticked.' : ''}`);
  }
  function updateContextLabel() {
    const n = inventory.filter(f => f.check?.checked).length;
    $('context-summary').textContent = inventory.length ? `Files to share (${n} of ${inventory.length})` : 'Files to share';
    refreshSteps(); if (dir) savePrefs(dir.name);
  }
  function applyFilter() {
    const q = ($('filter').value || '').trim().toLowerCase();
    for (const f of inventory) if (f.row) f.row.hidden = !!q && !f.path.toLowerCase().includes(q);
  }
  $('filter').oninput = applyFilter;
  $('select-all').onclick = () => { for (const f of inventory) if (!f.row?.hidden && !f.flag) f.check.checked = true; updateContextLabel(); };
  $('select-none').onclick = () => { for (const f of inventory) if (!f.row?.hidden) f.check.checked = false; updateContextLabel(); };
  action('scan', scanContext);
  action('changed', async () => {
    if (!baseline.size) throw Error('Send files first. Changed then ticks the files you have edited since that send.');
    await scanContext();
    const edited = inventory.filter(f => baseline.has(pathKey(f.path)) && baseline.get(pathKey(f.path)) !== f.content);
    for (const f of inventory) f.check.checked = edited.includes(f) && !f.flag;
    updateContextLabel();
    say(edited.length ? `Ticked ${edited.length} file${edited.length === 1 ? '' : 's'} edited since your last send.` : 'No shared files have changed since your last send.', edited.length ? 'ok' : 'info');
  });
  $('opt-gitignore').onchange = () => { if (dir) { savePrefs(dir.name); $('scan').click(); } };
  $('opt-tree').onchange = () => { if (dir) savePrefs(dir.name); refreshSteps(); };
  async function prepareContext() {
    const chosen = inventory.filter(f => f.check.checked);
    if (!chosen.length) throw Error('Review context and select at least one file first.');
    for (const f of chosen) if (await read(f.path) !== f.content) throw Error('Context changed: ' + f.path + '. Review context again before sharing.');
    const tree = $('opt-tree').checked ? folderTree(dir.name, inventory.map(f => f.path)) : null;
    const prompt = buildContext({ folder: dir.name, files: chosen, tree });
    if (bytes(prompt) > LIMIT) throw Error('Context including formatting exceeds 2 MB. Select fewer files.');
    return { chosen, prompt };
  }
  function rememberContext(chosen) {
    for (const f of chosen) baseline.set(pathKey(f.path), f.content);
    clearReview();
  }
  action('copy', async () => {
    const { chosen, prompt } = await prepareContext();
    await navigator.clipboard.writeText(prompt); rememberContext(chosen);
    say(`Copied ${chosen.length} file${chosen.length === 1 ? '' : 's'}. Paste them into your chat when ready.`, 'ok');
  });
  // Main prompt editors on supported chat sites (ChatGPT, Claude, Gemini, DeepSeek, AI Studio and others).
  const PROMPT_BOXES = '#prompt-textarea, div.ProseMirror[contenteditable="true"], rich-textarea .ql-editor, textarea#chat-input, ms-prompt-input-wrapper textarea, ms-autosize-textarea textarea, textarea[aria-label*="prompt" i], textarea[placeholder*="Ask" i], textarea[placeholder*="Message" i]';
  function usableChatBox(node) {
    if (!node || !node.isConnected || node.getRootNode() === root || node.ownerDocument !== document) return false;
    if (!(node.matches('textarea') || node.matches('[contenteditable="true"], [contenteditable="plaintext-only"]'))) return false;
    if (node.disabled || node.readOnly || node.closest('[inert], [aria-hidden="true"], [aria-disabled="true"], [aria-readonly="true"]')) return false;
    const style = getComputedStyle(node), rect = node.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0' && rect.width > 0 && rect.height > 0;
  }
  function availableChatBoxes() {
    const candidates = new Set();
    function find(scope) {
      for (const node of scope.querySelectorAll('textarea, [contenteditable="true"], [contenteditable="plaintext-only"]')) {
        if (usableChatBox(node) && !node.parentElement?.isContentEditable) candidates.add(node);
      }
      for (const node of scope.querySelectorAll('*')) if (node.shadowRoot && node !== host) find(node.shadowRoot);
    }
    find(document);
    const all = [...candidates];
    if (all.length > 1) {
      const preferred = all.filter(node => node.matches(PROMPT_BOXES));
      if (preferred.length === 1) return preferred;
    }
    return all;
  }
  function stopChoosingChat() {
    choosingChat = false; $('target-hint').hidden = true;
    document.removeEventListener('pointerdown', chooseChatPointer, true);
    document.removeEventListener('click', chooseChatClick, true);
    document.removeEventListener('keydown', chooseChatKey, true);
  }
  function chooseChatPointer(event) {
    const path = event.composedPath();
    if (path.includes(host)) return;
    event.preventDefault(); event.stopPropagation();
    const target = path.find(node => node?.matches && usableChatBox(node));
    const box = target || path.find(node => node?.closest)?.closest('textarea, [contenteditable="true"], [contenteditable="plaintext-only"]');
    if (!usableChatBox(box)) { $('target-hint').textContent = 'Click an editable chat message box. Escape cancels.'; return; }
    chatTarget = box; stopChoosingChat(); restore();
    $('target-state').textContent = 'Chat box chosen. Auto-fill will append to its current draft.';
    say('Chat box selected. Select project files and click Auto-fill chat.');
    box.focus();
  }
  function chooseChatClick(event) {
    if (event.composedPath().includes(host)) return;
    event.preventDefault(); event.stopImmediatePropagation();
  }
  function chooseChatKey(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation(); stopChoosingChat(); restore(); say('Chat box selection cancelled.');
  }
  action('target', async () => {
    stopChoosingChat(); minimise(); choosingChat = true;
    $('target-hint').textContent = 'Click your chat message box. Press Escape to cancel.'; $('target-hint').hidden = false;
    document.addEventListener('pointerdown', chooseChatPointer, true);
    document.addEventListener('click', chooseChatClick, true);
    document.addEventListener('keydown', chooseChatKey, true);
  });
  async function fillChat() {
    const { chosen, prompt } = await prepareContext();
    if (chatTarget && !usableChatBox(chatTarget)) {
      chatTarget = null; throw Error('The chosen chat box was replaced or is unavailable. Open More tools and click Choose chat box.');
    }
    if (!chatTarget) {
      const candidates = availableChatBoxes();
      if (candidates.length !== 1) throw Error(candidates.length ? 'This page has several text boxes. Open More tools, click Choose chat box, then click your message box.' : 'No chat box found. Open More tools and use Choose chat box or Copy files to clipboard.');
      chatTarget = candidates[0];
    }
    const target = chatTarget, textarea = target.matches('textarea');
    const draft = textarea ? target.value : target.innerText;
    const same = textarea ? text => text : text => text.replace(/\s+/g, ' ').trim();
    if (same(draft).includes(same(prompt))) { say('This context is already in the chosen draft. Nothing added.'); return; }
    const addition = (draft.trim() ? '\n\n' : '') + prompt + (draft.trim() ? '' : '\n\nMY TASK: ');
    if (bytes(draft + addition) > LIMIT) throw Error('Draft plus context exceeds 2 MB. Select fewer files.');
    if (textarea && target.maxLength >= 0 && (draft + addition).length > target.maxLength) throw Error('The chat box length limit would be exceeded. Select fewer files.');
    target.focus();
    if (textarea) {
      const before = new InputEvent('beforeinput', { bubbles: true, composed: true, cancelable: true, inputType: 'insertText', data: addition });
      if (!target.dispatchEvent(before)) throw Error('The editor declined auto-fill. Use Copy files to clipboard in More tools.');
      if (target.value !== draft) throw Error('The draft changed while preparing auto-fill. Try again.');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      if (!setter) throw Error('This editor needs manual paste. Use Copy files to clipboard in More tools.');
      setter.call(target, draft + addition);
      target.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: addition }));
      target.setSelectionRange(target.value.length, target.value.length);
    } else {
      const selection = window.getSelection(), range = document.createRange();
      range.selectNodeContents(target); range.collapse(false); selection.removeAllRanges(); selection.addRange(range);
      if (!document.execCommand('insertText', false, addition)) throw Error('This rich editor refused auto-fill. Use Copy files to clipboard in More tools.');
    }
    // Give framework-controlled editors a chance to accept or reject the input.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const result = textarea ? target.value : target.innerText;
    if (!target.isConnected || !same(result).startsWith(same(draft)) || !same(result).includes(same(prompt))) throw Error('The chat editor changed or rejected the inserted text. Inspect the draft, then use Copy files to clipboard in More tools if needed.');
    rememberContext(chosen); $('target-state').textContent = 'Chat box linked. Auto-fill preserves its current draft.';
    minimise(); target.focus(); say(`Added ${chosen.length} file${chosen.length === 1 ? '' : 's'} to your chat draft. Type your request and send it, then come back for step 3.`, 'ok');
  }
  action('fill', fillChat);
  action('send', async () => {
    await scanContext();
    if (!inventory.some(f => f.check.checked)) { $('context-files').open = true; say('Tick the files you want to share, then press Send files to chat.'); return; }
    await fillChat();
  });
  async function runPreview() {
    await permission(); clearReview(); const parsed = parse($('source').value), rows = [];
    for (const f of parsed) {
      const before = await read(f.path), key = pathKey(f.path), conflict = baseline.has(key) && baseline.get(key) !== before;
      let content = f.content, error = null, edit = false;
      if (f.delete) content = null;
      else if (isEditScript(f.content)) {
        edit = true;
        try { content = applyEdits(before, f.content); if (bytes(content) > FILE_LIMIT) throw Error('the edited file would exceed 200 KB'); }
        catch (e) { error = e.message; content = before; }
      }
      rows.push({ path: f.path, content, before, conflict, error, edit });
    }
    review = rows;
    for (const f of review) {
      const check = h('input', { type: 'checkbox', 'aria-label': 'Apply ' + f.path });
      check.checked = false; check.disabled = f.conflict || !!f.error || f.before === f.content;
      check.onchange = updateSaveLabel;
      check.onclick = event => event.stopPropagation(); f.check = check;
      const kind = f.conflict ? 'conflict' : f.error ? 'failed' : f.before === f.content ? 'unchanged' : f.content === null ? 'delete' : f.before === null ? 'new' : 'modified';
      const label = { conflict: 'edited since sharing', failed: 'edit failed', unchanged: f.content === null ? 'already gone' : 'unchanged', delete: 'delete', new: 'new file', modified: f.edit ? 'edited' : 'modified' }[kind];
      const diff = ['unchanged', 'failed'].includes(kind) ? null : lineDiff(f.before ?? '', f.content ?? '');
      f.row = h('details', { className: 'row' },
        h('summary', { title: 'Click to see the changes' }, check, h('span', { className: 'path', text: f.path }),
          diff ? h('span', { className: 'stat', text: `+${diff.added} −${diff.removed}` }) : null,
          h('span', { className: 'chip ' + kind, text: label })),
        diff ? renderDiff(diff) : h('pre', { className: 'plain', text: f.error ? f.error + ' Ask the AI to resend this file with an exact SEARCH, or as a complete file.' : 'No changes.' }));
      $('changes').append(f.row);
    }
    $('review-pane').hidden = false; updateSaveLabel(); refreshSteps();
    say('Check the changes below, untick anything you don\'t want, then save.', 'info');
  }


  action('latest', async () => {
    await permission(); clearReview();
    const scope = detectLatestReply(document);
    const files = filesFromReply(scope, { parse, headerPath, validateFiles, inventoryPaths: inventory.map(f => f.path) });
    $('source').value = JSON.stringify({ version: 1, files });
    await runPreview();
    stagedReply = { scope, fingerprint: JSON.stringify(files) };
    for (const f of review) f.check.checked = !f.check.disabled;
    updateSaveLabel();
    const count = review.filter(f => f.check.checked).length, conflicts = review.filter(f => f.conflict).length, failed = review.filter(f => f.error).length;
    if (failed) say(`${failed} edit${failed === 1 ? '' : 's'} couldn't be matched to the current file${count ? `; ${count} other change${count === 1 ? ' is' : 's are'} ready to save` : ''}. Open the file marked "edit failed" for details.`, 'warn');
    else if (conflicts) say(`${conflicts} file(s) changed since you shared context. Those files are blocked; send fresh context for them.`);
    else if (count) say(`Found ${count} changed file${count === 1 ? '' : 's'} in the latest reply. Check them below, then save.`, 'ok');
    else say('The latest AI files already match your folder. Nothing to save.');
  });
  function selectedFiles() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) throw Error('Select one complete response on the page first.');
    const range = selection.getRangeAt(0), ancestor = range.commonAncestorContainer;
    const scope = ancestor.nodeType === 1 ? ancestor : ancestor.parentElement;
    const blocks = [];
    const fullySelected = pre => {
      const contents = document.createRange(); contents.selectNodeContents(pre);
      return range.compareBoundaryPoints(0, contents) <= 0 && range.compareBoundaryPoints(2, contents) >= 0;
    };
    if (scope?.matches('pre') && fullySelected(scope)) blocks.push(scope);
    for (const pre of scope?.querySelectorAll('pre') || []) if (fullySelected(pre)) blocks.push(pre);
    if (!blocks.length) return parse(selection.toString());
    const files = [];
    for (const pre of blocks) {
      const text = (pre.querySelector('code') || pre).textContent || '';
      if (bytes(text) > LIMIT) throw Error('Selected code block exceeds 2 MB.');
      const newline = text.indexOf('\n'), first = newline === -1 ? text : text.slice(0, newline).replace(/\r$/, ''), path = headerPath(first);
      if (deletePath(first) !== null && !text.slice(first.length).trim()) files.push({ path: deletePath(first), content: '', delete: true });
      else if (path !== null) files.push({ path, content: newline === -1 ? '' : text.slice(newline + 1) });
      else {
        let obj; try { obj = JSON.parse(text.trim()); } catch { continue; }
        if (obj?.version === 1 && Array.isArray(obj.files)) files.push(...obj.files);
      }
    }
    return validateFiles(files);
  }
  action('grab', async () => {
    clearReview(); const files = selectedFiles();
    const manifest = JSON.stringify({ version: 1, files }, null, 2);
    if (bytes(manifest) > LIMIT) throw Error('Selected response including formatting exceeds 2 MB. Select fewer files.');
    $('source').value = manifest;
    if (dir) await runPreview(); else say(`Imported ${files.length} selected file(s). Link a folder, then paste this manifest again for that project.`);
  });
  action('selection', async () => {
    const text = window.getSelection()?.toString(); if (!text?.trim()) throw Error('Select one answer first, or paste it.');
    if (bytes(text) > LIMIT) throw Error('Selection exceeds 2 MB.');
    $('source').value = text; clearReview(); say('Selection loaded. Use Preview changes for JSON or Markdown; Import selected code handles complete rendered code blocks.');
  });
  action('preview', runPreview);
  function recoverySnapshot() {
    return { version: 2, created: new Date().toISOString(), batches: history.map(batch => ({
      folder: batch.folder, created: batch.created, state: batch.state,
      files: batch.files.map(({ path, before, content, attempted, restored }) => ({ path, before, after: content, attempted, restored }))
    })) };
  }
  action('export', async () => {
    if (!history.length) throw Error('No recovery backups yet.');
    const blob = new Blob([JSON.stringify(recoverySnapshot(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), anchor = h('a', { href: url, download: 'prompt-fs-recovery-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json' });
    root.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say(`Recovery download requested for ${history.length} batch(es). Verify the saved file before closing. It contains original contents; store it privately.`);
  });
  async function restoreChecked(file, directory) {
    const current = await read(file.path, directory);
    if (current === file.before) { file.restored = true; return; }
    if (current !== file.content) throw Error('contents changed; manual recovery required');
    if (file.before === null) { const [p, name] = await parent(file.path, directory); await p.removeEntry(name); }
    else await write(file.path, file.before, directory);
    if (await read(file.path, directory) !== file.before) throw Error('restore verification failed');
    file.restored = true;
  }
  async function applyFiles() {
    await permission();
    if (history.some(batch => batch.state === 'recovery')) throw Error('An earlier batch needs recovery. Use Undo last batch or download all recovery backups.');
    const files = review.filter(f => f.check.checked && !f.check.disabled).map(({ path, before, content }) => ({ path, before, content, attempted: false, restored: false }));
    if (!files.length) throw Error('Preview, inspect and select changed files first.');
    const used = history.reduce((sum, batch) => sum + batch.files.reduce((n, f) => n + bytes(f.before ?? '') + bytes(f.content ?? ''), 0), 0);
    const needed = files.reduce((sum, f) => sum + bytes(f.before ?? '') + bytes(f.content ?? ''), 0);
    if (used + needed > BACKUP_LIMIT || history.length >= 20) throw Error('Recovery history limit reached. Download all backups, then close and reopen to start a new session.');
    for (const f of files) if (await read(f.path) !== f.before) throw Error('File changed after preview: ' + f.path + '. Preview again.');
    const batch = { directory: dir, folder: dir.name, created: new Date().toISOString(), files, state: 'applying' };
    history.push(batch);
    try {
      for (const f of files) {
        if (await read(f.path, batch.directory) !== f.before) throw Error('File changed during apply: ' + f.path);
        f.attempted = true;
        if (f.content === null) { const [p, name] = await parent(f.path, batch.directory); await p.removeEntry(name); }
        else await write(f.path, f.content, batch.directory);
        if (await read(f.path, batch.directory) !== f.content) throw Error('Write verification failed: ' + f.path);
      }
    } catch (e) {
      const failures = [];
      for (const f of [...files].reverse().filter(f => f.attempted)) {
        try { await restoreChecked(f, batch.directory); } catch (r) { failures.push(f.path + ': ' + r.message); }
      }
      batch.state = failures.length ? 'recovery' : 'rolled-back'; clearReview();
      say('Apply failed: ' + e.message + '\n' + (failures.length ? 'Recovery incomplete:\n' + failures.join('\n') + '\nOriginal snapshots are retained. Download all recovery backups.' : 'Attempted writes restored to their original contents. Backups retained; empty created directories may remain.'));
      return;
    }
    batch.state = 'applied';
    for (const f of files) { if (f.content === null) baseline.delete(pathKey(f.path)); else baseline.set(pathKey(f.path), f.content); }
    clearReview(); say(`Applied ${files.length} file${files.length === 1 ? '' : 's'} to ${batch.folder}. Undo and backups are in More tools. Download backups before closing or reloading the tab.`, 'ok');
  }
  action('apply', applyFiles);
  action('write', async () => {
    if (stagedReply) {
      const scope = detectLatestReply(document);
      const files = filesFromReply(scope, { parse, headerPath, validateFiles, inventoryPaths: inventory.map(f => f.path) });
      if (scope !== stagedReply.scope || JSON.stringify(files) !== stagedReply.fingerprint) { clearReview(); throw Error('The AI reply changed after preview. Click Apply latest reply again.'); }
    }
    await applyFiles();
  });
  action('undo', async () => {
    const batch = latestBatch(); if (!batch) throw Error('Nothing to undo. Earlier recovery snapshots remain downloadable.');
    await permission(batch.directory);
    const files = batch.files.filter(f => f.attempted && !f.restored);
    for (const f of files) {
      const current = await read(f.path, batch.directory);
      if (current !== f.content && current !== f.before) throw Error('Undo blocked: ' + batch.folder + '/' + f.path + ' changed after apply. Download recovery backups.');
    }
    const failures = [];
    for (const f of [...files].reverse()) {
      try {
        await restoreChecked(f, batch.directory);
        if (dir === batch.directory) { if (f.before === null) baseline.delete(pathKey(f.path)); else baseline.set(pathKey(f.path), f.before); }
      } catch (e) { failures.push(f.path + ': ' + e.message); }
    }
    batch.state = failures.length ? 'recovery' : 'undone'; clearReview();
    say(failures.length ? 'Undo incomplete in ' + batch.folder + ':\n' + failures.join('\n') + '\nAll recovery snapshots retained. Download backups.' : 'Original file contents restored in ' + batch.folder + '. New files removed; empty directories may remain. Recovery history retained.');
  });
})();
