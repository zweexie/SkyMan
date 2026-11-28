export const SKYMAN_MARKER = '\u2060\u200b\u2060\u2060\u200b\u2060';
export const CHAT_MARKER_LIMIT = 1000;

export function withSkyManMarker(text: string, maxlength: number): string {
  if (text.endsWith(SKYMAN_MARKER)) return text;
  const title = text.replaceAll(SKYMAN_MARKER, '');
  if (!title.trim() || !Number.isInteger(maxlength) ||
      title.length + SKYMAN_MARKER.length > maxlength) return text;
  return title + SKYMAN_MARKER;
}

export function hasSkyManMarker(text: string): boolean {
  const start = text.lastIndexOf(SKYMAN_MARKER);
  const end = start + SKYMAN_MARKER.length;
  // The marketplace can append visible attributes after the summary.
  return start > 0 && !/[\u200b-\u200d\u2060\ufeff]/u.test(text[start - 1]!) &&
    !/[\u200b-\u200d\u2060\ufeff]/u.test(text[end] ?? '') &&
    /^(?:\s|,|$)/u.test(text.slice(end));
}
