const MAGIC = new TextEncoder().encode('SKYMAN\x1a\n');
const HEADER_SIZE = MAGIC.length + 1 + 4 + 32;
const MAX_BYTES = 32 * 1024 * 1024;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

async function unpack(blob: Blob, expectedSize: number) {
  const reader = blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const output = new Uint8Array(expectedSize);
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > expectedSize) throw new Error('Размер данных не совпадает');
      output.set(value, offset);
      offset += value.length;
    }
    if (offset !== expectedSize) throw new Error('Файл оборван');
    return output;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function encodeBackup(settings: Record<string, unknown>): Promise<Blob> {
  const body = new TextEncoder().encode(JSON.stringify(settings));
  if (body.length > MAX_BYTES) throw new Error('Резервная копия слишком большая');
  const header = new Uint8Array(HEADER_SIZE);
  header.set(MAGIC);
  header[MAGIC.length] = 1;
  new DataView(header.buffer).setUint32(MAGIC.length + 1, body.length);
  header.set(new Uint8Array(await crypto.subtle.digest('SHA-256', body)), MAGIC.length + 5);
  const compressed = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return new Blob([header, compressed], { type: 'application/octet-stream' });
}

export async function decodeBackup(file: Blob) {
  if (file.size > MAX_BYTES + HEADER_SIZE + 65536) throw new Error('Файл слишком большой');
  const header = new Uint8Array(await file.slice(0, HEADER_SIZE).arrayBuffer());
  const legacy = !MAGIC.every((byte, index) => header[index] === byte);
  let data: unknown;
  if (legacy) {
    data = JSON.parse(await file.text());
    if (!isRecord(data) || (data.skyman !== 1 && data.wingman !== 1)) throw new Error('Неизвестный формат');
  } else {
    if (header.length < HEADER_SIZE || header[MAGIC.length] !== 1) throw new Error('Неизвестная версия файла');
    const size = new DataView(header.buffer).getUint32(MAGIC.length + 1);
    if (size > MAX_BYTES) throw new Error('Копия слишком большая');
    const body = await unpack(file.slice(HEADER_SIZE), size);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
    if (!hash.every((byte, index) => header[MAGIC.length + 5 + index] === byte)) throw new Error('Контрольная сумма не совпадает');
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  }
  if (!isRecord(data)) throw new Error('Некорректные настройки');
  return { data, legacy };
}
