/* SenSpaceLab — AX.25 / HDLC framing on the bit level (window.GLAx25), lesson D9. Pure, no DOM, no random numbers.
 * Classic <script> (needs GLBeacon for parseHex when given a hex string) and CommonJS (tests/unit/cours-d2.test.js).
 *
 * AX.25 Link Access Protocol v2.2 (TAPR, July 1998), §3: frame = flag 01111110 (0x7E), address (14 octets without
 * repeaters), control, PID, information, FCS (16 bits), flag. §3.6 bit stuffing: after five contiguous « 1 » the sender
 * inserts a « 0 », the receiver discards it. §3.7 FCS computed as in HDLC (ISO 3309): CRC-16 of polynomial
 * x^16 + x^12 + x^5 + 1, register preset to all ones, ones' complement sent (the « CRC-16/X-25 » of the catalogues,
 * check value of the ASCII string "123456789" = 0x906E, tested). §3.8: octets are sent least-significant bit first;
 * the FCS is sent bit 15 first, which is the low octet first, LSB first, with the reflected register used here.
 * NRZI (physical layer of packet radio): a « 0 » is a change of level, a « 1 » keeps the level.
 * Domain: the frame published by SatNOGS stops at the information field (its FCS was removed by the decoder of the
 * station), so the FCS here is recomputed from the published octets.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./beacon.js') : root.GLBeacon);
  if (node) module.exports = api;
  else root.GLAx25 = api;
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  const FLAG = 0x7e;
  const HEADER = 16;          // destination 7 + source 7 + control 1 + PID 1 (non-repeater UI frame)
  const FCS_BYTES = 2;

  const toBytes = x => (Array.isArray(x) ? x : typeof x === 'string' ? (B ? B.parseHex(x) : (x.replace(/\s+/g, '').match(/../g) || []).map(h => parseInt(h, 16))) : Array.from(x || []));
  /** Bits of an octet in the order they are sent: least significant first. */
  function lsbFirst(b) { const out = []; for (let k = 0; k < 8; k++) out.push((b >> k) & 1); return out; }
  /** Value of 8 bits given least significant first. */
  function byteOf(bits) { let v = 0; for (let k = 0; k < 8; k++) v |= (bits[k] & 1) << k; return v; }

  /** CRC-16 of AX.25 / HDLC (X.25): reflected polynomial 0x8408, preset 0xFFFF, final complement. */
  function crc16x25(input) {
    const bytes = toBytes(input);
    let crc = 0xffff;
    for (const b of bytes) {
      crc ^= b & 0xff;
      for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0x8408 : crc >>> 1;
    }
    return (~crc) & 0xffff;
  }
  /** Octets of a frame followed by its FCS (low octet first). */
  function withFcs(input) { const b = toBytes(input), f = crc16x25(b); return b.concat([f & 0xff, f >> 8]); }
  /** Receiver check: CRC over data + FCS gives the constant 0xF0B8 when nothing was corrupted. */
  function checkFcs(bytesWithFcs) {
    const b = toBytes(bytesWithFcs);
    let crc = 0xffff;
    for (const x of b) { crc ^= x; for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0x8408 : crc >>> 1; }
    return crc === 0xf0b8;
  }

  /** Bit stuffing: a 0 after every run of five 1. Returns the new bits and a flag per output bit (true = inserted). */
  function stuff(bits) {
    const out = [], inserted = [];
    let run = 0;
    for (const x of bits) {
      out.push(x); inserted.push(false);
      run = x ? run + 1 : 0;
      if (run === 5) { out.push(0); inserted.push(true); run = 0; }
    }
    return { bits: out, inserted, count: inserted.filter(Boolean).length };
  }
  /** Removal of the stuffed bits: the 0 that follows five 1 is discarded. */
  function unstuff(bits) {
    const out = [];
    let run = 0, removed = 0;
    for (let i = 0; i < bits.length; i++) {
      const x = bits[i];
      if (run === 5) { run = 0; if (x === 0) { removed++; continue; } }
      out.push(x);
      run = x ? run + 1 : 0;
    }
    return { bits: out, removed };
  }
  /** Exercise helper: a string of received bits (least significant first, stuffing included) -> value of the octet. */
  function unstuffByte(bitString) {
    const bits = String(bitString).replace(/[^01]/g, '').split('').map(Number);
    return byteOf(unstuff(bits).bits.slice(0, 8));
  }

  /** NRZI: a 0 toggles the level, a 1 keeps it. start = level before the first bit (0 or 1). */
  function nrziEncode(bits, start) {
    let l = start ? 1 : 0;
    return bits.map(x => (l = x ? l : 1 - l));
  }
  function nrziDecode(levels, start) {
    let prev = start ? 1 : 0;
    return levels.map(l => { const b = l === prev ? 1 : 0; prev = l; return b; });
  }

  /**
   * Bit trace of a whole frame as it leaves the transmitter: data octets + FCS, LSB first, stuffed, between two flags.
   * Returns { bytes, fcs, bits: [{ bit, byte (index, -1 flag, n or n+1 FCS), inserted }], stuffed, txBits }.
   */
  function frameTrace(input) {
    const bytes = toBytes(input), full = withFcs(bytes);
    const raw = [], owner = [];
    full.forEach((b, i) => lsbFirst(b).forEach(x => { raw.push(x); owner.push(i); }));
    const s = stuff(raw);
    const bits = [];
    lsbFirst(FLAG).forEach(x => bits.push({ bit: x, byte: -1, inserted: false }));
    let k = 0;
    s.bits.forEach((x, j) => { const ins = s.inserted[j]; bits.push({ bit: x, byte: owner[ins ? Math.max(0, k - 1) : k], inserted: ins }); if (!ins) k++; });
    lsbFirst(FLAG).forEach(x => bits.push({ bit: x, byte: -1, inserted: false }));
    return { bytes, fcs: crc16x25(bytes), bits, stuffed: s.count, txBits: bits.length };
  }
  /** Summary of a frame: octets, stuffed bits, transmitted bits (flags and FCS included), airtime (s) at rb bit/s,
   *  share of the information field in the transmitted bits (%). */
  function frameStats(input, rb) {
    const t = frameTrace(input), n = t.bytes.length;
    return { bytes: n, fcs: t.fcs, stuffed: t.stuffed, txBits: t.txBits, airtimeS: rb ? t.txBits / rb : null,
      infoBytes: Math.max(0, n - HEADER), infoSharePct: 100 * Math.max(0, n - HEADER) * 8 / t.txBits };
  }
  /** Generic UI frame of infoBytes octets (stuffing not counted): share of useful bits (%). */
  function efficiency(infoBytes) { const n = +infoBytes; return 100 * n / (n + HEADER + FCS_BYTES + 2); }
  /** Airtime (s) of a UI frame of infoBytes octets at rb bit/s, flags and FCS included, stuffing not counted. */
  function airtimeS(infoBytes, rb) { return (+infoBytes + HEADER + FCS_BYTES + 2) * 8 / rb; }
  /** Copy of the octets with one bit inverted (a frame corrupted on the way). */
  function flipBit(input, byteIndex, bitIndex) { const b = toBytes(input).slice(); b[byteIndex] ^= 1 << bitIndex; return b; }

  return { FLAG, HEADER, FCS_BYTES, lsbFirst, byteOf, crc16x25, withFcs, checkFcs, stuff, unstuff, unstuffByte,
    nrziEncode, nrziDecode, frameTrace, frameStats, efficiency, airtimeS, flipBit };
});
