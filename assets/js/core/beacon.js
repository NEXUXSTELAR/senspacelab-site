/* SenSpaceLab — reading the real GaindéSat-1A beacon (158 bytes, SatNOGS observation 12246473).
 * Pure engine (no DOM). UMD: window.GLBeacon in the browser, module.exports in Node.
 * Frame layout: SunuGround report, section 4.2 and annex A (16-byte AX.25 header, then the
 * information field; multi-byte values are little-endian). Only fields marked "validé" or
 * "contrôlé" in annex A are listed here, and each is checked against the decoded values in
 * tests/unit/beacon.test.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLBeacon = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HEADER = 16;

  function parseHex(hex) { return (hex.replace(/\s+/g, '').match(/../g) || []).map(b => parseInt(b, 16)); }
  const hex2 = b => b.toString(16).padStart(2, '0');
  /** Printable ASCII character for a byte, or null. */
  function ascii(b) { return b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : null; }
  /** Bit weights of a byte, most significant first: [{ bit, weight }]. */
  function bits(b) { return [7, 6, 5, 4, 3, 2, 1, 0].map(k => ({ bit: (b >> k) & 1, weight: 1 << k })); }

  /** AX.25 address field (7 bytes): 6 characters shifted left by one bit, then the SSID byte. */
  function ax25Address(bytes, off) {
    let call = '';
    for (let i = 0; i < 6; i++) call += String.fromCharCode(bytes[off + i] >> 1);
    const s = bytes[off + 6];
    return { call: call.trim(), ssid: (s >> 1) & 0x0f, last: (s & 1) === 1 };
  }
  function ax25Header(bytes) {
    return { dest: ax25Address(bytes, 0), src: ax25Address(bytes, 7), control: bytes[14], pid: bytes[15] };
  }
  /** Index of the first occurrence of an ASCII text in the bytes, or -1. */
  function findText(bytes, text) {
    const codes = Array.from(text, ch => ch.charCodeAt(0));
    outer: for (let i = 0; i + codes.length <= bytes.length; i++) {
      for (let j = 0; j < codes.length; j++) if (bytes[i + j] !== codes[j]) continue outer;
      return i;
    }
    return -1;
  }

  // pos = offset in the information field (annex A); size in bytes; signed; scale; unit; key in GL_BEACON.fields
  const FIELDS = [
    { pos: 0, size: 1, label: 'Longueur annoncée', unit: 'octets', key: 'length' },
    { pos: 1, size: 1, label: 'Type de trame', unit: '', key: 'frame_type' },
    { pos: 2, size: 4, label: 'Horodatage de la trame', unit: 's Unix', key: 'timestamp' },
    { pos: 18, size: 2, label: 'Redémarrages de l’ordinateur de bord', unit: '', key: 'obdh_resets' },
    { pos: 23, size: 1, scale: 20, label: 'Tension de la batterie', unit: 'mV', key: 'bat_voltage' },
    { pos: 25, size: 1, scale: 20, label: 'Tension batterie minimale', unit: 'mV', key: 'bat_voltage_min' },
    { pos: 26, size: 1, scale: 20, label: 'Tension batterie maximale', unit: 'mV', key: 'bat_voltage_max' },
    { pos: 30, size: 1, signed: true, label: 'Température face −Z', unit: '°C', key: 'temp_z_minus' },
    { pos: 37, size: 1, scale: 12, label: 'Courant de charge', unit: 'mA', key: 'charge_current' },
    { pos: 38, size: 1, signed: true, label: 'Température face +X', unit: '°C', key: 'temp_x_plus' },
    { pos: 39, size: 1, signed: true, label: 'Température face −X', unit: '°C', key: 'temp_x_minus' },
    { pos: 40, size: 1, signed: true, label: 'Température face +Y', unit: '°C', key: 'temp_y_plus' },
    { pos: 41, size: 1, signed: true, label: 'Température face −Y', unit: '°C', key: 'temp_y_minus' },
    { pos: 42, size: 1, signed: true, label: 'Température face +Z', unit: '°C', key: 'temp_z_plus' },
    { pos: 55, size: 2, label: 'Redémarrages de la radio', unit: '', key: 'ttc_resets' },
    { pos: 60, size: 2, label: 'Paquets émis par la radio', unit: '', key: 'ttc_tx_packets' },
    { pos: 69, size: 1, label: 'Période de la balise', unit: 's', key: 'beacon_period' },
  ].map(f => Object.assign({ start: HEADER + f.pos, scale: 1, signed: false }, f));

  /** Raw integer of a field (little-endian, optionally signed). */
  function rawValue(bytes, f) {
    let v = 0;
    for (let i = f.size - 1; i >= 0; i--) v = v * 256 + bytes[f.start + i];
    if (f.signed && v >= 2 ** (8 * f.size - 1)) v -= 2 ** (8 * f.size);
    return v;
  }
  function value(bytes, f) { return rawValue(bytes, f) * f.scale; }
  /** Field covering byte index i (0-based in the whole frame), or null. */
  function fieldAt(i) { return FIELDS.find(f => i >= f.start && i < f.start + f.size) || null; }
  /** Region of a byte: 'dest' | 'src' | 'ctrl' | 'info'. */
  function region(i) { return i < 7 ? 'dest' : i < 14 ? 'src' : i < 16 ? 'ctrl' : 'info'; }

  return { HEADER, parseHex, hex2, ascii, bits, ax25Address, ax25Header, findText, FIELDS, rawValue, value, fieldAt, region };
});
