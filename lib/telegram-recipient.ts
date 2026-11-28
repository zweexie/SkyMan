export type TelegramUpdate = { message?: {
  from?: { id: number; username?: string };
  chat: { type: string; id: number; first_name?: string; username?: string };
} };

export function telegramPrivateRecipient(updates: TelegramUpdate[], recipient: string) {
  const expected = recipient.trim().toLowerCase();
  return [...updates].reverse().find(({ message }) => message &&
    message.chat.type === 'private' && message.from?.id === message.chat.id &&
    (String(message.from.id) === expected || (message.from.username && '@' + message.from.username.toLowerCase() === expected)))?.message?.chat;
}
