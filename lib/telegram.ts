import { hasTelegramAccess } from './telegram-access';
import { telegramPrivateRecipient, type TelegramUpdate } from './telegram-recipient';

const API = 'https://api.telegram.org';

const NO_ACCESS = 'Разрешите отправку в Telegram в настройках уведомлений';

export async function sendTelegram(token: string, chatId: string, text: string, silent = false): Promise<string | null> {
  if (!(await hasTelegramAccess())) {
    return NO_ACCESS;
  }
  try {
    const response = await fetch(`${API}/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_notification: silent, disable_web_page_preview: true }),
    });
    const data = (await response.json()) as { ok: boolean; description?: string };
    return data.ok ? null : data.description ?? `Telegram ответил ${response.status}`;
  } catch {
    return 'Telegram недоступен';
  }
}

export async function findTelegramChat(token: string, recipient: string): Promise<{ chatId: string; name: string } | { error: string }> {
  const expected = recipient.trim().toLowerCase();
  if (!/^(?:\d{1,16}|@[a-z0-9_]{5,32})$/.test(expected)) return { error: 'Укажите свой числовой Telegram ID или @username' };
  if (!(await hasTelegramAccess())) {
    return { error: NO_ACCESS };
  }
  try {
    const response = await fetch(`${API}/bot${encodeURIComponent(token)}/getUpdates`);
    const data = (await response.json()) as { ok: boolean; description?: string; result?: TelegramUpdate[] };
    if (!data.ok) {
      return { error: data.description ?? 'Неверный токен' };
    }
    const chat = telegramPrivateRecipient(data.result ?? [], expected);
    if (!chat) {
      return { error: 'Чат с этим аккаунтом не найден. Напишите боту /start в личном чате и повторите поиск.' };
    }
    return { chatId: String(chat.id), name: chat.username ?? chat.first_name ?? String(chat.id) };
  } catch {
    return { error: 'Telegram недоступен' };
  }
}
