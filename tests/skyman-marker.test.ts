import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAT_MARKER_LIMIT, hasSkyManMarker, withSkyManMarker, SKYMAN_MARKER } from '../lib/skyman-marker.ts';
import { replyToReview, REVIEW_REPLY_MAX_LENGTH, sendChatMessage } from '../lib/fp-chat.ts';

test('SkyMan добавляет одну метку и учитывает лимит поля', () => {
  const title = 'Привет! 👍';
  const limit = title.length + SKYMAN_MARKER.length;
  assert.equal(withSkyManMarker(title, limit - 1), title);
  assert.equal(withSkyManMarker(title, -1), title);
  assert.equal(withSkyManMarker('', 100), '');
  const marked = withSkyManMarker(title, limit);
  assert.equal(marked, title + SKYMAN_MARKER);
  assert.equal(withSkyManMarker(marked, limit), marked);
  assert.equal(withSkyManMarker(marked + ' test', 100), title + ' test' + SKYMAN_MARKER);
});

test('SkyMan распознаёт свой суффикс независимо от параметров FunPay', () => {
  const title = 'Привет!';
  assert.equal(hasSkyManMarker(title + SKYMAN_MARKER), true);
  assert.equal(hasSkyManMarker(title + SKYMAN_MARKER + ', Прочее'), true);
  assert.equal(hasSkyManMarker(title + SKYMAN_MARKER + ' test, Прочее'), true);
  assert.equal(hasSkyManMarker(title + '\u2060' + SKYMAN_MARKER), false);
  assert.equal(hasSkyManMarker(title + SKYMAN_MARKER + '\u200b'), false);
  assert.equal(hasSkyManMarker(title + '\u200b\u200b\u200b'), false);
});

test('Ответ продавца отправляется с меткой только при наличии места', async (t) => {
  const texts: (string | null)[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = options.body as URLSearchParams;
    assert.equal(body.get('rating'), '');
    texts.push(body.get('text'));
    return new Response(null, { status: 200 });
  });
  const full = 'а'.repeat(REVIEW_REPLY_MAX_LENGTH);
  await replyToReview('test', 42, 'ABC123', 'Спасибо!');
  await replyToReview('test', 42, 'ABC123', full);
  assert.deepEqual(texts, ['Спасибо!' + SKYMAN_MARKER, full]);
});

test('Автоответ в чате отправляет метку в обычном запросе FunPay', async (t) => {
  const texts: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const body = options.body as URLSearchParams;
    const request = JSON.parse(body.get('request')!);
    assert.equal(request.action, 'chat_message');
    texts.push(request.data.content);
    return Response.json({ response: {} });
  });
  const full = 'а'.repeat(CHAT_MARKER_LIMIT);
  assert.equal(await sendChatMessage('test', '42', 'Привет!'), null);
  assert.equal(await sendChatMessage('test', '42', full), null);
  assert.deepEqual(texts, ['Привет!' + SKYMAN_MARKER, full]);
});
