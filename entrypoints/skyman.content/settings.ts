import { validThemeSchedule, type ThemeSchedule } from '../../lib/theme-schedule';
import { styledSelect } from './select';
import { exportBackup, prepareBackup } from '../../lib/backup';
import { applyCosmetics, colorToHsl, cosmetics, DEFAULT_COSMETICS, hslToColor, validColor, type Cosmetics } from '../../lib/cosmetics';
import { applyPrivacyStyle, PRIVATE_AUDIENCES, PRIVATE_AVATAR_MODES, PRIVATE_TEXT_MODES, privacyStyle, type PrivacyStyle } from '../../lib/privacy-style';
import { el, formatIn, formatWhen, link } from '../../lib/format';
import { FUNPAY_ORIGIN, parseProfileName } from '../../lib/funpay';
import { confirmAction } from '../../lib/confirm';
import { iconUrl, setIcon, TOOL_ICONS } from '../../lib/icons';
import { FEATURE_OPTIONS, featuresItem, type FeatureId, type FeatureSettings } from '../../lib/features';
import { applySiteRadius, isLightTheme, SITE_RADIUS_MAX, SITE_RADIUS_MIN, siteRadius, THEMES, type ThemeId } from '../../lib/look';
import { applyMenuTheme, MENU_THEMES, type MenuThemeId } from '../../lib/menu-theme';
import { canTranslate } from '../../lib/translate';
import { mountAutoPanel } from './auto-panel';
import { mountLotsPanel } from './lots-panel';
import { mountFlight } from './flight';
import { mountMenuSounds } from './menu-sounds';
import { sendMessage, type TaskReply } from '../../lib/messages';
import { noteText, whenText } from '../../lib/section-view';
import {
  accountItem,
  autoRaiseItem,
  blacklistItem,
  cosmeticsItem,
  excludedItem,
  lastErrorItem,
  raiseFailureItem,
  menuChecksItem,
  menuTabItem,
  siteScrollbarsItem,
  siteRadiusItem,
  noteNamesItem,
  notesItem,
  privacyItem,
  privacyStyleItem,
  quickBarItem,
  refreshItem,
  runningItem,
  sectionsItem,
  templateControlsItem,
  templatesItem,
  themeItem,
  themeScheduleItem,
  menuThemeItem,
  translateAutoItem,
  type Account,
  type SectionState,
} from '../../lib/storage';

const TABS = [
  { id: 'raise', name: 'Поднятие' },
  { id: 'lots', name: 'Лоты' },
  { id: 'templates', name: 'Шаблоны' },
  { id: 'features', name: 'Функции' },
  { id: 'auto', name: 'Автоответы' },
  { id: 'notify', name: 'Уведомления' },
  { id: 'notes', name: 'Покупатели' },
  { id: 'look', name: 'Оформление' },
  { id: 'cosmetics', name: 'Косметика' },
  { id: 'about', name: 'Расширение' },
  { id: 'flight', name: 'Полёт' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const MAX_TEMPLATES = 12;

function button(className: string, text: string): HTMLButtonElement {
  const node = el('button', className, text);
  node.type = 'button';
  return node;
}

function iconButton(icon: string, label: string, className = ''): HTMLButtonElement {
  const node = button(`wm-icon-btn ${className}`.trim(), '');
  setIcon(node, icon);
  node.setAttribute('aria-label', label);
  node.title = label;
  return node;
}

function makeSwitch(label: string): HTMLButtonElement {
  const node = button('wm-switch', '');
  node.setAttribute('role', 'switch');
  node.setAttribute('aria-label', label);
  node.append(el('span', 'wm-knob'));
  node.addEventListener('click', () => (node.dataset.live = ''));
  return node;
}

function settingRow(label: string, hint: string, control: HTMLElement): HTMLElement {
  const row = el('div', 'wm-setting');
  const text = el('div', 'wm-setting-text');
  text.append(el('span', 'wm-setting-label', label), el('span', 'wm-setting-hint', hint));
  row.append(text, control);
  return row;
}

function more(label: string, open = false, onToggle?: (open: boolean) => void): { root: HTMLDetailsElement; body: HTMLElement } {
  const root = el('details', 'wm-more');
  root.open = open;
  root.addEventListener('click', () => root.classList.add('wm-touched'));
  const summary = el('summary', 'wm-more-summary');
  const caret = el('span', 'wm-more-caret');
  setIcon(caret, TOOL_ICONS.caret);
  summary.append(caret, el('span', 'wm-more-label', label));
  const body = el('div', 'wm-more-body');
  root.append(summary, body);
  let animation: Animation | undefined;
  let expanded = open;
  root.dataset.expanded = String(open);
  summary.addEventListener('click', (event) => {
    event.preventDefault();
    const previous = root.open ? body.getBoundingClientRect().height : 0;
    expanded = !expanded;
    root.dataset.expanded = String(expanded);
    animation?.cancel();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.open = expanded;
      return;
    }
    root.open = true;
    const natural = body.getBoundingClientRect().height;
    const full = { height: natural + 'px', paddingBlockStart: '4px', paddingBlockEnd: '8px', opacity: 1, overflow: 'hidden' };
    const closed = { height: '0px', paddingBlockStart: '0px', paddingBlockEnd: '0px', opacity: 0, overflow: 'hidden' };
    const from = previous ? { ...full, height: previous + 'px', opacity: Math.min(1, previous / Math.max(1, natural)) } : closed;
    animation = body.animate([from, expanded ? full : closed], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
    animation.onfinish = () => {
      if (!expanded) root.open = false;
      animation = undefined;
    };
  });
  if (onToggle) {
    root.addEventListener('toggle', () => onToggle(root.open));
  }
  return { root, body };
}

function flip(root: HTMLElement, change: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  const before = new Map<string | undefined, DOMRect>(
    [...root.querySelectorAll<HTMLElement>('[data-key]')].filter((node) => node.getClientRects().length).map((node) => [node.dataset.key, node.getBoundingClientRect()]),
  );
  change();
  const shifts = new Map<Element, [number, number]>();
  for (const node of root.querySelectorAll<HTMLElement>('[data-key]')) {
    const old = before.get(node.dataset.key);
    if (!old) {
      node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
      continue;
    }
    const now = node.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    shifts.set(node, [dx, dy]);
    const parent = node.parentElement?.closest('[data-key]');
    const [px, py] = (parent && shifts.get(parent)) || [0, 0];
    if (Math.abs(dx - px) > 1 || Math.abs(dy - py) > 1) {
      node.animate([{ transform: `translate(${dx - px}px, ${dy - py}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    }
  }
}

function fade(node: HTMLElement, duration: number, done: () => void) {
  if (node.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    done();
    return;
  }
  const animation = node.animate([{ opacity: 0 }], { duration, easing: 'ease-in', fill: 'forwards' });
  animation.onfinish = () => {
    done();
    animation.cancel();
  };
}

function group(title: string, ...children: HTMLElement[]): HTMLElement {
  const root = el('section', 'wm-group');
  root.dataset.key = `group:${title}`;
  root.append(el('h3', 'wm-group-title', title), ...children);
  return root;
}

function autoGrow(field: HTMLTextAreaElement) {
  const fit = () => {
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight + 2}px`;
  };
  field.addEventListener('input', fit);
  let width = 0;
  new ResizeObserver(() => {
    if (field.offsetWidth && field.offsetWidth !== width) {
      width = field.offsetWidth;
      fit();
    }
  }).observe(field);
}

function textArea(value: string, label: string, placeholder: string, max: number): HTMLTextAreaElement {
  const field = el('textarea', 'wm-input wm-area');
  field.rows = 1;
  field.value = value;
  field.maxLength = max;
  field.placeholder = placeholder;
  field.setAttribute('aria-label', label);
  autoGrow(field);
  return field;
}

export function mountSettings(container: HTMLElement, themeSurface = container) {
  const version = browser.runtime.getManifest().version;
  const state = {
    account: null as Account | null,
    checking: false,
    autoRaise: false,
    running: false,
    lastError: null as string | null,
    sections: [] as SectionState[],
    excluded: new Set<string>(),
    theme: 'default' as ThemeId,
    menuTheme: 'default' as MenuThemeId,
    refresh: false,
    privacy: false,
    privateStyle: privacyStyle(),
    quickBar: false,
    templates: [] as string[],
    notes: {} as Record<string, string>,
    noteNames: {} as Record<string, string>,
  };

  const page = el('div', 'wm');
  page.style.setProperty('--check-symbol', iconUrl('check'));
  const head = el('header', 'wm-head');
  const brand = el('div', 'wm-brand');
  const logo = el('span', 'wm-logo');
  const logoLight = el('img', 'wm-logo-image');
  const logoDark = el('img', 'wm-logo-image wm-logo-dark');
  logoLight.src = browser.runtime.getURL('/brand/skyman-light.webp');
  logoDark.src = browser.runtime.getURL('/brand/skyman-dark.webp');
  logoLight.alt = 'SkyMan';
  logoDark.alt = '';
  logoLight.draggable = false;
  logoDark.draggable = false;
  logo.append(logoLight, logoDark);
  const funpayLogo = el('span', 'wm-funpay-logo');
  const funpayLight = el('img', 'wm-funpay-image');
  const funpayDark = el('img', 'wm-funpay-image wm-funpay-dark');
  funpayLight.src = browser.runtime.getURL('/icons/funpay.svg');
  funpayDark.src = browser.runtime.getURL('/icons/funpay-dark.svg');
  funpayLight.alt = 'FunPay';
  funpayDark.alt = '';
  funpayLight.draggable = false;
  funpayDark.draggable = false;
  funpayLogo.append(funpayLight, funpayDark);
  brand.append(logo, el('span', 'wm-for', 'для'), funpayLogo);
  const accountLine = el('div', 'wm-account');
  head.append(brand, accountLine);

  const body = el('div', 'wm-body');
  const nav = el('nav', 'wm-nav');
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', 'Разделы настроек');
  const main = el('div', 'wm-main');
  body.append(nav, main);
  page.append(head, body);
  container.append(page);

  const tabs = new Map<TabId, { tab: HTMLAnchorElement; aside: HTMLElement; panel: HTMLElement }>();
  for (const { id, name } of TABS) {
    const tab = el('a', 'wm-tab');
    tab.href = `#${id}`;
    tab.id = `wm-tab-${id}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `wm-panel-${id}`);
    const aside = el('span', 'wm-tab-aside');
    setIcon(tab, 'tab-' + id);
    tab.append(el('span', 'wm-tab-name', name), aside);
    tab.addEventListener('click', (event) => {
      event.preventDefault();
      transitionTab(id);
    });
    tab.addEventListener('keydown', (event) => {
      const order = TABS.map((item) => item.id);
      const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
      if (!step) {
        return;
      }
      event.preventDefault();
      const next = order[(order.indexOf(id) + step + order.length) % order.length]!;
      transitionTab(next);
      tabs.get(next)?.tab.focus({ preventScroll: true });
    });
    nav.append(tab);
    const panel = el('section', 'wm-panel');
    panel.id = `wm-panel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    main.append(panel);
    tabs.set(id, { tab, aside, panel });
  }

  mountFlight(tabs.get('flight')!.panel);

  function currentTab(): TabId {
    return activeTab;
  }

  function openTab(id: TabId, push: boolean) {
    if (push && activeTab !== id) container.scrollTo({ top: 0, behavior: 'instant' });
    activeTab = id;
    body.classList.toggle('wm-body-flight', id === 'flight');
    if (push) void menuTabItem.setValue(id);
    if (id === 'notes') {
      loadMissingNames();
    }
    for (const [key, { tab, panel }] of tabs) {
      const active = key === id;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.title = id === 'flight' ? tab.querySelector('.wm-tab-name')?.textContent ?? '' : '';
      panel.hidden = !active;
      panel.classList.toggle('wm-touched', push && active);
    }
    const active = tabs.get(id)!.tab;
    if (nav.scrollWidth > nav.clientWidth) {
      const left = active.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
      if (left < nav.scrollLeft || left + active.offsetWidth > nav.scrollLeft + nav.clientWidth) {
        nav.scrollLeft = left - 16;
      }
    }
  }

  let activeTab: TabId = 'raise';
  let scrollSequence = 0;

  function transitionTab(id: TabId) {
    scrollSequence += 1;
    if (id === activeTab) return;
    if (!container.scrollTop || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      openTab(id, true);
      return;
    }
    const start = container.scrollTop;
    const began = performance.now();
    const token = ++scrollSequence;
    const step = (now: number) => {
      if (token !== scrollSequence) return;
      const progress = Math.min(1, (now - began) / 185);
      container.scrollTop = start * (1 - progress) ** 3;
      if (progress < 1) { requestAnimationFrame(step); return; }
      container.scrollTop = 0;
      openTab(id, true);
    };
    requestAnimationFrame(step);
  }

  const raisePanel = tabs.get('raise')!.panel;
  const signedOut = el('div', 'wm-signed-out');
  signedOut.append(el('p', 'wm-lead', 'Поднятие работает после входа на FunPay'), link('wm-btn wm-primary', 'Войти', `${FUNPAY_ORIGIN}/account/login`));
  const hero = el('div', 'wm-hero');
  const heroMain = el('div', 'wm-hero-main');
  const autoSwitch = makeSwitch('Автоподнятие');
  const heroText = el('div', 'wm-hero-text');
  let raiseFailure: Awaited<ReturnType<typeof raiseFailureItem.getValue>> = null;
  let refreshingSections = false;
  const autoStatus = el('p', 'wm-hero-status');
  heroText.append(el('span', 'wm-hero-label', 'Автоподнятие'), autoStatus);
  heroMain.append(autoSwitch, heroText);
  const raiseButton = button('wm-btn wm-secondary', 'Поднять сейчас');
  hero.append(heroMain, raiseButton);
  const failureCard = el('div', 'wm-raise-failure');
  failureCard.hidden = true;
  const failureDetails = el('p', 'wm-hint');
  failureDetails.setAttribute('role', 'status');
  const dismissFailure = button('wm-btn wm-secondary', 'ОК');
  dismissFailure.addEventListener('click', () => lastErrorItem.setValue(null));
  failureCard.append(failureDetails, dismissFailure);
  heroText.append(failureCard);

  const sectionsHead = el('div', 'wm-panel-head');
  sectionsHead.classList.add('wm-sections-head');
  const allCheck = el('input', 'wm-check');
  allCheck.type = 'checkbox';
  allCheck.setAttribute('aria-label', 'Выбрать все разделы');
  const counter = el('span', 'wm-counter wm-push');
  const refreshButton = iconButton(TOOL_ICONS.refresh, 'Обновить список разделов');
  sectionsHead.append(allCheck, el('h2', 'wm-title', 'Разделы'), counter, refreshButton);
  const list = el('ul', 'wm-list');
  const sectionsAlert = el('p', 'wm-hint wm-bad');
  const raiseHint = el('p', 'wm-hint', 'SkyMan нажимает кнопку «Поднять предложения», как только она снова доступна. Работает, пока открыт браузер. Разделы без галочки не поднимаются.');
  const raiseHead = el('div', 'wm-panel-head');
  raiseHead.append(el('h2', 'wm-title', 'Поднятие'));
  raisePanel.append(raiseHead, signedOut, hero, raiseHint, sectionsHead, sectionsAlert, list);

  const templatesPanel = tabs.get('templates')!.panel;
  const templatesHead = el('div', 'wm-panel-head');
  const templatesSaved = el('span', 'wm-saved wm-push', 'Сохранено');
  templatesHead.append(el('h2', 'wm-title', 'Шаблоны ответов'), templatesSaved);
  const templatesHint = el('p', 'wm-hint');
  templatesHint.append('Шаблоны доступны, когда открыт диалог ', link('wm-inline-link', 'в чате', `${FUNPAY_ORIGIN}/chat/`), '.');
  const templateList = el('ol', 'wm-list wm-templates');
  const templateAdd = button('wm-btn wm-secondary', 'Добавить шаблон');
  const undoBar = el('div', 'wm-undo');
  undoBar.hidden = true;
  const undoButton = button('wm-link-btn', 'Вернуть');
  undoBar.append(el('span', '', 'Шаблон удалён'), undoButton);
  const templatesMore = more('Подстановки и быстрые клавиши');
  templatesMore.body.append(
    el('p', 'wm-hint', 'Подстановки — это слова в фигурных скобках. SkyMan заменяет их при выборе шаблона.'),
    el('p', 'wm-hint', '{buyer} — ник собеседника, например Buyer42. {myname} — твой ник на FunPay.'),
    el('p', 'wm-hint', '{order} — номер заказа, например #WE5AVXNU. Шаблон «Заказ {order} готов» вставится как «Заказ #WE5AVXNU готов».'),
    el('p', 'wm-hint', 'На странице заказа берётся номер этой страницы. В переписке — самый свежий оплаченный заказ этого покупателя из сохранённых продаж, либо последний известный. Если заказа нет, подстановка останется пустой.'),
    el('p', 'wm-hint', 'Alt+1…9 вставляет шаблон по номеру. В начале строки «/» открывает поиск. Мгновенная отправка действует при нажатии кнопок шаблонов.'),
  );
  templateAdd.dataset.key = 'add';
  templatesMore.root.dataset.key = 'more';
  const templatesBox = el('div', 'wm-stack');
  templatesBox.append(templateList, templateAdd, templatesMore.root);
  const templateToggle = makeSwitch('Показывать шаблоны в чате');
  const syncTemplates = (value: FeatureSettings) => {
    templateToggle.setAttribute('aria-checked', String(Boolean(value.sellerTemplates)));
  };
  featuresItem.watch(syncTemplates);
  featuresItem.getValue().then(syncTemplates);
  templateToggle.addEventListener('click', async () => {
    const value = await featuresItem.getValue();
    await featuresItem.setValue({ ...value, sellerTemplates: !value.sellerTemplates });
  });
  const templatePlacement = el('select', 'wm-input');
  templatePlacement.setAttribute('aria-label', 'Расположение шаблонов');
  templatePlacement.append(new Option('Над полем сообщения', 'composer'), new Option('В правой колонке', 'sidebar'));
  const placementControl = styledSelect(templatePlacement);
  const templateSend = makeSwitch('Отправлять шаблон сразу');
  let templateControls = templateControlsItem.fallback;
  const paintTemplateControls = (value: typeof templateControls) => {
    templateControls = value;
    templatePlacement.value = value.placement;
    templatePlacement.dispatchEvent(new Event('wm-select-sync'));
    templateSend.setAttribute('aria-checked', String(value.send));
  };
  paintTemplateControls(templateControls);
  void templateControlsItem.getValue().then(paintTemplateControls);
  templateControlsItem.watch(paintTemplateControls);
  templatePlacement.addEventListener('change', () => templateControlsItem.setValue({
    ...templateControls, placement: templatePlacement.value === 'sidebar' ? 'sidebar' : 'composer',
  }));
  templateSend.addEventListener('click', () => templateControlsItem.setValue({ ...templateControls, send: !templateControls.send }));
  templatesPanel.append(templatesHead, templatesHint,
    settingRow('Показывать шаблоны в чате', 'Включает панель и быстрые клавиши.', templateToggle),
    settingRow('Расположение шаблонов', 'На узком экране панель остаётся над полем сообщения.', placementControl),
    settingRow('Отправлять шаблон сразу', 'При пустом поле. Если уже есть черновик, текст только добавится.', templateSend),
    templatesBox, undoBar);
  const translateHead = el('div', 'wm-panel-head');
  translateHead.append(el('h2', 'wm-title', 'Перевод в чате'));
  const translateSwitch = makeSwitch('Переводить входящие сразу');
  const translateSettings = el('div', 'wm-settings');
  translateSettings.append(
    settingRow(
      'Переводить входящие сразу',
      canTranslate()
        ? 'Перевод появляется под сообщением, а ответ переводится кнопкой над полем ввода. Текст не покидает ваш компьютер.'
        : 'Перевод работает в Chrome 138+ и Edge 148+ на компьютере, в этом браузере его нет.',
      translateSwitch,
    ),
  );
  translateSwitch.disabled = !canTranslate();
  const renderTranslate = (value: boolean) => translateSwitch.setAttribute('aria-checked', String(value && canTranslate()));
  translateAutoItem.getValue().then(renderTranslate);
  translateAutoItem.watch(renderTranslate);
  translateSwitch.addEventListener('click', async () => translateAutoItem.setValue(!(await translateAutoItem.getValue())));
  templatesPanel.append(translateHead, translateSettings);

  const flash = (node: HTMLElement) => {
    node.textContent = 'Сохранено';
    node.classList.add('wm-shown');
    clearTimeout(Number(node.dataset.timer));
    node.dataset.timer = String(window.setTimeout(() => node.classList.remove('wm-shown'), 1600));
  };
  mountAutoPanel(tabs.get('auto')!.panel, tabs.get('auto')!.aside, { button, iconButton, makeSwitch, textArea, flash, more, group, flip, fade }, tabs.get('notify')!.panel);
  mountLotsPanel(tabs.get('lots')!.panel, tabs.get('lots')!.aside, { button, flip, fade });

  const notesPanel = tabs.get('notes')!.panel;
  const notesHead = el('div', 'wm-panel-head');
  const notesSaved = el('span', 'wm-saved wm-push', 'Сохранено');
  const notesCounter = el('span', 'wm-counter');
  notesHead.append(el('h2', 'wm-title', 'Заметки о покупателях'), notesCounter, notesSaved);
  const notesUndo = el('div', 'wm-undo');
  notesUndo.hidden = true;
  const notesUndoButton = button('wm-link-btn', 'Вернуть');
  notesUndo.append(el('span', '', 'Заметка удалена'), notesUndoButton);
  const notesSearch = el('input', 'wm-input wm-search');
  notesSearch.type = 'search';
  notesSearch.placeholder = 'Поиск по нику и тексту';
  notesSearch.setAttribute('aria-label', 'Поиск по заметкам');
  const notesList = el('ul', 'wm-list wm-notes');
  const notesEmpty = el('div', 'wm-empty-state');
  notesEmpty.append(el('p', 'wm-lead', 'Заметок нет'), el('p', 'wm-hint', 'Заметка пишется в чате, в правой колонке рядом с покупателем.'), link('wm-btn wm-secondary', 'Открыть сообщения', `${FUNPAY_ORIGIN}/chat/`));
  notesPanel.append(notesHead, notesSearch, notesList, notesEmpty, notesUndo);
  const blackHead = el('div', 'wm-panel-head');
  const blackCounter = el('span', 'wm-counter wm-push');
  blackHead.append(el('h2', 'wm-title', 'Чёрный список'), blackCounter);
  const blackHint = el('p', 'wm-hint', 'Покупателя добавляют кнопкой «В чёрный список» в чате. Автоответы ему не отправляются, а его сообщения и заказы всегда приходят уведомлением.');
  const blackList = el('ul', 'wm-list wm-notes');
  notesPanel.append(blackHead, blackHint, blackList);

  async function renderBlacklist() {
    const entries = Object.entries(await blacklistItem.getValue()).sort((a, b) => b[1].at - a[1].at);
    blackCounter.textContent = entries.length ? String(entries.length) : '';
    blackList.replaceChildren();
    if (!entries.length) {
      blackList.append(el('li', 'wm-empty', 'Список пуст'));
    }
    for (const [id, entry] of entries) {
      const row = el('li', 'wm-note');
      const top = el('div', 'wm-note-top');
      top.append(link('wm-row-name', entry.name || `ID ${id}`, `${FUNPAY_ORIGIN}/users/${id}/`), el('span', 'wm-counter', formatWhen(entry.at)));
      const chat = chatLink(id);
      if (chat) {
        top.append(link('wm-note-chat', 'Чат', chat));
      }
      const remove = iconButton(TOOL_ICONS.trash, `Убрать ${entry.name} из чёрного списка`, 'wm-danger');
      remove.addEventListener('click', async () => {
        const next = { ...(await blacklistItem.getValue()) };
        delete next[id];
        await blacklistItem.setValue(next);
      });
      top.append(remove);
      row.append(top);
      blackList.append(row);
    }
  }

  blacklistItem.watch(renderBlacklist);
  renderBlacklist();

  const featuresPanel = tabs.get('features')!.panel;
  const featuresHead = el('div', 'wm-panel-head');
  featuresHead.append(el('h2', 'wm-title', 'Функции на страницах FunPay'));
  const featureGroups: { name: string; ids: FeatureId[] }[] = [
    { name: 'Управление лотами', ids: ['offerEditor', 'bulk', 'offerList'] },
    { name: 'Заказы', ids: ['orders', 'sellerOrders', 'sellerCopy'] },
    { name: 'Финансы', ids: ['finance', 'sellerFinance', 'withdraw'] },
    { name: 'Чаты', ids: ['chatContacts', 'chatMarks', 'sellerTemplates', 'chatDrafts', 'chatBuyer', 'chatProtection', 'chatTranslate', 'chatAppearance', 'chatScroll'] },
    { name: 'Навигация', ids: ['navigation', 'palette'] },
    { name: 'Внешний вид сайта', ids: ['siteMotion', 'floatingHeader', 'holidaySnow', 'compactLots', 'compactSales', 'hideSiteBanners'] },
    { name: 'Профиль', ids: ['reviewCounts'] },
  ];
  const featuresList = el('div', 'wm-feature-groups');
  let pageFeatures: FeatureSettings = {};
  const categories = featureGroups.map(({ name, ids }) => {
    const { root, body } = more(name);
    const counter = el('span', 'wm-feature-count');
    root.querySelector('summary')!.append(counter);
    const panel = el('div', 'wm-feature-panel');
    const switches = ids.map((id) => {
      const feature = FEATURE_OPTIONS.find(option => option.id === id)!;
      const control = makeSwitch(feature.name);
      control.addEventListener('click', () => {
        const next = { ...pageFeatures, [id]: !pageFeatures[id] };
        paintFeatures(next);
        void featuresItem.setValue(next);
      });
      panel.append(settingRow(feature.name, feature.hint, control));
      return { id, control };
    });
    body.append(panel);
    featuresList.append(root);
    return { counter, switches };
  });
  function paintFeatures(value: FeatureSettings) {
    pageFeatures = value ?? {};
    for (const { counter, switches } of categories) {
      let enabled = 0;
      for (const { id, control } of switches) {
        const checked = Boolean(pageFeatures[id]);
        control.setAttribute('aria-checked', String(checked));
        if (checked) enabled += 1;
      }
      counter.textContent = `${enabled} из ${switches.length} включено`;
    }
  }
  paintFeatures(pageFeatures);
  featuresPanel.append(featuresHead, el('p', 'wm-hint', 'Чтобы применить изменения, обновите открытые страницы FunPay.'), featuresList);
  featuresItem.watch(paintFeatures);
  featuresItem.getValue().then(paintFeatures);

  const cosmeticsPanel = tabs.get('cosmetics')!.panel;
  let appearance = cosmetics(DEFAULT_COSMETICS);
  const sample = el('div', 'wm-cosmetic-preview');
  const sampleNick = el('strong', 'wm-cosmetic-nick', 'Ваш ник');
  sample.append(sampleNick);
  const modes = el('select', 'wm-input');
  modes.setAttribute('aria-label', 'Цвет никнейма');
  for (const [id, label] of [
    ['off', 'Без окраски'], ['solid', 'Один цвет'], ['gradient', 'Градиент из двух цветов'],
    ['flow2', 'Перелив двух цветов'], ['flow3', 'Перелив трёх цветов'],
  ]) modes.append(new Option(label, id));
  const modeControl = styledSelect(modes);
  const palette = ['#e07c42', '#cfaa3d', '#74b756', '#1abb99', '#38a5fa', '#3265e7', '#a66bea', '#da639d'];
  function cosmeticColorRow(label: string, picker: HTMLElement) {
    const row = el('div', 'wm-cosmetic-nick-color');
    row.append(el('span', '', label), picker);
    return row;
  }

  function colorPicker(label: string, pick: (color: string) => void, preview: (color: string, dragging?: boolean) => void) {
    const input = el('input', 'wm-input wm-hex-color');
    input.type = 'text';
    input.maxLength = 7;
    input.setAttribute('aria-label', label);
    input.spellcheck = false;
    const swatch = el('span', 'wm-color-swatch');
    swatch.setAttribute('aria-hidden', 'true');
    const options = el('div', 'wm-color-options');
    for (const color of palette) {
      const option = button('wm-color-swatch', '');
      option.style.backgroundColor = color;
      option.setAttribute('aria-label', `${label} ${color}`);
      option.title = color;
      option.addEventListener('click', () => pick(color));
      options.append(option);
    }
    const field = el('div', 'wm-color-picker');
    const entry = el('div', 'wm-color-entry');
    entry.append(swatch, input);
    const chooser = more('Свой цвет');
    chooser.root.classList.add('wm-custom-color');
    const channels = ['Оттенок', 'Насыщенность', 'Яркость'].map((name, index) => {
      const slider = el('input', `wm-sound-volume wm-color-channel wm-color-channel-${index}`);
      slider.type = 'range';
      slider.min = '0';
      slider.max = index === 0 ? '360' : '100';
      slider.step = 'any';
      slider.setAttribute('aria-label', `${label}: ${name}`);
      const group = el('label', 'wm-color-channel-row');
      group.append(el('span', '', name), slider);
      chooser.body.append(group);
      return slider;
    });
    const fromSliders = () => hslToColor(channels[0]!.valueAsNumber, channels[1]!.valueAsNumber, channels[2]!.valueAsNumber);
    const paintTracks = () => {
      chooser.root.style.setProperty('--wm-color-hue', String(channels[0]!.valueAsNumber));
      chooser.root.style.setProperty('--wm-color-saturation', String(channels[1]!.valueAsNumber) + '%');
      chooser.root.style.setProperty('--wm-color-lightness', String(channels[2]!.valueAsNumber) + '%');
    };
    let colorFrame = 0;
    let lastSliderColor = '';
    const showSliderColor = () => {
      const color = fromSliders();
      lastSliderColor = color;
      paintTracks();
      input.value = color;
      swatch.style.backgroundColor = color;
      preview(color, true);
      return color;
    };
    for (const channel of channels) {
      channel.addEventListener('input', () => {
        field.setAttribute('data-live-color', '');
        if (colorFrame) return;
        colorFrame = requestAnimationFrame(() => {
          colorFrame = 0;
          showSliderColor();
        });
      });
      channel.addEventListener('change', () => {
        cancelAnimationFrame(colorFrame);
        colorFrame = 0;
        const color = showSliderColor();
        pick(color);
        preview(color);
        field.removeAttribute('data-live-color');
      });
    }
    chooser.body.prepend(entry);
    field.append(options, chooser.root);
    let selected = '';
    let hexTimer = 0;
    function paint(color: string) {
      if (selected === color) return;
      selected = color;
      input.value = color;
      swatch.style.backgroundColor = color;
      if (color !== lastSliderColor) colorToHsl(color).forEach((value, index) => { channels[index]!.value = String(value); });
      paintTracks();
      for (const option of options.children) option.setAttribute('aria-pressed', String(option.getAttribute('title') === color));
    }
    input.addEventListener('input', () => {
      clearTimeout(hexTimer);
      if (!validColor(input.value)) return;
      const color = input.value.toLowerCase();
      swatch.style.backgroundColor = color;
      preview(color);
      hexTimer = window.setTimeout(() => pick(color), 200);
    });
    input.addEventListener('change', () => {
      clearTimeout(hexTimer);
      if (validColor(input.value)) pick(input.value.toLowerCase());
      else {
        input.value = selected;
        swatch.style.backgroundColor = selected;
        preview(selected);
      }
    });
    return { field, paint };
  }

  function saveCosmetics(next: Cosmetics) {
    renderCosmetics(next);
    void cosmeticsItem.setValue(next);
  }

  const nickColors = ([0, 1, 2] as const).map(index => {
    const withColor = (color: string) => {
      const colors: Cosmetics['colors'] = [...appearance.colors];
      colors[index] = color;
      return { ...appearance, colors };
    };
    const picker = colorPicker(`Цвет ника ${index + 1}`, color => saveCosmetics(withColor(color)),
      (color, dragging) => previewCosmetics(withColor(color), dragging));
    const row = cosmeticColorRow(`Цвет ${index + 1}`, picker.field);
    return { row, paint: picker.paint };
  });
  const speed = el('input', 'wm-sound-volume wm-cosmetic-speed');
  speed.type = 'range';
  speed.min = '2';
  speed.max = '16';
  speed.step = '.1';
  speed.setAttribute('aria-label', 'Длительность перелива');
  const duration = el('output', 'wm-muted');
  const speedControl = el('div', 'wm-cosmetic-duration');
  speedControl.append(speed, duration);
  const speedRow = settingRow('Длительность перелива', 'Меньше секунд — быстрее смена цвета.', speedControl);

  function collapsibleCosmetic(row: HTMLElement) {
    const wrap = el('div', 'wm-cosmetic-disclosure');
    const inner = el('div', 'wm-cosmetic-disclosure-inner');
    inner.append(row);
    wrap.append(inner);
    return { wrap, show(visible: boolean) {
      wrap.toggleAttribute('data-shown', visible);
      wrap.inert = !visible;
    } };
  }
  const nickDetails = nickColors.map(({ row }) => collapsibleCosmetic(row));
  const speedDetails = collapsibleCosmetic(speedRow);
  let previousSeconds = appearance.seconds;
  function paintSpeed(seconds: number) {
    speed.style.setProperty('--wm-speed-fill', `${(seconds - 2) / 14 * 100}%`);
    duration.textContent = `${seconds.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} с`;
  }
  function previewCosmetics(value: Cosmetics, dragging = false) {
    sample.toggleAttribute('data-live-color', dragging);
    const previousMode = sample.dataset.wmNickMode;
    const animation = previousSeconds !== value.seconds ? sampleNick.getAnimations().find(motion =>
      motion instanceof CSSAnimation && motion.animationName === 'wm-nick-flow') : undefined;
    const time = animation?.currentTime;
    applyCosmetics(sample, value);
    if (animation && typeof time === 'number') animation.currentTime = time * value.seconds / previousSeconds;
    if (previousMode && previousMode !== value.mode && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      sampleNick.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    }
    previousSeconds = value.seconds;
    paintSpeed(value.seconds);
  }

  function renderCosmetics(value: Cosmetics) {
    appearance = cosmetics(value);
    previewCosmetics(appearance);
    modes.value = appearance.mode;
    modes.dispatchEvent(new Event('wm-select-sync'));
    const count = appearance.mode === 'off' ? 0 : appearance.mode === 'solid' ? 1 : appearance.mode === 'flow3' ? 3 : 2;
    nickColors.forEach(({ paint }, index) => {
      nickDetails[index]!.show(index < count);
      paint(appearance.colors[index]!);
    });
    speedDetails.show(appearance.mode.startsWith('flow'));
    speed.value = String(appearance.seconds);
  }

  modes.addEventListener('change', () => saveCosmetics(cosmetics({ ...appearance, mode: modes.value as Cosmetics['mode'] })));
  let speedFrame = 0;
  speed.addEventListener('input', () => {
    if (speedFrame) return;
    speedFrame = requestAnimationFrame(() => {
      speedFrame = 0;
      paintSpeed(speed.valueAsNumber);
    });
  });
  speed.addEventListener('change', () => {
    cancelAnimationFrame(speedFrame);
    speedFrame = 0;
    saveCosmetics(cosmetics({ ...appearance, seconds: speed.valueAsNumber }));
  });
  const cosmeticsHead = el('div', 'wm-panel-head');
  cosmeticsHead.append(el('h2', 'wm-title', 'Косметика'));
  cosmeticsPanel.append(cosmeticsHead, el('p', 'wm-hint', 'Оформление видно только вам.'), sample,
    group('Никнейм', settingRow('Цвет никнейма', '', modeControl), ...nickDetails.map(item => item.wrap)),
    speedDetails.wrap);
  renderCosmetics(appearance);
  cosmeticsItem.watch(renderCosmetics);
  void cosmeticsItem.getValue().then(renderCosmetics);

  const lookPanel = tabs.get('look')!.panel;
  const lookHead = el('div', 'wm-panel-head');
  lookHead.append(el('h2', 'wm-title', 'Тема для FunPay'));
  const themeGroup = el('div', 'wm-themes');
  themeGroup.setAttribute('role', 'radiogroup');
  themeGroup.setAttribute('aria-label', 'Тема FunPay');
  const themeButtons = THEMES.map((theme) => {
    const option = button('wm-theme', '');
    option.setAttribute('role', 'radio');
    option.dataset.theme = theme.id;
    const preview = el('span', 'wm-preview');
    preview.style.background = theme.bg;
    preview.style.color = theme.text;
    const bar = el('span', 'wm-preview-bar');
    bar.style.background = theme.surface;
    const lineA = el('span', 'wm-preview-line');
    const lineB = el('span', 'wm-preview-line wm-preview-short');
    const accent = el('span', 'wm-preview-accent');
    preview.append(bar, lineA, lineB, accent);
    option.append(preview, el('span', 'wm-theme-name', theme.name));
    option.addEventListener('click', () => themeItem.setValue(theme.id));
    themeGroup.append(option);
    return option;
  });
  const scheduleSwitch = makeSwitch('Тема FunPay по расписанию');
  const scheduleRow = settingRow('Тема по расписанию', 'Время из системных часов, формат ЧЧ:ММ.', scheduleSwitch);
  const scheduleFold = el('div', 'wm-theme-schedule-fold');
  const scheduleFields = el('div', 'wm-theme-schedule');
  scheduleFold.append(scheduleFields);
  scheduleFold.inert = true;
  function scheduleSlot(label: string, light: boolean) {
    const row = el('div', 'wm-theme-schedule-row');
    const timeLabel = el('label', '', label);
    const time = el('input', 'wm-input');
    time.type = 'text';
    time.maxLength = 5;
    time.placeholder = 'ЧЧ:ММ';
    time.autocomplete = 'off';
    timeLabel.append(time);
    const select = el('select');
    select.setAttribute('aria-label', light ? 'Светлая тема' : 'Тёмная тема');
    for (const theme of THEMES.filter(item => isLightTheme(item.id) === light)) {
      const option = el('option', '', theme.name);
      option.value = theme.id;
      select.append(option);
    }
    row.append(timeLabel, styledSelect(select));
    scheduleFields.append(row);
    return { time, select };
  }
  const day = scheduleSlot('Светлая с', true);
  const night = scheduleSlot('Тёмная с', false);
  const saveSchedule = button('wm-btn', 'Сохранить расписание');
  const scheduleHint = el('span', 'wm-hint');
  scheduleHint.setAttribute('role', 'status');
  const scheduleActions = el('div', 'wm-theme-schedule-row');
  scheduleActions.append(saveSchedule, scheduleHint);
  scheduleFields.append(scheduleActions);
  const paintSchedule = (schedule: ThemeSchedule) => {
    scheduleSwitch.setAttribute('aria-checked', String(schedule.enabled));
    scheduleFold.toggleAttribute('data-open', schedule.enabled);
    scheduleFold.inert = !schedule.enabled;
    day.time.value = schedule.lightAt;
    night.time.value = schedule.darkAt;
    day.select.value = schedule.light;
    night.select.value = schedule.dark;
    day.select.dispatchEvent(new Event('wm-select-sync'));
    night.select.dispatchEvent(new Event('wm-select-sync'));
  };
  scheduleSwitch.addEventListener('click', async () => {
    const schedule = await themeScheduleItem.getValue();
    const next = { ...schedule, enabled: !schedule.enabled };
    await themeScheduleItem.setValue(next);
    paintSchedule(next);
  });
  saveSchedule.addEventListener('click', async () => {
    const next: ThemeSchedule = {
      enabled: true, lightAt: day.time.value.trim(), darkAt: night.time.value.trim(),
      light: day.select.value as ThemeId, dark: night.select.value as ThemeId,
    };
    if (!validThemeSchedule(next)) {
      scheduleHint.textContent = 'Укажите разное время в формате ЧЧ:ММ, например 09:00.';
      return;
    }
    await themeScheduleItem.setValue(next);
    scheduleHint.textContent = 'Расписание сохранено';
  });
  themeScheduleItem.watch(paintSchedule);
  void themeScheduleItem.getValue().then(paintSchedule);
  const menuThemeHead = el('div', 'wm-panel-head');
  menuThemeHead.append(el('h2', 'wm-title', 'Тема для SkyMan'));
  const menuThemeGroup = el('div', 'wm-themes');
  menuThemeGroup.setAttribute('role', 'radiogroup');
  menuThemeGroup.setAttribute('aria-label', 'Тема SkyMan');
  const menuThemeButtons = MENU_THEMES.map((theme) => {
    const option = button('wm-theme', '');
    option.setAttribute('role', 'radio');
    option.dataset.theme = theme.id;
    const preview = el('span', 'wm-preview');
    preview.style.background = theme.bg;
    preview.style.color = theme.text;
    const bar = el('span', 'wm-preview-bar');
    bar.style.background = theme.surface;
    preview.append(bar, el('span', 'wm-preview-line'), el('span', 'wm-preview-line wm-preview-short'), el('span', 'wm-preview-accent'));
    option.append(preview, el('span', 'wm-theme-name', theme.name));
    option.addEventListener('click', () => menuThemeItem.setValue(theme.id));
    menuThemeGroup.append(option);
    return option;
  });
  const refreshSwitch = makeSwitch('Улучшенный вид');
  const hideAlphabet = makeSwitch('Скрывать алфавит игр');
  const paintAlphabet = (value: FeatureSettings) => hideAlphabet.setAttribute('aria-checked', String(Boolean(value.hideAlphabet)));
  featuresItem.watch(paintAlphabet);
  void featuresItem.getValue().then(paintAlphabet);
  hideAlphabet.addEventListener('click', async () => {
    const current = await featuresItem.getValue();
    await featuresItem.setValue({ ...current, hideAlphabet: !current.hideAlphabet });
  });
  const quickBarSwitch = makeSwitch('Полоса продавца');
  const privacySwitch = makeSwitch('Режим приватности');
  const settingsHead = el('div', 'wm-panel-head');
  settingsHead.append(el('h2', 'wm-title', 'Интерфейс'));
  const settingsList = el('div', 'wm-settings');
  const menuChecks = makeSwitch('Галочки вместо тумблеров');
  const paintChecks = (value: boolean) => { page.toggleAttribute('data-menu-checks', value); menuChecks.setAttribute('aria-checked', String(value)); };
  paintChecks(false);
  menuChecksItem.watch(paintChecks);
  menuChecks.addEventListener('click', () => menuChecksItem.setValue(!page.hasAttribute('data-menu-checks')));
  settingsList.append(settingRow('Галочки вместо тумблеров', 'Меняет вид переключателей в меню SkyMan.', menuChecks));
  const menuSounds = makeSwitch('Звуки меню');
  const menuVolume = el('input', 'wm-sound-volume');
  menuVolume.type = 'range';
  menuVolume.min = '0';
  menuVolume.max = '100';
  menuVolume.setAttribute('aria-label', 'Громкость звуков меню');
  const menuVolumeValue = el('output');
  const menuVolumeControls = el('div', 'wm-menu-volume');
  menuVolumeControls.append(menuVolume, menuVolumeValue);
  const menuSoundsReady = mountMenuSounds(themeSurface, menuSounds, menuVolume, menuVolumeValue);
  settingsList.append(
    settingRow('Звуки меню', 'Клики по кнопкам и переключателям SkyMan.', menuSounds),
    settingRow('Громкость звуков меню', '', menuVolumeControls),
  );
  const siteScrollbars = makeSwitch('Полосы прокрутки FunPay');
  const paintScrollbars = (value: boolean) => siteScrollbars.setAttribute('aria-checked', String(value));
  siteScrollbarsItem.watch(paintScrollbars);
  siteScrollbars.addEventListener('click', () => siteScrollbarsItem.setValue(siteScrollbars.getAttribute('aria-checked') !== 'true'));
  settingsList.append(
    settingRow('Полосы прокрутки FunPay', 'Тонкие полосы в цветах темы сайта, включая списки и боковые панели.', siteScrollbars),
    settingRow('Улучшенный вид', 'Закреплённая шапка, крупнее подписи и рейтинг, компактные разделы.', refreshSwitch),
    settingRow('Скрывать алфавит игр', 'Действует на главной при включённом улучшенном виде.', hideAlphabet),
    settingRow('Полоса продавца', 'Продажи, сообщения, лоты, поднятие и баланс под шапкой FunPay.', quickBarSwitch),
    settingRow('Режим приватности', 'Маскирует ники, аватарки, реквизиты и номера заказов. Суммы можно оставить видимыми.', privacySwitch),
  );
  const privacyOptions = el('div', 'wm-privacy-options');
  const privacyPreview = el('div', 'wm-privacy-preview');
  privacyPreview.append(
    el('span', 'wm-privacy-avatar-example', 'S'),
    el('span', 'wm-privacy-text-example', 'Ник продавца'),
    el('span', 'wm-privacy-amount-example', '1 250 ₽'),
  );
  privacyPreview.setAttribute('aria-label', 'Пример маскировки');
  const audienceModes = el('select', 'wm-input');
  for (const mode of PRIVATE_AUDIENCES) audienceModes.append(new Option(mode.label, mode.id));
  audienceModes.setAttribute('aria-label', 'Чьи данные скрывать');
  const textModes = el('select', 'wm-input');
  const avatarModes = el('select', 'wm-input');
  for (const mode of PRIVATE_TEXT_MODES) textModes.append(new Option(mode.label, mode.id));
  for (const mode of PRIVATE_AVATAR_MODES) avatarModes.append(new Option(mode.label, mode.id));
  textModes.setAttribute('aria-label', 'Маскировка текста');
  avatarModes.setAttribute('aria-label', 'Аватарки');
  const hideAmounts = makeSwitch('Скрывать суммы');
  privacyOptions.append(
    settingRow('Чьи данные скрывать', 'Только свои или данные всех участников.', styledSelect(audienceModes)),
    settingRow('Маскировка текста', 'Как выглядят скрытые данные.', styledSelect(textModes)),
    settingRow('Аватарки', 'Как скрыть изображение.', styledSelect(avatarModes)),
    settingRow('Скрывать суммы', 'Закрывает баланс, суммы заказов и финансовых операций.', hideAmounts),
    privacyPreview,
  );
  function paintPrivacyStyle(value: PrivacyStyle) {
    state.privateStyle = privacyStyle(value);
    hideAmounts.setAttribute('aria-checked', String(state.privateStyle.hideAmounts));
    audienceModes.value = state.privateStyle.audience;
    audienceModes.dispatchEvent(new Event('wm-select-sync'));
    textModes.value = state.privateStyle.text;
    avatarModes.value = state.privateStyle.avatar;
    textModes.dispatchEvent(new Event('wm-select-sync'));
    avatarModes.dispatchEvent(new Event('wm-select-sync'));
    applyPrivacyStyle(privacyPreview, true, state.privateStyle);
    applyPrivacyStyle(page, state.privacy, state.privateStyle);
  }
  function savePrivacyStyle() {
    paintPrivacyStyle(privacyStyle({ ...state.privateStyle, audience: audienceModes.value as PrivacyStyle['audience'], text: textModes.value as PrivacyStyle['text'], avatar: avatarModes.value as PrivacyStyle['avatar'] }));
    void privacyStyleItem.setValue(state.privateStyle);
  }
  audienceModes.addEventListener('change', savePrivacyStyle);
  textModes.addEventListener('change', savePrivacyStyle);
  avatarModes.addEventListener('change', savePrivacyStyle);
  hideAmounts.addEventListener('click', () => {
    paintPrivacyStyle({ ...state.privateStyle, hideAmounts: !state.privateStyle.hideAmounts });
    void privacyStyleItem.setValue(state.privateStyle);
  });
  privacyStyleItem.watch(paintPrivacyStyle);
  paintPrivacyStyle(state.privateStyle);
  const radius = el('input', 'wm-site-radius-control');
  radius.type = 'range';
  radius.min = '0';
  const radiusSteps = SITE_RADIUS_MAX - SITE_RADIUS_MIN + 1;
  radius.max = String(radiusSteps);
  radius.setAttribute('aria-label', 'Скругление FunPay');
  const radiusValue = el('output', 'wm-radius-value');
  const radiusPreview = el('div', 'wm-radius-preview');
  const radiusExample = el('div', 'wm-radius-adjusted');
  const radiusCard = el('div', 'wm-radius-example-card');
  radiusCard.append(el('strong', '', 'Сообщения'), el('span', '', 'Написать'));
  radiusExample.append(radiusCard);
  radiusPreview.append(radiusExample);
  const radiusControls = el('div', 'wm-radius-controls');
  radiusControls.append(radius, radiusValue);
  function paintRadius(value: number) {
    const px = siteRadius(value);
    const step = px ? px - SITE_RADIUS_MIN + 1 : 0;
    radius.value = String(step);
    radiusValue.textContent = px ? `${px} px` : 'Как на сайте';
    radius.setAttribute('aria-valuetext', radiusValue.textContent);
    radiusControls.style.setProperty('--radius-progress', `${step / radiusSteps * 100}%`);
    radiusPreview.style.setProperty('--example-radius', `${px}px`);
  }
  paintRadius(0);
  void siteRadiusItem.getValue().then(paintRadius);
  siteRadiusItem.watch(paintRadius);
  const radiusFromControl = () => radius.valueAsNumber ? radius.valueAsNumber + SITE_RADIUS_MIN - 1 : 0;
  radius.addEventListener('input', () => {
    const value = radiusFromControl();
    paintRadius(value);
    if (location.hostname === 'funpay.com') applySiteRadius(document.documentElement, value);
  });
  radius.addEventListener('change', () => siteRadiusItem.setValue(radiusFromControl()));
  const radiusSection = group('Скругление FunPay',
    el('p', 'wm-hint', 'Меняет углы панелей, чатов, таблиц, полей и кнопок на сайте.'),
    radiusControls, radiusPreview);
  lookPanel.append(lookHead, themeGroup, scheduleRow, scheduleFold, radiusSection, menuThemeHead, menuThemeGroup, settingsHead, settingsList, privacyOptions);

  const aboutPanel = tabs.get('about')!.panel;
  const aboutHead = el('div', 'wm-panel-head');
  aboutHead.append(el('h2', 'wm-title', 'Расширение'));
  const exportButton = button('wm-btn wm-secondary', 'Сохранить в файл');
  const importButton = button('wm-btn wm-secondary', 'Загрузить из файла');
  const importInput = el('input');
  importInput.type = 'file';
  importInput.accept = '.skyman,.json,application/json';
  importInput.hidden = true;
  const backupResult = el('p', 'wm-hint');
  const backupRow = el('div', 'wm-actions');
  backupRow.append(exportButton, importButton, importInput, backupResult);
  const communityHint = el('p', 'wm-hint', 'SkyMan — форк Wingman. Код доступен по лицензии GPL-3.0.');
  const telegramLink = link('wm-btn wm-secondary wm-social-link', 'Telegram · @SkyManFP', 'https://t.me/SkyManFP');
  telegramLink.target = '_blank';
  telegramLink.rel = 'noopener noreferrer';
  const telegramIcon = el('img');
  telegramIcon.src = browser.runtime.getURL('/icons/telegram.webp' as Parameters<typeof browser.runtime.getURL>[0]);
  telegramIcon.alt = '';
  telegramIcon.width = telegramIcon.height = 18;
  telegramLink.prepend(telegramIcon);
  const dataHint = el('p', 'wm-hint', 'Настройки, заметки, история продаж и архив переписки хранятся только в этом браузере. SkyMan обращается к funpay.com и, если вы разрешили, к вашему Telegram-боту. Разработчик ничего не получает.');
  aboutPanel.append(
    aboutHead,
    group('Резервная копия', el('p', 'wm-hint', 'Файл .skyman сохраняет настройки, тексты, звуки и данные, которые вы добавили. Если подключён Telegram, копия содержит токен бота. Храните файл у себя.'), backupRow),
    group(`Версия ${version}`),
    group('Связь', communityHint, telegramLink),
    group('Ваши данные', dataHint),
  );

  function activeSections() {
    return state.sections.filter((section) => !state.excluded.has(section.nodeId));
  }

  function renderSampleNick() {
    sampleNick.textContent = (state.privacy ? '' : state.account?.userName?.trim()) || 'Ваш ник';
  }

  function renderAccount() {
    accountLine.replaceChildren();
    const account = state.account;
    renderSampleNick();
    signedOut.hidden = Boolean(account) || state.checking;
    for (const node of [hero, raiseHint, sectionsHead, list]) {
      node.hidden = !account;
    }
    if (state.checking && !account) {
      accountLine.append(el('span', 'wm-muted', 'Проверяю вход…'));
    }
  }

  function raiseSummary(): { text: string; tone: '' | 'wm-bad' | 'wm-muted' } {
    if (!state.account) {
      return { text: state.checking ? '' : 'нужен вход', tone: 'wm-muted' };
    }
    if (state.lastError) {
      const text = /failed to fetch|networkerror|load failed/i.test(state.lastError) ? 'Нет связи с FunPay. Проверьте интернет.' : state.lastError;
      return { text, tone: 'wm-bad' };
    }
    if (state.running) {
      return { text: 'Поднимаю…', tone: '' };
    }
    if (!state.autoRaise) {
      return { text: 'Выключено - поднимаете вручную', tone: 'wm-muted' };
    }
    const active = activeSections();
    if (!active.length) {
      return { text: 'Нет выбранных разделов', tone: 'wm-muted' };
    }
    const nextAt = Math.min(...active.map((section) => section.nextAt));
    return { text: `Включено - следующее поднятие ${formatIn(nextAt - Date.now())}`, tone: '' };
  }

  function renderAuto() {
    autoSwitch.setAttribute('aria-checked', String(state.autoRaise));
    raiseButton.disabled = state.running || !activeSections().length;
    refreshButton.disabled = state.running || refreshingSections;
    refreshButton.classList.toggle('wm-refreshing', refreshingSections);
    const summary = raiseSummary();
    autoStatus.className = `wm-hero-status ${summary.tone}`.trim();
    autoStatus.textContent = summary.text;
    failureCard.hidden = !state.lastError;
    const retryAt = state.autoRaise ? raiseFailure?.retryAt : null;
    failureDetails.textContent = (raiseFailure ? 'Ошибка ' + formatWhen(raiseFailure.at) + '. ' : '') +
      (retryAt ? (retryAt > Date.now() ? 'Повтор ' + formatIn(retryAt - Date.now()) + '.' : 'Ожидаю запуска повтора.') : state.autoRaise ? 'Автоподнятие включено.' : 'Автоповтор выключен.');
    const aside = tabs.get('raise')!.aside;
    aside.className = `wm-tab-aside ${summary.tone}`.trim();
    aside.replaceChildren();
    if (!state.account) {
      aside.removeAttribute('aria-label');
      return;
    }
    if (state.lastError) {
      setIcon(aside, TOOL_ICONS.warning);
      aside.setAttribute('aria-label', 'Ошибка поднятия');
    } else {
      aside.removeAttribute('aria-label');

    }
  }

  async function setExcluded(ids: string[], enabled: boolean) {
    const excluded = new Set(await excludedItem.getValue());
    for (const id of ids) {
      if (enabled) {
        excluded.delete(id);
      } else {
        excluded.add(id);
      }
    }
    await excludedItem.setValue([...excluded]);
    await sendMessage({ type: 'reschedule' });
  }

  function renderSections(previous?: Set<string>) {
    const active = activeSections().length;
    const total = state.sections.length;
    counter.textContent = total ? `${active} из ${total}` : '';
    allCheck.hidden = total < 2;
    allCheck.checked = total > 0 && active === total;
    allCheck.indeterminate = active > 0 && active < total;
    const focused = list.querySelector<HTMLInputElement>(':focus')?.dataset.section;
    list.replaceChildren();
    sectionsAlert.hidden = true;
    if (!total) {
      list.append(el('li', 'wm-empty', state.running ? 'Загружаю разделы…' : 'Разделы не загружены'));
      return;
    }
    const now = Date.now();
    const failed = state.sections.filter((section) => !state.excluded.has(section.nodeId) && section.status === 'error');
    const shared = failed.length > 1 && failed.every((section) => section.message === failed[0]!.message) ? failed[0]!.message : '';
    sectionsAlert.textContent = shared ? `${shared}. SkyMan попробует снова в указанное время.` : '';
    sectionsAlert.hidden = !shared || state.running;
    for (const section of state.sections) {
      const off = state.excluded.has(section.nodeId);
      const note = shared && section.status === 'error' ? { text: '', tone: 'muted' as const } : noteText(section);
      const row = el('li', off ? 'wm-row wm-off' : 'wm-row');
      const check = el('input', 'wm-check');
      check.type = 'checkbox';
      check.checked = !off;
      check.dataset.section = section.nodeId;
      check.setAttribute('aria-label', `Поднимать «${section.name}»`);
      check.addEventListener('change', () => setExcluded([section.nodeId], check.checked));
      const rowBody = el('div', 'wm-row-body');
      rowBody.append(link('wm-row-name', section.name, `${FUNPAY_ORIGIN}/lots/${section.nodeId}/trade`));
      const due = !off && section.nextAt <= now;
      if (note.text && !(due && state.running)) {
        const details = el('div', 'wm-row-details');
        details.append(el('span', `wm-row-note wm-${note.tone}`, note.text));
        rowBody.append(details);
        const changed = previous && previous.has(section.nodeId) !== off;
        if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          details.dataset.collapsed = String(previous.has(section.nodeId));
          requestAnimationFrame(() => requestAnimationFrame(() => { details.dataset.collapsed = String(off); }));
          check.dataset.changed = '';
        } else {
          details.dataset.collapsed = String(off);
        }
      }
      row.append(check, rowBody, el('span', due ? 'wm-row-when wm-due' : 'wm-row-when', whenText(section, now, state.running, off)));
      list.append(row);
      if (focused === section.nodeId) check.focus({ preventScroll: true });
    }
  }

  let drafts: string[] = [];
  let keys: number[] = [];
  let keySeq = 0;
  const newKey = () => (keySeq += 1);
  let removed: { text: string; index: number } | null = null;
  let undoTimer = 0;

  function cleanTemplates(values: string[]) {
    return values.map((text) => text.trim()).filter(Boolean);
  }

  async function saveTemplates() {
    const next = cleanTemplates(drafts);
    if (JSON.stringify(next) === JSON.stringify(state.templates)) {
      return;
    }
    state.templates = next;
    renderTemplateCount();
    await templatesItem.setValue(next);
    flash(templatesSaved);
  }

  function renderTemplates() {
    templateList.replaceChildren();
    while (keys.length < drafts.length) {
      keys.push(newKey());
    }
    keys.length = drafts.length;
    drafts.forEach((text, index) => {
      const row = el('li', 'wm-template');
      row.dataset.key = `t${keys[index]}`;
      const field = textArea(text, `Шаблон ${index + 1}`, 'Текст шаблона', 500);
      let timer = 0;
      field.addEventListener('input', () => {
        drafts[index] = field.value;
        clearTimeout(timer);
        timer = window.setTimeout(saveTemplates, 400);
      });
      field.addEventListener('blur', () => {
        clearTimeout(timer);
        saveTemplates();
      });
      const tools = el('div', 'wm-template-tools');
      const up = iconButton(TOOL_ICONS.up, 'Выше');
      up.disabled = index === 0;
      up.addEventListener('click', () => moveTemplate(index, -1));
      const down = iconButton(TOOL_ICONS.down, 'Ниже');
      down.disabled = index === drafts.length - 1;
      down.addEventListener('click', () => moveTemplate(index, 1));
      const remove = iconButton(TOOL_ICONS.trash, 'Удалить', 'wm-danger');
      remove.addEventListener('click', () => removeTemplate(index));
      tools.append(up, down, remove);
      row.append(field, tools);
      templateList.append(row);
    });
    if (!drafts.length) {
      templateList.append(el('li', 'wm-empty', 'Шаблонов нет'));
    }
    templateAdd.disabled = drafts.length >= MAX_TEMPLATES;
    templateAdd.textContent = templateAdd.disabled ? `Не больше ${MAX_TEMPLATES} шаблонов` : 'Добавить шаблон';
    renderTemplateCount();
  }

  function renderTemplateCount() {
    tabs.get('templates')!.aside.textContent = state.templates.length ? String(state.templates.length) : '';
  }

  function moveTemplate(index: number, step: number) {
    const target = index + step;
    [drafts[index], drafts[target]] = [drafts[target]!, drafts[index]!];
    [keys[index], keys[target]] = [keys[target]!, keys[index]!];
    flip(templatesBox, renderTemplates);
    const tools = templateList.querySelectorAll('.wm-template-tools')[target];
    const same = tools?.querySelectorAll('button')[step < 0 ? 0 : 1];
    (same && !same.disabled ? same : tools?.querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus();
    saveTemplates();
  }

  function removeTemplate(index: number) {
    removed = { text: drafts[index] ?? '', index };
    drafts.splice(index, 1);
    keys.splice(index, 1);
    flip(templatesBox, renderTemplates);
    saveTemplates();
    undoBar.hidden = !removed.text.trim();
    clearTimeout(undoTimer);
    const gone = removed;
    undoTimer = window.setTimeout(() => {
      fade(undoBar, 150, () => {
        if (removed === gone) {
          undoBar.hidden = true;
          removed = null;
        }
      });
    }, 8000);
  }

  undoButton.addEventListener('click', () => {
    if (!removed) {
      return;
    }
    keys.splice(Math.min(removed.index, drafts.length), 0, newKey());
    drafts.splice(Math.min(removed.index, drafts.length), 0, removed.text);
    removed = null;
    undoBar.hidden = true;
    flip(templatesBox, renderTemplates);
    saveTemplates();
  });

  templateAdd.addEventListener('click', () => {
    drafts.push('');
    keys.push(newKey());
    flip(templatesBox, renderTemplates);
    templateList.querySelector<HTMLTextAreaElement>('.wm-template:last-child textarea')?.focus();
  });

  function chatLink(buyerId: string): string | null {
    const me = state.account?.userId;
    if (!me) {
      return null;
    }
    const [a, b] = [Number(buyerId), me].sort((x, y) => x - y);
    return `${FUNPAY_ORIGIN}/chat/?node=users-${a}-${b}`;
  }

  async function saveNote(buyerId: string, text: string) {
    const notes = { ...(await notesItem.getValue()) };
    const names = { ...(await noteNamesItem.getValue()) };
    if (text.trim()) {
      notes[buyerId] = text.trim();
    } else {
      delete notes[buyerId];
      delete names[buyerId];
    }
    state.notes = notes;
    state.noteNames = names;
    await notesItem.setValue(notes);
    await noteNamesItem.setValue(names);
    flash(notesSaved);
    if (!text.trim()) {
      flip(notesList, renderNotes);
    }
  }

  function renderNotes() {
    const ids = Object.keys(state.notes);
    const query = notesSearch.value.trim().toLowerCase();
    notesCounter.textContent = ids.length >= 4 ? String(ids.length) : '';
    tabs.get('notes')!.aside.textContent = ids.length ? String(ids.length) : '';
    notesSearch.hidden = ids.length < 4;
    const showEmpty = notesEmpty.hidden && ids.length === 0;
    notesEmpty.hidden = ids.length > 0;
    if (showEmpty && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      notesEmpty.animate([{ opacity: 0, translate: '0 5px' }, { opacity: 1, translate: 'none' }], { duration: 185, easing: 'ease-out' });
    }
    notesList.replaceChildren();
    for (const id of ids) {
      const name = state.noteNames[id] || `ID ${id}`;
      const text = state.notes[id] ?? '';
      if (query && !`${name} ${text}`.toLowerCase().includes(query)) {
        continue;
      }
      const row = el('li', 'wm-note');
      row.dataset.key = id;
      const top = el('div', 'wm-note-top');
      top.append(link('wm-row-name', name, `${FUNPAY_ORIGIN}/users/${id}/`));
      const chat = chatLink(id);
      if (chat) {
        top.append(link('wm-note-chat', 'Чат', chat));
      }
      const remove = iconButton(TOOL_ICONS.trash, `Удалить заметку о ${name}`, 'wm-danger');
      remove.classList.add('wm-note-remove');
      remove.addEventListener('click', () => {
        remove.disabled = true;
        fade(row, 160, () => void removeNote(id));
      });
      top.append(remove);
      const field = textArea(text, `Заметка о ${name}`, 'Текст заметки', 1000);
      let timer = 0;
      field.addEventListener('input', () => {
        clearTimeout(timer);
        timer = window.setTimeout(() => {
          if (field.value.trim()) {
            saveNote(id, field.value);
          }
        }, 500);
      });
      row.append(top, field);
      notesList.append(row);
    }
    if (ids.length && !notesList.children.length) {
      notesList.append(el('li', 'wm-empty', 'Ничего не найдено'));
    }
  }

  notesSearch.addEventListener('input', renderNotes);

  let removedNote: { id: string; text: string; name: string } | null = null;
  let notesUndoTimer = 0;

  async function removeNote(id: string) {
    removedNote = { id, text: state.notes[id] ?? '', name: state.noteNames[id] ?? '' };
    await saveNote(id, '');
    notesUndo.hidden = false;
    clearTimeout(notesUndoTimer);
    const gone = removedNote;
    notesUndoTimer = window.setTimeout(() => {
      fade(notesUndo, 150, () => {
        if (removedNote === gone) {
          notesUndo.hidden = true;
          removedNote = null;
        }
      });
    }, 8000);
  }

  notesUndoButton.addEventListener('click', async () => {
    if (!removedNote) {
      return;
    }
    const { id, text, name } = removedNote;
    removedNote = null;
    notesUndo.hidden = true;
    if (name) {
      state.noteNames = { ...(await noteNamesItem.getValue()), [id]: name };
      await noteNamesItem.setValue(state.noteNames);
    }
    await saveNote(id, text);
    flip(notesList, renderNotes);
  });

  let namesLoading = false;

  async function loadMissingNames() {
    if (namesLoading) {
      return;
    }
    namesLoading = true;
    const missing = Object.keys(state.notes)
      .filter((id) => !state.noteNames[id])
      .slice(0, 20);
    for (const id of missing) {
      try {
        const response = await fetch(`${FUNPAY_ORIGIN}/users/${id}/`, { credentials: 'include' });
        const name = response.ok ? parseProfileName(await response.text()) : '';
        if (name) {
          state.noteNames = { ...(await noteNamesItem.getValue()), [id]: name };
          await noteNamesItem.setValue(state.noteNames);
          renderNotes();
        }
      } catch {
        break;
      }
    }
    namesLoading = false;
  }

  function renderLook() {
    applyMenuTheme(page, state.menuTheme);
    applyMenuTheme(themeSurface, state.menuTheme);
    const dark = !isLightTheme(state.menuTheme);
    logo.classList.toggle('wm-logo-is-dark', dark);
    funpayLogo.classList.toggle('wm-funpay-is-dark', dark);
    for (const option of themeButtons) {
      option.setAttribute('aria-checked', String(option.dataset.theme === state.theme));
    }
    for (const option of menuThemeButtons) {
      option.setAttribute('aria-checked', String(option.dataset.theme === state.menuTheme));
    }
    refreshSwitch.setAttribute('aria-checked', String(state.refresh));
    privacySwitch.setAttribute('aria-checked', String(state.privacy));
    renderSampleNick();
    applyPrivacyStyle(page, state.privacy, state.privateStyle);
    quickBarSwitch.setAttribute('aria-checked', String(state.quickBar));
  }

  function renderAll() {
    renderLook();
    renderTemplates();
    renderNotes();
    renderBlacklist();
    renderAccount();
    renderAuto();
    renderSections();
  }

  function backupStatus(text: string, bad = false) {
    backupResult.textContent = text;
    backupResult.classList.toggle('wm-bad', bad);
  }

  exportButton.addEventListener('click', async () => {
    exportButton.disabled = true;
    try {
      const url = URL.createObjectURL(await exportBackup(version));
      const anchor = el('a');
      anchor.href = url;
      anchor.download = 'skyman-' + new Date().toISOString().slice(0, 10) + '.skyman';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      backupStatus('Файл сохранён');
    } catch (error) {
      backupStatus(error instanceof Error ? error.message : 'Не удалось сохранить файл', true);
    } finally {
      exportButton.disabled = false;
    }
  });

  importButton.addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file || importButton.disabled) return;
    importButton.disabled = true;
    try {
      const { legacy, restore } = await prepareBackup(file);
      const ok = await confirmAction({
        title: 'Загрузить резервную копию?',
        text: 'Файл «' + file.name + '». Настройки из файла заменят текущие. Перед загрузкой можно сохранить свою копию.',
        points: [legacy
          ? 'Из старой копии восстановятся только настройки, которые в ней есть. Автоответы останутся выключенными.'
          : 'Восстановятся и состояния автоматических функций. Включённые в копии автоответы и автоподнятие могут сразу начать работать.'],
        confirm: 'Загрузить',
      });
      if (!ok) return;
      await restore();
      await sendMessage({ type: 'reschedule' }).catch(() => {});
      backupStatus('Настройки загружены');
    } catch (error) {
      backupStatus(error instanceof Error && !(error instanceof SyntaxError)
        ? 'Не удалось загрузить копию. ' + error.message : 'Это не файл настроек SkyMan', true);
    } finally {
      importButton.disabled = false;
    }
  });

  autoSwitch.addEventListener('click', () => autoRaiseItem.setValue(!state.autoRaise));
  refreshSwitch.addEventListener('click', () => refreshItem.setValue(!state.refresh));
  privacySwitch.addEventListener('click', () => privacyItem.setValue(!state.privacy));
  quickBarSwitch.addEventListener('click', () => quickBarItem.setValue(!state.quickBar));
  allCheck.addEventListener('change', () =>
    setExcluded(
      state.sections.map((section) => section.nodeId),
      allCheck.checked,
    ),
  );
  raiseButton.addEventListener('click', () => sendMessage<TaskReply>({ type: 'raise-now' }));
  refreshButton.addEventListener('click', async () => {
    refreshingSections = true;
    renderAuto();
    try { await sendMessage<TaskReply>({ type: 'refresh-sections' }); }
    finally { refreshingSections = false; renderAuto(); }
  });
  themeItem.watch((value) => {
    state.theme = value;
    renderLook();
  });
  menuThemeItem.watch((value) => {
    state.menuTheme = value;
    renderLook();
  });
  refreshItem.watch((value) => {
    state.refresh = value;
    renderLook();
  });
  privacyItem.watch((value) => {
    state.privacy = value;
    renderLook();
  });
  quickBarItem.watch((value) => {
    state.quickBar = value;
    renderLook();
  });
  templatesItem.watch((value) => {
    if (JSON.stringify(value) === JSON.stringify(cleanTemplates(drafts))) {
      state.templates = value;
      return;
    }
    state.templates = value;
    drafts = [...value];
    keys = drafts.map(newKey);
    renderTemplates();
  });
  notesItem.watch((value) => {
    const same = JSON.stringify(value) === JSON.stringify(state.notes);
    state.notes = value;
    if (!same) {
      renderNotes();
    }
  });
  noteNamesItem.watch((value) => {
    const same = JSON.stringify(value) === JSON.stringify(state.noteNames);
    state.noteNames = value;
    if (!same) {
      renderNotes();
    }
  });
  accountItem.watch((value) => {
    state.account = value;
    renderAccount();
    renderAuto();
  });
  autoRaiseItem.watch((value) => {
    state.autoRaise = value;
    renderAuto();
  });
  runningItem.watch((value) => {
    state.running = value;
    renderAuto();
    renderSections();
  });
  raiseFailureItem.watch((value) => { raiseFailure = value; renderAuto(); });
  raiseFailureItem.getValue().then((value) => { raiseFailure = value; renderAuto(); });
  lastErrorItem.watch((value) => {
    state.lastError = value;
    renderAuto();
  });
  sectionsItem.watch((value) => {
    state.sections = value;
    renderAuto();
    renderSections();
  });
  excludedItem.watch((value) => {
    const previous = state.excluded;
    state.excluded = new Set(value);
    renderAuto();
    renderSections(previous);
  });

  openTab(currentTab(), false);

  const ready = (async () => {
    const [
      theme, menuTheme, refresh, privacy, quickBar, templates, notes, noteNames, account,
      autoRaise, running, lastError, sections, excluded, checks, savedTab, scrollbars, privateStyle,
    ] = await Promise.all([
      themeItem.getValue(), menuThemeItem.getValue(), refreshItem.getValue(), privacyItem.getValue(),
      quickBarItem.getValue(), templatesItem.getValue(), notesItem.getValue(), noteNamesItem.getValue(),
      accountItem.getValue(), autoRaiseItem.getValue(), runningItem.getValue(), lastErrorItem.getValue(),
      sectionsItem.getValue(), excludedItem.getValue(), menuChecksItem.getValue(),
      menuTabItem.getValue(), siteScrollbarsItem.getValue(), privacyStyleItem.getValue(),
    ]);
    Object.assign(state, {
      theme, menuTheme, refresh, privacy, quickBar, templates, notes, noteNames, account,
      autoRaise, running, lastError, sections, excluded: new Set(excluded), checking: !account,
    });
    drafts = [...templates];
    paintChecks(checks);
    paintScrollbars(scrollbars);
    paintPrivacyStyle(privateStyle);
    openTab(TABS.find((tab) => tab.id === savedTab)?.id ?? 'raise', false);
    renderAll();
    await Promise.allSettled([menuSoundsReady, ...[logoLight, logoDark, funpayLight, funpayDark].map((image) => image.decode())]);
    const refreshIfNeeded = () => {
      if (state.account && !state.sections.length) void sendMessage<TaskReply>({ type: 'refresh-sections' }).catch(() => {});
    };
    if (account) refreshIfNeeded();
    else void sendMessage({ type: 'check-account' }).catch(() => {}).finally(async () => {
      state.checking = false;
      state.account = await accountItem.getValue();
      renderAccount();
      renderAuto();
      refreshIfNeeded();
    });
  })();

  setInterval(() => {
    renderAuto();
    renderSections();
  }, 10_000);
  return { ready, selectTab(id?: string) {
    const tab = TABS.find((item) => item.id === id);
    if (tab) openTab(tab.id, true);
  } };
}
