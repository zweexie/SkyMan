import { featuresItem, type FeatureSettings } from '../lib/features';
import { setIcon } from '../lib/icons';
import '../assets/tools.css';
import { parseAppDataJson } from '../lib/funpay';
import { readAll } from '../lib/history';
import { FIND_KEY } from '../lib/chat-search';
import { domReady, whenParsed } from '../lib/dom-ready';
import { deliveredItem, templateControlsItem, templatesItem, blacklistItem, type BlacklistEntry } from '../lib/storage';
import { canTranslate, languageName, translate, TranslateError } from '../lib/translate';
import { changeSiteAppearance } from '../lib/site-transition';

const CHECK_ICON = 'check';

const COPY_ICON = 'copy';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function flash(node: HTMLElement, label: string, done: string) {
  node.classList.add('wm-done');
  node.setAttribute('aria-label', done);
  node.title = done;
  setIcon(node, CHECK_ICON);
  setTimeout(() => {
    node.classList.remove('wm-done');
    node.setAttribute('aria-label', label);
    node.title = label;
    setIcon(node, COPY_ICON);
  }, 1500);
}

function addCopyAll() {
  for (const list of document.querySelectorAll<HTMLElement>('ul.order-secrets-list')) {
    const values = [...list.querySelectorAll<HTMLElement>('a.btn-copy[data-copy]')].map((node) => node.dataset.copy ?? '');
    if (values.length < 2 || list.nextElementSibling?.classList.contains('wm-copy-all')) {
      continue;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-default wm-copy-all';
    button.textContent = `Скопировать всё (${values.length})`;
    button.addEventListener('click', async () => {
      if (await copyText(values.join('\n'))) {
        const text = button.textContent;
        button.textContent = 'Скопировано';
        setTimeout(() => (button.textContent = text), 1500);
      }
    });
    list.after(button);
  }
}

function addOrderIdCopy() {
  const order = /\/orders\/([A-Z0-9]{6,12})\/?$/i.exec(location.pathname)?.[1];
  const heading = order && document.querySelector('h1.page-header-params, h1.page-header');
  if (order && heading && !heading.querySelector('.wm-copy-id')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wm-copy-id wm-copy-order-header';
    const label = `Скопировать номер ${order}`;
    button.setAttribute('aria-label', label);
    button.title = label;
    setIcon(button, COPY_ICON);
    button.addEventListener('click', async () => {
      if (await copyText(order)) flash(button, label, 'Скопировано');
    });
    const text = [...heading.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent?.includes(order));
    if (text) (text as Text).after(button);
    else heading.append(button);
  }
  for (const cell of document.querySelectorAll<HTMLElement>('.tc-item .tc-order')) {
    if (cell.querySelector('.wm-copy-id')) {
      continue;
    }
    const id = (cell.textContent ?? '').trim().replace(/^#/, '');
    if (!/^[A-Z0-9]{6,}$/i.test(id)) {
      continue;
    }
    const label = `Скопировать номер ${id}`;
    const button = document.createElement('span');
    button.className = 'wm-copy-id';
    button.setAttribute('role', 'button');
    button.tabIndex = 0;
    button.setAttribute('aria-label', label);
    button.title = label;
    setIcon(button, COPY_ICON);
    const copy = async (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      if (await copyText(id)) {
        flash(button, label, 'Скопировано');
      }
    };
    button.addEventListener('click', copy);
    button.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        copy(event);
      }
    });
    cell.append(button);
  }
}

function markFinanceSigns() {
  for (const cell of document.querySelectorAll<HTMLElement>('.tc-finance .tc-price')) {
    const text = (cell.textContent ?? '').trim();
    cell.classList.toggle('wm-income', text.startsWith('+'));
    cell.classList.toggle('wm-outcome', /^[-−–]/.test(text));
  }
}

let templates: string[] = [];
let templateToolsEnabled = false;
let templateControls = templateControlsItem.fallback;
let selectedChat = '';

function activeChat(field: HTMLTextAreaElement) {
  const chat = field.closest<HTMLElement>('.chat[data-id]:not(.chat-not-selected)');
  return chat?.dataset.id && field.isConnected && !field.disabled && !field.readOnly && field.getClientRects().length
    ? chat : null;
}

function counterpart(field: HTMLTextAreaElement): { id: string; name: string } {
  const scope = field.closest('.chat') ?? document;
  const link = scope.querySelector<HTMLAnchorElement>('.chat-header .media-user-name a');
  return { id: link?.getAttribute('href')?.match(/\/users\/(\d+)/)?.[1] ?? '', name: link?.textContent?.trim() ?? '' };
}

async function lastOrder(buyerId: string): Promise<string> {
  const fromPage = location.pathname.match(/\/orders\/([A-Z0-9]{6,12})\/?$/i)?.[1];
  if (fromPage) {
    return fromPage;
  }
  const raw = document.body.getAttribute('data-app-data');
  const userId = Number(raw ? parseAppDataJson(raw)?.userId ?? 0 : 0);
  if (!userId || !buyerId) {
    return '';
  }
  const sales = (await readAll(userId, 'sales').catch(() => [])).filter((sale) => sale.buyerId === buyerId).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return (sales.find((sale) => sale.status === 'paid') ?? sales[0])?.id ?? '';
}

async function fillVariables(field: HTMLTextAreaElement, text: string): Promise<string> {
  const who = counterpart(field);
  let result = text.replace(/\{buyer\}/g, who.name).replace(/\{myname\}/g, document.querySelector('.user-link-name')?.textContent?.trim() ?? '');
  if (result.includes('{order}')) {
    const order = await lastOrder(who.id);
    result = result.replace(/\{order\}/g, order ? `#${order}` : '');
  }
  return result.replace(/\s+([!?.,])/g, '$1').replace(/[ \t]{2,}/g, ' ');
}

async function insertTemplate(field: HTMLTextAreaElement, template: string, replaceSlash = false, send = false) {
  const chat = activeChat(field);
  if (!chat) return;
  const id = chat.dataset.id;
  const original = field.value;
  const text = await fillVariables(field, template);
  if (activeChat(field)?.dataset.id !== id || !templateToolsEnabled || !text.trim()) return;
  const submit = send && !original.trim() && field.value === original
    ? chat.querySelector<HTMLButtonElement>('.chat-form-btn button[type="submit"]') : null;
  const base = replaceSlash ? field.value.replace(/(^|\n)\/[^\n]*$/, '$1') : field.value;
  field.value = base.trim() ? `${base.trimEnd()} ${text}` : text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  if (submit?.isConnected && !submit.disabled && activeChat(field)?.dataset.id === id && field.value === text) {
    submit.click();
    return;
  }
  field.focus({ preventScroll: true });
  field.setSelectionRange(field.value.length, field.value.length);
}

function pinLatest(list: HTMLElement, chat: HTMLElement, id: string) {
  const scroll = () => {
    if (list.isConnected && chat.dataset.id === id) list.scrollTop = list.scrollHeight;
  };
  scroll();
  requestAnimationFrame(scroll);
}

function hasChatSearchTarget(id: string) {
  try {
    const target = JSON.parse(sessionStorage.getItem(FIND_KEY) ?? 'null');
    return target?.node === id && Date.now() - target.at < 60_000;
  } catch {
    return false;
  }
}

function renderTemplates() {
  const kept = new Set<HTMLElement>();
  for (const field of document.querySelectorAll<HTMLTextAreaElement>('.chat-form textarea, .chat-form-input textarea[name="content"]')) {
    const chat = activeChat(field);
    const holder = field.closest('.chat-form');
    if (!chat || !holder) continue;
    bindTemplateKeys(field);
    const id = chat.dataset.id!;
    const list = chat.querySelector<HTMLElement>('.chat-message-list:not(.hidden)');
    const fresh = selectedChat !== id;
    const jump = list && !hasChatSearchTarget(id) && !list.querySelector('.wm-find-hit') &&
      (fresh || list.scrollHeight - list.clientHeight - list.scrollTop < 36);
    if (list && fresh && list.querySelector('.chat-msg-item')) {
      selectedChat = id;
      if (jump) pinLatest(list, chat, id);
    }
    const sidebar = templateControls.placement === 'sidebar'
      ? chat.closest('.chat-full')?.querySelector<HTMLElement>('.chat-detail-list') : null;
    const destination = sidebar?.getClientRects().length && sidebar.clientWidth >= 160 ? sidebar : null;
    let row = destination?.querySelector<HTMLElement>(':scope > .wm-chat-tools')
      ?? (holder.previousElementSibling?.classList.contains('wm-chat-tools') ? holder.previousElementSibling as HTMLElement : null);
    const lang = chat.dataset.wmLang || 'en';
    const key = JSON.stringify([id, templates, lang, templateControls.send, Boolean(destination)]);
    if (row) kept.add(row);
    if (row?.dataset.key === key) {
      continue;
    }
    row?.remove();
    if (!templates.length && !canTranslate()) {
      continue;
    }
    row = document.createElement('div');
    row.className = 'wm-chat-tools' + (destination ? ' wm-chat-tools--sidebar param-item' : ' wm-chat-tools--composer');
    row.dataset.key = key;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Шаблоны ответов');
    const controls = document.createElement('div');
    controls.className = 'wm-chat-tools-actions';
    if (templates.length) {
      const mode = document.createElement('button');
      mode.type = 'button';
      mode.className = 'wm-template wm-template-mode';
      mode.textContent = templateControls.send ? 'Сразу отправлять' : 'Только вставлять';
      mode.title = 'Сменить действие кнопок шаблонов';
      mode.setAttribute('aria-pressed', String(templateControls.send));
      mode.addEventListener('click', () => void templateControlsItem.setValue({ ...templateControls, send: !templateControls.send }));
      controls.append(mode);
    }
    if (canTranslate()) controls.append(replyButton(field, lang));
    const chips = document.createElement('div');
    chips.className = 'wm-chat-tools-chips';
    templates.forEach((text, index) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'wm-template';
      chip.textContent = text;
      chip.title = index < 9 ? `${text}\nAlt+${index + 1}` : text;
      chip.addEventListener('click', () => insertTemplate(field, text, false, templateControls.send));
      chips.append(chip);
    });
    if (destination) row.append(Object.assign(document.createElement('h5'), { textContent: 'Шаблоны ответов' }));
    if (templates.length) row.append(chips);
    row.append(controls);
    if (destination) destination.append(row);
    else holder.before(row);
    kept.add(row);
    if (jump) pinLatest(list, chat, id);
  }
  if (!document.querySelector('.chat[data-id]:not(.chat-not-selected)')) selectedChat = '';
  for (const row of document.querySelectorAll<HTMLElement>('.wm-chat-tools')) {
    if (!kept.has(row)) row.remove();
  }
}

function replyButton(field: HTMLTextAreaElement, target: string): HTMLButtonElement {
  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'wm-template wm-template-en';
  const idle = 'Перевести черновик';
  action.textContent = idle;
  action.title = `Язык перевода: ${languageName(target)}`;
  let original = '';
  let translated = '';
  action.addEventListener('click', async () => {
    const id = activeChat(field)?.dataset.id;
    if (!id) return;
    if (translated && field.value === translated) {
      field.value = original;
      translated = '';
      action.textContent = idle;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.focus({ preventScroll: true });
      return;
    }
    const text = field.value.trim();
    if (!text) {
      field.focus({ preventScroll: true });
      return;
    }
    action.disabled = true;
    action.textContent = 'Перевожу…';
    const onProgress = (percent: number) => (action.textContent = `Скачиваю переводчик ${percent}%`);
    try {
      original = field.value;
      try {
        translated = await translate(text, target, { onProgress });
      } catch (error) {
        if (target === 'en' || !(error instanceof TranslateError) || error.needsClick) {
          throw error;
        }
        translated = await translate(text, 'en', { onProgress });
      }
      if (activeChat(field)?.dataset.id !== id || field.value !== original) {
        translated = '';
        action.textContent = idle;
        return;
      }
      field.value = translated;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      action.textContent = 'Вернуть текст';
    } catch (error) {
      action.textContent = error instanceof Error ? error.message : 'Не удалось перевести';
      setTimeout(() => (action.textContent = idle), 3000);
    } finally {
      action.disabled = false;
      if (activeChat(field)?.dataset.id === id) field.focus({ preventScroll: true });
    }
  });
  return action;
}

function bindTemplateKeys(field: HTMLTextAreaElement) {
  if (field.dataset.wmKeys) {
    return;
  }
  field.dataset.wmKeys = '1';
  const menu = document.createElement('ul');
  menu.className = 'wm-slash';
  menu.hidden = true;
  let active = 0;
  let shown: string[] = [];
  const holder = field.closest('.chat-form-input') ?? field.parentElement!;
  holder.classList.add('wm-slash-host');
  holder.append(menu);
  const close = () => {
    menu.hidden = true;
    shown = [];
  };
  const render = () => {
    const match = field.value.match(/(?:^|\n)\/([^\n]*)$/);
    if (!templateToolsEnabled || !activeChat(field) || !match || !templates.length) {
      close();
      return;
    }
    const query = match[1]!.toLowerCase();
    shown = templates.filter((text) => text.toLowerCase().includes(query)).slice(0, 8);
    if (!shown.length) {
      close();
      return;
    }
    active = Math.min(active, shown.length - 1);
    menu.replaceChildren(
      ...shown.map((text, index) => {
        const item = document.createElement('li');
        item.className = index === active ? 'wm-slash-item wm-slash-active' : 'wm-slash-item';
        item.textContent = text;
        item.addEventListener('mousedown', (event) => {
          event.preventDefault();
          insertTemplate(field, text, true);
          close();
        });
        return item;
      }),
    );
    menu.hidden = false;
  };
  field.addEventListener('input', () => {
    active = 0;
    render();
  });
  field.addEventListener('blur', () => setTimeout(close, 100));
  field.addEventListener(
    'keydown',
    (event) => {
      if (!templateToolsEnabled || !activeChat(field)) return;
      if (event.altKey && !event.ctrlKey && /^Digit[1-9]$/.test(event.code)) {
        const text = templates[Number(event.code.slice(5)) - 1];
        if (text) {
          event.preventDefault();
          insertTemplate(field, text);
        }
        return;
      }
      if (menu.hidden) {
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        active = (active + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
        render();
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        event.stopImmediatePropagation();
        insertTemplate(field, shown[active]!, true);
        close();
      } else if (event.key === 'Escape') {
        close();
      }
    },
    true,
  );
}

let rememberedOrder = '';

let blacklist: Record<string, BlacklistEntry> = {};

async function rememberDelivered() {
  const orderId = location.pathname.match(/\/orders\/([A-Z0-9]{6,12})\/?$/)?.[1];
  if (!orderId || rememberedOrder === orderId) {
    return;
  }
  const items = [...document.querySelectorAll<HTMLElement>('ul.order-secrets-list a.btn-copy[data-copy], ul.order-secrets-list li')]
    .map((node) => (node.dataset.copy ?? node.textContent ?? '').trim())
    .filter((value, index, all) => value && all.indexOf(value) === index)
    .slice(0, 50);
  if (!items.length) {
    return;
  }
  rememberedOrder = orderId;
  const buyer = [...document.querySelectorAll<HTMLElement>('.param-item')].find((item) => /Покупатель|Buyer|Покупець/.test(item.querySelector('h5')?.textContent ?? ''))?.querySelector('a')?.textContent?.trim() ?? '';
  const all = { ...(await deliveredItem.getValue()) };
  all[orderId] = { buyer, items, at: Date.now() };
  const keys = Object.keys(all).sort((a, b) => all[b]!.at - all[a]!.at);
  for (const key of keys.slice(3000)) {
    delete all[key];
  }
  await deliveredItem.setValue(all);
}

function markBlacklisted() {
  const param = [...document.querySelectorAll<HTMLElement>('.param-item')].find((item) => /Покупатель|Buyer|Покупець/.test(item.querySelector('h5')?.textContent ?? ''));
  const person = param?.querySelector('a') ?? document.querySelector('.chat-header .media-user-name a');
  const buyerId = person?.getAttribute('href')?.match(/\/users\/(\d+)\//)?.[1] ?? '';
  const entry = blacklist[buyerId];
  const banner = document.querySelector<HTMLElement>('.wm-black-banner');
  if (!entry) {
    banner?.remove();
    return;
  }
  if (banner) {
    return;
  }
  const box = document.createElement('div');
  box.className = 'wm-black-banner';
  box.textContent = `${param ? 'Покупатель' : 'Собеседник'} в чёрном списке с ${new Date(entry.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}`;
  document.querySelector('.page-header, h1')?.after(box);
}

function run(features: FeatureSettings) {
  if (features.sellerOrders) {
    rememberDelivered();
    if (/\/orders\/[A-Z0-9]{6,12}\/?$/.test(location.pathname)) markBlacklisted();
  }
  if (features.sellerTemplates) renderTemplates();
  if (features.sellerCopy) { addCopyAll(); addOrderIdCopy(); }
  if (features.sellerFinance) markFinanceSigns();
}

export default defineContentScript({
  matches: ['https://funpay.com/*'],
  runAt: 'document_start',
  async main() {
    const features = await featuresItem.getValue();
    templateToolsEnabled = Boolean(features.sellerTemplates);
    featuresItem.watch((value) => {
      const enabled = Boolean(value.sellerTemplates);
      if (templateToolsEnabled === enabled) return;
      templateToolsEnabled = enabled;
      features.sellerTemplates = enabled;
      if (!document.querySelector('.chat-form textarea, .wm-chat-tools')) return;
      void changeSiteAppearance(() => {
        if (enabled !== templateToolsEnabled) return;
        if (enabled) renderTemplates();
        else {
          document.querySelectorAll('.wm-chat-tools').forEach((row) => row.remove());
          document.querySelectorAll<HTMLElement>('.wm-slash').forEach((menu) => { menu.hidden = true; });
        }
      });
    });
    const isChat = /\/(?:chat|orders)\//.test(location.pathname);
    if (!isChat && !features.sellerOrders && !features.sellerTemplates && !features.sellerCopy && !features.sellerFinance) return;
    [templates, templateControls, blacklist] = await Promise.all([
      templatesItem.getValue(), templateControlsItem.getValue(), blacklistItem.getValue(),
    ]);
    if (templateToolsEnabled) whenParsed('.chat-form textarea[name="content"]', renderTemplates);
    await domReady();
    templateControlsItem.watch((value) => {
      templateControls = value;
      if (templateToolsEnabled) renderTemplates();
    });
    blacklistItem.watch((value) => {
      blacklist = value;
      run(features);
    });
    templatesItem.watch((value) => {
      templates = value;
      if (features.sellerTemplates) renderTemplates();
    });
    run(features);
    let pending = 0;
    const schedule = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => run(features));
    };
    window.addEventListener('resize', schedule);
    new MutationObserver(records => {
      if (records.some(record => record.type === 'childList' || (record.target instanceof HTMLElement &&
        record.target.matches('.chat, .chat-message-list, .chat-detail, .chat-form textarea')))) schedule();
    }).observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-wm-lang', 'data-id', 'class', 'disabled', 'readonly'],
    });
  },
});
