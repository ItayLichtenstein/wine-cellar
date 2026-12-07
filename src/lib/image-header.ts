// An image's size from the first bytes of its file, so the server can learn
// a stored label's width without downloading the whole photo (egress).

/** Width and height of a WebP from its header (lossy, lossless or extended), or null if it is not one. */
export function webpSize(b: Uint8Array): { width: number; height: number } | null {
  const ascii = (at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
  if (b.length < 30 || ascii(0, 4) !== "RIFF" || ascii(8, 4) !== "WEBP") return null;
  const chunk = ascii(12, 4);
  if (chunk === "VP8 ") {
    // Lossy: after the 3-byte frame tag and the 9d 01 2a start code.
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
  }
  if (chunk === "VP8L") {
    // Lossless: a 0x2f signature, then 14 bits of width-1 and 14 of height-1.
    if (b[20] !== 0x2f) return null;
    return { width: 1 + (b[21] | ((b[22] & 0x3f) << 8)), height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) };
  }
  if (chunk === "VP8X") {
    // Extended (alpha, animation): 24-bit canvas width-1 and height-1.
    return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
  }
  return null;
}
