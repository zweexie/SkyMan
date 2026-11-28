import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readLocalizedImport } from '../lib/offer-import.ts';

test('импорт сообщения после оплаты учитывает выбор языка и сохраняет пустые поля назначения', () => {
  const source = new FormData();
  source.set('fields[payment_msg][ru]', 'Спасибо за покупку!');
  source.set('fields[payment_msg][en]', 'Thank you!');
  const ruOnly = new Set(['payment_msg']);
  const both = new Set(['payment_msg', 'en']);
  assert.deepEqual(readLocalizedImport(source, 'fields[payment_msg][ru]', ruOnly), {
    group: 'payment_msg', locale: 'ru', value: 'Спасибо за покупку!',
  });
  assert.equal(readLocalizedImport(source, 'fields[payment_msg][en]', ruOnly), null);
  assert.deepEqual(readLocalizedImport(source, 'fields[payment_msg][en]', both), {
    group: 'payment_msg', locale: 'en', value: 'Thank you!',
  });
  assert.equal(readLocalizedImport(source, 'fields[payment_msg][ru]', new Set(['summary'])), null);
  source.set('fields[payment_msg][en]', '  ');
  assert.equal(readLocalizedImport(source, 'fields[payment_msg][en]', both)?.value, null);
  source.delete('fields[payment_msg][ru]');
  assert.equal(readLocalizedImport(source, 'fields[payment_msg][ru]', both)?.value, null);
});
