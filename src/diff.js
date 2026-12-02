'use strict';
// Line diff shown when reviewing the files in an AI reply.
(() => {
  const promptFs = globalThis.promptFs = globalThis.promptFs || {};
  /* Line diff for the review list: trims the shared start and end, then runs an
   * LCS on the middle. Very large middles fall back to remove-all/add-all. */
  function lineDiff(before, after) {
    const a = before === '' ? [] : before.split('\n'), b = after === '' ? [] : after.split('\n');
    let start = 0; while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let endA = a.length, endB = b.length; while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    const x = a.slice(start, endA), y = b.slice(start, endB), ops = [];
    for (let i = 0; i < start; i++) ops.push([' ', a[i]]);
    if (x.length * y.length <= 2_000_000) {
      const n = x.length, m = y.length, t = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
      let i = 0, j = 0;
      while (i < n || j < m) {
        if (i < n && j < m && x[i] === y[j]) { ops.push([' ', x[i]]); i++; j++; }
        else if (i < n && (j === m || t[i + 1][j] >= t[i][j + 1])) ops.push(['-', x[i++]]);
        else ops.push(['+', y[j++]]);
      }
    } else { for (const l of x) ops.push(['-', l]); for (const l of y) ops.push(['+', l]); }
    for (let i = endA; i < a.length; i++) ops.push([' ', a[i]]);
    return { ops, added: ops.filter(o => o[0] === '+').length, removed: ops.filter(o => o[0] === '-').length };
  }

  function renderDiff({ ops }, context = 3, maxLines = 1500) {
    const pre = document.createElement('pre'), keep = new Uint8Array(ops.length);
    ops.forEach((o, i) => { if (o[0] !== ' ') for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) keep[k] = 1; });
    let shown = 0, skipped = 0;
    const line = (cls, text) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = text; pre.append(s); shown++; };
    for (let i = 0; i < ops.length; i++) {
      if (!keep[i]) { skipped++; continue; }
      if (skipped) { line('gap', `… ${skipped} unchanged line${skipped === 1 ? '' : 's'}`); skipped = 0; }
      if (shown >= maxLines) { line('gap', '… diff too long to show in full'); return pre; }
      const [op, text] = ops[i]; line(op === '+' ? 'add' : op === '-' ? 'del' : '', op + ' ' + text);
    }
    if (skipped) line('gap', `… ${skipped} unchanged line${skipped === 1 ? '' : 's'}`);
    return pre;
  }
  Object.assign(promptFs, { lineDiff, renderDiff });
})();
