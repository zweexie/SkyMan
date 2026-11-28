import '../../assets/holiday.css';
import '../../assets/privacy.css';
import { applyMenuTheme, type MenuThemeId } from '../../lib/menu-theme';
import { applyPrivacyStyle } from '../../lib/privacy-style';
import '@fontsource/unbounded/latin-700.css';
import '@fontsource/onest/cyrillic-400.css';
import '@fontsource/onest/cyrillic-500.css';
import '@fontsource/onest/cyrillic-600.css';
import '@fontsource/onest/latin-400.css';
import '@fontsource/onest/latin-500.css';
import '@fontsource/onest/latin-600.css';
import { activeAutoParts, autoSettingsItem, autoStateItem, withDefaults } from '../../lib/auto-settings';
import { confirmAction } from '../../lib/confirm';
import { FUNPAY_ORIGIN } from '../../lib/funpay';
import { formatIn } from '../../lib/format';
import { sendMessage, type TaskReply } from '../../lib/messages';
import { openSettings } from '../../lib/settings-tab';
import { accountItem, autoRaiseItem, excludedItem, lastErrorItem, privacyItem, privacyStyleItem, menuThemeItem, menuChecksItem, summaryCacheItem, runningItem, sectionsItem, type Account } from '../../lib/storage';
import type { Summary } from '../../lib/summary';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const nick = byId<HTMLAnchorElement>('nick');
const signedOut = byId('signed-out');
const main = byId('main');
const orders = byId('orders');
const unread = byId('unread');
const raiseSwitch = byId('raise');
const raiseNote = byId('raise-note');
const retry = byId<HTMLButtonElement>('retry');
const autoSwitch = byId('auto');
const autoNote = byId('auto-note');
const privacySwitch = byId('privacy');
const lots = byId<HTMLAnchorElement>('lots');


const SENT_KINDS = new Set(['greeting', 'keyword', 'thanks', 'review', 'away']);

function times(count: number): string {
  const word = count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'раза' : 'раз';
  return `${count} ${word}`;
}

function setNote(node: HTMLElement, text: string, tone = '') {
  node.hidden = !text;
  node.textContent = text;
  node.title = text;
  node.className = `row-note ${tone}`.trim();
  if (tone === 'link') {
    node.tabIndex = 0;
    node.setAttribute('role', 'link');
  } else {
    node.removeAttribute('tabindex');
    node.removeAttribute('role');
  }
}

function renderAccount(account: Account | null, checking: boolean) {
  nick.hidden = !account;
  signedOut.hidden = Boolean(account) || checking;
  main.hidden = !account && !checking;
  main.classList.toggle('pending', !account);
  if (account) {
    nick.textContent = account.userName || `ID ${account.userId}`;
    nick.href = `${FUNPAY_ORIGIN}/users/${account.userId}/`;
    lots.href = `${FUNPAY_ORIGIN}/users/${account.userId}/`;
  }
}

let summaryRevision = 0;
let summaryUser: number | undefined;

function renderCount(node: HTMLElement, value: number | null, loading = false) {
  const text = value === null ? '' : String(value);
  const changed = node.textContent !== text;
  node.textContent = text;
  node.toggleAttribute('data-loading', loading);
  node.toggleAttribute('data-unavailable', value === null && !loading);
  if (value === null) node.setAttribute('aria-label', loading ? 'Загрузка' : 'Данные недоступны');
  else node.removeAttribute('aria-label');
  node.closest('.tile')!.classList.toggle('active', Boolean(value));
  if (changed && value !== null && !document.documentElement.hasAttribute('data-popup-loading')
    && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    node.getAnimations().forEach((animation) => animation.cancel());
    node.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
      { duration: 170, easing: 'ease-out' });
  }
}

async function renderSummary(userId: number, initialCache?: Awaited<ReturnType<typeof summaryCacheItem.getValue>>) {
  const revision = ++summaryRevision;
  if (summaryUser !== userId) {
    summaryUser = userId;
    renderCount(orders, null, true);
    renderCount(unread, null, true);
  }
  const cached = initialCache === undefined ? await summaryCacheItem.getValue() : initialCache;
  if (revision !== summaryRevision) return;
  if (cached?.userId === userId) {
    renderCount(orders, cached.orders);
    renderCount(unread, cached.unread);
  }
  const summary = await sendMessage<Summary>({ type: 'summary' }).catch(() => null);
  if (revision !== summaryRevision) return;
  if (summary && !('error' in summary)) {
    renderCount(orders, summary.orders);
    renderCount(unread, summary.unread);
  } else if (cached?.userId !== userId) {
    renderCount(orders, null);
    renderCount(unread, null);
  }
}

async function renderRaise() {
  const [enabled, running, error, sections, excluded] = await Promise.all([
    autoRaiseItem.getValue(),
    runningItem.getValue(),
    lastErrorItem.getValue(),
    sectionsItem.getValue(),
    excludedItem.getValue(),
  ]);
  raiseSwitch.setAttribute('aria-checked', String(enabled));
  retry.hidden = true;
  if (running) {
    setNote(raiseNote, 'Поднимаю…');
    return;
  }
  if (error) {
    setNote(raiseNote, `Не поднялось: ${error}`, 'bad');
    retry.hidden = false;
    return;
  }
  if (!enabled) {
    setNote(raiseNote, '');
    return;
  }
  const active = sections.filter((section) => !excluded.includes(section.nodeId));
  if (!active.length) {
    setNote(raiseNote, 'Выберите разделы', 'link');
    return;
  }
  const next = Math.min(...active.map((section) => section.nextAt));
  setNote(raiseNote, `Поднимет ${formatIn(next - Date.now())}`);
}

async function renderAuto() {
  const settings = withDefaults(await autoSettingsItem.getValue());
  const state = await autoStateItem.getValue();
  autoSwitch.setAttribute('aria-checked', String(settings.enabled));
  if (settings.away.enabled) {
    setNote(autoNote, 'Режим «Не на месте»');
    return;
  }
  if (!settings.enabled) {
    setNote(autoNote, '');
    return;
  }
  if (!activeAutoParts(settings).length) {
    setNote(autoNote, 'Заполните ответы', 'link');
    return;
  }
  const dayStart = new Date().setHours(0, 0, 0, 0);
  const sent = (state.log ?? []).filter((entry) => entry.at >= dayStart && SENT_KINDS.has(entry.kind)).length;
  setNote(autoNote, sent ? `Сегодня ответил ${times(sent)}` : '');
}

async function renderPrivacy() {
  const [enabled, style] = await Promise.all([privacyItem.getValue(), privacyStyleItem.getValue()]);
  privacySwitch.setAttribute('aria-checked', String(enabled));
  applyPrivacyStyle(document.documentElement, enabled, style);
}

raiseSwitch.addEventListener('click', async () => {
  await autoRaiseItem.setValue(!(await autoRaiseItem.getValue()));
});

retry.addEventListener('click', async () => {
  retry.disabled = true;
  setNote(raiseNote, 'Поднимаю…');
  retry.hidden = true;
  await sendMessage<TaskReply>({ type: 'raise-now' });
  retry.disabled = false;
  renderRaise();
});

autoSwitch.addEventListener('click', async () => {
  const settings = withDefaults(await autoSettingsItem.getValue());
  if (!settings.enabled) {
    const parts = activeAutoParts(settings);
    const ok = await confirmAction({
      title: 'Включить автоответы?',
      text: parts.length
        ? 'SkyMan будет писать покупателям от вашего имени, пока открыт браузер. Включено:'
        : 'Ответы не заполнены - покупателям ничего не уйдёт, пока вы их не впишете.',
      points: parts,
      confirm: 'Включить',
    });
    if (!ok) {
      return;
    }
  }
  await autoSettingsItem.setValue({ ...settings, enabled: !settings.enabled });
});

privacySwitch.addEventListener('click', async () => {
  await privacyItem.setValue(!(await privacyItem.getValue()));
});

for (const [node, tab] of [
  [raiseNote, 'raise'],
  [autoNote, 'auto'],
] as const) {
  const open = async () => {
    if (node.classList.contains('link')) {
      await openSettings(tab);
      window.close();
    }
  };
  node.addEventListener('click', open);
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open();
    }
  });
}

for (const node of document.querySelectorAll<HTMLElement>('.switch')) {
  node.addEventListener('click', () => (node.dataset.live = ''));
}

byId('settings').addEventListener('click', async () => {
  await openSettings();
  window.close();
});

accountItem.watch((account) => {
  renderAccount(account, false);
  if (account && account.userId !== summaryUser) void renderSummary(account.userId);
  if (!account) { summaryUser = undefined; summaryRevision += 1; }
});
for (const item of [autoRaiseItem, runningItem, lastErrorItem, sectionsItem, excludedItem]) {
  item.watch(renderRaise);
}
autoSettingsItem.watch(renderAuto);
autoStateItem.watch(renderAuto);
privacyItem.watch(renderPrivacy);
privacyStyleItem.watch(renderPrivacy);
const paintTheme = (theme: MenuThemeId) => applyMenuTheme(document.documentElement, theme);
const paintChecks = (checks: boolean) => document.documentElement.toggleAttribute('data-menu-checks', checks);
menuThemeItem.watch(paintTheme);
menuChecksItem.watch(paintChecks);

const [theme, checks, storedAccount, cachedSummary] = await Promise.all([
  menuThemeItem.getValue(), menuChecksItem.getValue(), accountItem.getValue(), summaryCacheItem.getValue(),
]);
paintTheme(theme);
paintChecks(checks);
await Promise.all([renderRaise(), renderAuto(), renderPrivacy()]);
let account = storedAccount;
renderAccount(account, !account);
if (account) void renderSummary(account.userId, cachedSummary);
document.documentElement.removeAttribute('data-popup-loading');
if (!account) {
  await sendMessage({ type: 'check-account' }).catch(() => null);
  account = await accountItem.getValue();
}
renderAccount(account, false);
if (account && account.userId !== summaryUser) void renderSummary(account.userId);
