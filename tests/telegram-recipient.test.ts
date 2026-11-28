import assert from 'node:assert/strict';
import { test } from 'node:test';
import { telegramPrivateRecipient } from '../lib/telegram-recipient.ts';

test('Telegram выбирает только указанный личный чат, даже если последним написал другой человек', () => {
  const updates = [
    { message: { from: { id: 42, username: 'Owner' }, chat: { type: 'private', id: 42 } } },
    { message: { from: { id: 42, username: 'Owner' }, chat: { type: 'group', id: -10 } } },
    { message: { from: { id: 60, username: 'Other' }, chat: { type: 'private', id: 60 } } },
  ];
  assert.equal(telegramPrivateRecipient(updates, '42')?.id, 42);
  assert.equal(telegramPrivateRecipient(updates, '@oWnEr')?.id, 42);
  assert.equal(telegramPrivateRecipient(updates, '-10'), undefined);
  assert.equal(telegramPrivateRecipient(updates, '100'), undefined);
});
