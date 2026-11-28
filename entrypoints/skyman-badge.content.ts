import '../assets/skyman-badge.css';
import { FUNPAY_ORIGIN, parseAppDataJson } from '../lib/funpay';
import { CHAT_MARKER_LIMIT, hasSkyManMarker, withSkyManMarker } from '../lib/skyman-marker';
import { offerMarkerUpdates } from '../lib/skyman-offer-marker';
import { skyManBadgesItem } from '../lib/storage';

const OFFER_ROWS = 'a.tc-item[href*="/lots/offer?id="]';
const CHAT_NAME = '.chat[data-id]:not(.chat-not-selected) .chat-header .media-user-name a[href*="/users/"]';
const PROFILE_ID = /^(?:\/(?:en|uk))?\/users\/(\d+)\/?$/;
const BADGE_TTL = 7 * 24 * 60 * 60_000;

function userIdFromUrl(raw: string | null) {
  try {
    const url = new URL(raw ?? '', FUNPAY_ORIGIN);
    return url.origin === FUNPAY_ORIGIN ? PROFILE_ID.exec(url.pathname)?.[1] : undefined;
  } catch {
    return undefined;
  }
}

function markedOffer(row: Element) {
  return hasSkyManMarker(row.querySelector('.tc-desc-text')?.textContent ?? '');
}

function hasMarkedSellerReply(profile: Document) {
  for (const reply of profile.querySelectorAll('.review-container .review-item-answer.review-compiled-reply')) {
    if (hasSkyManMarker(reply.textContent ?? '')) return true;
  }
  return false;
}

function hasMarkedMessage(chat: Element, userId: string) {
  let author: string | undefined;
  for (const item of chat.querySelectorAll('.chat-message-list .chat-msg-item')) {
    const link = item.querySelector('.chat-msg-author-link[href]');
    if (link || item.classList.contains('chat-msg-with-head')) {
      author = item.querySelector('.chat-msg-author-label') ? undefined : userIdFromUrl(link?.getAttribute('href') ?? null);
    }
    if (author === userId && hasSkyManMarker(item.querySelector('.chat-msg-text')?.textContent ?? '')) return true;
  }
  return false;
}

function prepareChatSend(form: Element | null) {
  if (!form?.closest('.chat[data-id]:not(.chat-not-selected)')) return;
  const field = form.querySelector<HTMLTextAreaElement>('textarea[name="content"]');
  if (!field || field.disabled || field.readOnly) return;
  const original = field.value;
  const marked = withSkyManMarker(original, field.maxLength >= 0 ? field.maxLength : CHAT_MARKER_LIMIT);
  if (marked === original) return;
  const start = field.selectionStart;
  const end = field.selectionEnd;
  field.value = marked;
  // FunPay reads the textarea during its send handler. Keep the untouched draft if it cancels.
  setTimeout(() => {
    if (field.value !== marked) return;
    field.value = original;
    field.setSelectionRange(start, end);
  }, 0);
}

export default defineContentScript({
  matches: ['https://funpay.com/*'],
  runAt: 'document_start',
  main() {
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const button = event.target.closest('.chat-form-btn button[type="submit"]:enabled');
      if (button) prepareChatSend(button.closest('.chat-form'));
    }, true);
    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.key !== 'Enter' || event.isComposing || event.shiftKey ||
          event.ctrlKey || event.altKey || event.metaKey) return;
      if (!(event.target instanceof HTMLTextAreaElement) || event.target.name !== 'content') return;
      const form = event.target.closest('.chat-form');
      if (!form?.querySelector('.wm-slash:not([hidden])')) prepareChatSend(form);
    }, true);
    // Capture the normal submit before FunPay serializes its editor-form fields.
    document.addEventListener('submit', (event) => {
      if (!(event.target instanceof HTMLFormElement)) return;
      if (event.target.matches('.chat-form')) prepareChatSend(event.target);
      for (const { field, value } of offerMarkerUpdates(event.target)) field.value = value;
    }, true);
    document.addEventListener('formdata', (event) => {
      if (!(event.target instanceof HTMLFormElement) || !(event instanceof FormDataEvent)) return;
      for (const { field, value } of offerMarkerUpdates(event.target)) event.formData.set(field.name, value);
    }, true);

    if (!/^(?:\/(?:en|uk))?\/(?:users|lots|chat|orders)\//.test(location.pathname)) return;

    const checkedMembers = new Set<string>();
    const checked = new Map<string, number>();
    const pending = new Set<string>();
    const icon = browser.runtime.getURL('/icons/skyman-mark.webp');
    let frame = 0;
    let saved = skyManBadgesItem.fallback;
    const useSaved = (value: typeof saved) => { saved = value; schedule(); };
    skyManBadgesItem.watch(useSaved);
    void skyManBadgesItem.getValue().then(useSaved);

    function isKnown(id: string) {
      return checkedMembers.has(id) || (saved.users[id] ?? 0) > Date.now();
    }

    function remember(id: string, chatKey?: string) {
      checkedMembers.add(id);
      const now = Date.now();
      if ((saved.users[id] ?? 0) > now + BADGE_TTL / 2 &&
          (!chatKey || (saved.chats[chatKey]?.id === id && saved.chats[chatKey]!.until > now))) return;
      const until = now + BADGE_TTL;
      // Update locally before writing so rendering the badge never queues another write.
      saved.users[id] = until;
      if (chatKey) saved.chats[chatKey] = { id, until };
      const write = async () => {
        const value = await skyManBadgesItem.getValue();
        const users = Object.entries(value.users).filter(([key, expiry]) => key !== id && expiry > now).slice(-499);
        value.users = Object.fromEntries([...users, [id, until]]);
        if (chatKey) {
          const chats = Object.entries(value.chats).filter(([key, entry]) => key !== chatKey && entry.until > now).slice(-499);
          value.chats = Object.fromEntries([...chats, [chatKey, { id, until }]]);
        }
        await skyManBadgesItem.setValue(value);
      };
      void (navigator.locks ? navigator.locks.request('skyman-badge-cache', write) : write()).catch(() => {});
    }

    function paint(name: Element, member: boolean) {
      const old = name.querySelector(':scope > .wm-skyman-badge');
      if (!member) {
        old?.remove();
        return;
      }
      if (old) return;
      const badge = document.createElement('img');
      badge.className = 'wm-skyman-badge';
      badge.src = icon;
      badge.width = badge.height = 16;
      badge.alt = 'SkyMan';
      badge.draggable = false;
      badge.title = 'Отметка SkyMan у продавца';
      name.prepend(badge);
    }

    async function checkChatProfile(id: string) {
      if (checkedMembers.has(id) || pending.size || (checked.get(id) ?? 0) > Date.now()) return;
      pending.add(id);
      checked.set(id, Date.now() + 60_000);
      try {
        const response = await fetch(`${FUNPAY_ORIGIN}/users/${id}/`, { signal: AbortSignal.timeout(8000) });
        if (!response.ok || userIdFromUrl(response.url) !== id) return;
        const profile = new DOMParser().parseFromString(await response.text(), 'text/html');
        if ([...profile.querySelectorAll(OFFER_ROWS)].some(markedOffer) || hasMarkedSellerReply(profile)) remember(id);
      } catch {
        // A failed lookup leaves the username unchanged and can be retried later.
      } finally {
        pending.delete(id);
        schedule();
      }
    }

    function render() {
      const sellers = new Map<Element, string>();
      const profileId = userIdFromUrl(location.href);
      const appData = document.body.getAttribute('data-app-data');
      const ownId = appData ? parseAppDataJson(appData)?.userId : null;
      for (const row of document.querySelectorAll<HTMLElement>(OFFER_ROWS)) {
        const seller = row.querySelector('.tc-user');
        const name = seller?.querySelector('.media-user-name');
        const rowId = row.dataset.user;
        const id = userIdFromUrl(seller?.querySelector('[data-href*="/users/"]')?.getAttribute('data-href') ?? null)
          ?? (rowId && /^\d+$/.test(rowId) ? rowId : profileId);
        if (id && !isKnown(id) && markedOffer(row)) remember(id);
        if (name) sellers.set(name, id ?? '');
      }
      for (const [name, id] of sellers) paint(name, isKnown(id));

      const profileName = profileId ? document.querySelector('.profile h1 .mr4') : null;
      if (profileName && profileId) {
        if (!isKnown(profileId) && hasMarkedSellerReply(document)) remember(profileId);
        paint(profileName, isKnown(profileId));
      }
      for (const name of document.querySelectorAll(CHAT_NAME)) {
        const id = userIdFromUrl(name.getAttribute('href'));
        const chat = name.closest<HTMLElement>('.chat');
        const node = chat?.dataset.id;
        if (id && chat && (isKnown(id) || hasMarkedMessage(chat, id))) remember(id, ownId && node ? ownId + ':' + node : undefined);
        paint(name, Boolean(id && isKnown(id)));
        if (id && !isKnown(id)) void checkChatProfile(id);
      }
      if (ownId) for (const contact of document.querySelectorAll<HTMLElement>('.contact-item[data-id]')) {
        const name = contact.querySelector('.media-user-name');
        if (!name) continue;
        const linked = userIdFromUrl(name.querySelector('a[href]')?.getAttribute('href') ?? null);
        const cached = saved.chats[ownId + ':' + contact.dataset.id];
        const id = linked ?? (cached && cached.until > Date.now() ? cached.id : undefined);
        paint(name, Boolean(id && isKnown(id)));
      }
      for (const badge of document.querySelectorAll('.chat-header .wm-skyman-badge')) {
        if (!badge.parentElement?.matches(CHAT_NAME)) badge.remove();
      }
    }

    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        render();
      });
    }

    const start = () => {
      if (!document.body) return;
      new MutationObserver(records => {
        if (records.some(record => record.type !== 'childList' || [...record.addedNodes, ...record.removedNodes]
          .some(node => !(node instanceof Element && node.classList.contains('wm-skyman-badge'))))) schedule();
      }).observe(document.body, {
        subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['href', 'data-id', 'data-href', 'data-user'],
      });
      render();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  },
});
