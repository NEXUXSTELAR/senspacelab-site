/* SenSpaceLab v7 — GLMissionsCSV: CSV export of the Salle des missions (lot E, agent E1).
 *   GLMissionsCSV.toCSV(rows, columns, { sep = ';', bom = true }) -> string
 *     rows: [{ key: value | { text, sort } }] ; columns: [{ key, label }]
 *     RFC 4180 quoting (quote, separator, CR or LF inside a field) ; CRLF line ends ; UTF-8 BOM for spreadsheets.
 *     A number is written with a decimal comma (French spreadsheets) ; « non publié » stays a word, never a number.
 *   GLMissionsCSV.download(name, text) -> Blob URL download (works over file://, no network) ; returns the Blob.
 * Pure part usable under node --test (module.exports).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMissionsCSV = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  function cellText(v) {
    if (v == null) return '';
    if (typeof v === 'object') {
      if (typeof v.csv === 'string' || typeof v.csv === 'number') return cellText(v.csv);
      if (typeof v.value === 'number' && isFinite(v.value)) return cellText(v.value);
      return cellText(v.text);
    }
    if (typeof v === 'number') return isFinite(v) ? String(v).replace('.', ',') : '';
    return String(v);
  }
  function quote(s, sep) {
    return /["\r\n]/.test(s) || s.indexOf(sep) >= 0 ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(rows, columns, o = {}) {
    const sep = o.sep || ';';
    const lines = [columns.map(c => quote(String(c.label), sep)).join(sep)];
    for (const r of rows || []) lines.push(columns.map(c => quote(cellText(r[c.key]), sep)).join(sep));
    return (o.bom === false ? '' : '﻿') + lines.join('\r\n') + '\r\n';
  }
  /** Minimal RFC 4180 reader (for tests and round trips). */
  function parse(text, sep = ';') {
    const s = String(text).replace(/^﻿/, ''), out = [];
    let row = [], f = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) {
        if (ch === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { row.push(f); f = ''; }
      else if (ch === '\r') { /* CRLF */ }
      else if (ch === '\n') { row.push(f); out.push(row); row = []; f = ''; }
      else f += ch;
    }
    if (f || row.length) { row.push(f); out.push(row); }
    return out;
  }
  function download(name, text) {
    const doc = root.document;
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    if (!doc) return blob;
    const a = doc.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.hidden = true;
    doc.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return blob;
  }
  return { toCSV, parse, cellText, download };
});
