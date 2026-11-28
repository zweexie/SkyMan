import { browser } from '#imports';
import type { Account } from './storage';

export type Message =
  | { type: 'account'; account: Account }
  | { type: 'check-account' }
  | { type: 'raise-now' }
  | { type: 'refresh-sections' }
  | { type: 'reschedule' }
  | { type: 'auto-poke' }
  | { type: 'summary' }
  | { type: 'telegram-access' }
  | { type: 'telegram-consent' }
  | { type: 'telegram-revoke' }
  | { type: 'telegram-test'; token: string; chatId: string }
  | { type: 'telegram-find'; token: string; recipient: string }
  | { type: 'sound-preview'; id: string; volume: number };

export type TaskReply = { error: string | null };

export function sendMessage<T = void>(message: Message): Promise<T> {
  return browser.runtime.sendMessage(message) as Promise<T>;
}
