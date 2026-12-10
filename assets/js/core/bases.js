/* SenSpaceLab — numeration in base two and sixteen, multi-byte and signed integers (lesson C8). Pure engine, no DOM.
 * UMD: window.GLBases in the browser, module.exports in Node (tests/unit/cours-c.test.js).
 * Positional writing: N = Σ d_k b^k. A byte holds 0..255 (2⁸ − 1), two symbols in base sixteen.
 * Little-endian (« petit-boutiste », the order of GaindéSat-1A's frame, beacon.js): the first byte is the least
 * significant one, N = b0 + 256 b1 + 256² b2 … ; big-endian reads the same bytes the other way round.
 * Signed integers in two's complement on n bits: a raw value v ≥ 2^(n−1) means v − 2^n.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLBases = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DIGITS = '0123456789ABCDEF';

  /** Writing of a natural integer n in base b (2..16), upper-case digits. */
  function toBase(n, b) {
    n = Math.floor(n); if (n === 0) return '0';
    let s = '';
    while (n > 0) { s = DIGITS[n % b] + s; n = Math.floor(n / b); }
    return s;
  }
  /** Value of a writing in base b (2..16); NaN on a digit that does not exist in that base. */
  function fromBase(str, b) {
    let n = 0;
    for (const ch of String(str).toUpperCase().replace(/\s+/g, '')) {
      const d = DIGITS.indexOf(ch);
      if (d < 0 || d >= b) return NaN;
      n = n * b + d;
    }
    return n;
  }
  /** Number of digits of n in base b. */
  function digitCount(n, b) { return toBase(n, b).length; }
  /** Positional decomposition: [{ digit, weight }] from the most significant. */
  function weights(n, b) { const s = toBase(n, b); return Array.from(s, (ch, k) => ({ digit: DIGITS.indexOf(ch), weight: Math.pow(b, s.length - 1 - k) })); }
  /** Largest natural integer on n bits: 2ⁿ − 1. */
  function maxUnsigned(bits) { return Math.pow(2, bits) - 1; }
  /** Number of distinct values on n bits (grey levels of a pixel): 2ⁿ. */
  function levels(bits) { return Math.pow(2, bits); }
  /** Two's complement: raw value v on n bits -> signed integer. */
  function toSigned(v, bits = 8) { return v >= Math.pow(2, bits - 1) ? v - Math.pow(2, bits) : v; }
  /** Unsigned integer of `size` bytes starting at `start`, little-endian. */
  function uintLE(bytes, start, size) { let v = 0; for (let i = size - 1; i >= 0; i--) v = v * 256 + bytes[start + i]; return v; }
  /** Unsigned integer of `size` bytes starting at `start`, big-endian. */
  function uintBE(bytes, start, size) { let v = 0; for (let i = 0; i < size; i++) v = v * 256 + bytes[start + i]; return v; }
  /** Signed integer (two's complement) of `size` bytes, little-endian. */
  function intLE(bytes, start, size) { return toSigned(uintLE(bytes, start, size), 8 * size); }

  return { DIGITS, toBase, fromBase, digitCount, weights, maxUnsigned, levels, toSigned, uintLE, uintBE, intLE };
});
