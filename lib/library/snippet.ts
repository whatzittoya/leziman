/** Snippet markers shared by the server (ts_headline) and the client (rendering). Client-safe. */
export const HL_START = "\u0002";
export const HL_STOP = "\u0003";

/** Splits a snippet into plain and highlighted parts for rendering. */
export function snippetParts(snippet: string): { text: string; hit: boolean }[] {
  const out: { text: string; hit: boolean }[] = [];
  for (const part of snippet.split(HL_START)) {
    const [hit, rest] = part.includes(HL_STOP) ? part.split(HL_STOP) : [null, part];
    if (hit) out.push({ text: hit, hit: true });
    if (rest) out.push({ text: rest, hit: false });
  }
  return out;
}
