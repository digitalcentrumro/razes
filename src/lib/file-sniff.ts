/**
 * Does the file's content match its extension? Uploads are checked by their first bytes, not only by the name the
 * browser sends (a renamed .exe must not be stored as "lista.pdf"). Text formats only need to be text (no NUL bytes).
 */
const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export function contentMatchesExtension(ext: string, data: Uint8Array): boolean {
  switch (ext.toLowerCase()) {
    case "xlsx":
    case "docx":
    case "ods":
      return starts(data, [0x50, 0x4b, 0x03, 0x04]);
    case "xls":
      return starts(data, [0xd0, 0xcf, 0x11, 0xe0]);
    case "pdf":
      return starts(data, ascii("%PDF"));
    case "jpg":
    case "jpeg":
      return starts(data, [0xff, 0xd8, 0xff]);
    case "png":
      return starts(data, [0x89, 0x50, 0x4e, 0x47]);
    case "webp":
      return starts(data, ascii("RIFF")) && starts(data, ascii("WEBP"), 8);
    case "heic":
    case "heif":
      return starts(data, ascii("ftyp"), 4);
    case "csv":
    case "txt":
    case "tsv":
      // Excel's "Unicode text" is UTF-16 with a byte-order mark (and NUL bytes): still text.
      return starts(data, [0xff, 0xfe]) || starts(data, [0xfe, 0xff]) || !data.subarray(0, 8192).includes(0);
    default:
      return false;
  }
}
