import '../assets/startup.css';
import { parseAppDataJson, SETTINGS_URL } from '../lib/funpay';
import { MARK_SVG, setIcon } from '../lib/icons';
import { sendMessage } from '../lib/messages';
import { domReady, whenParsed } from '../lib/dom-ready';
import { featuresItem } from '../lib/features';
import { quickBarItem } from '../lib/storage';
import { showStartupScreen } from '../lib/startup-screen';

function addNavButton() {
  const nav = document.querySelector('.navbar-nav.navbar-right');
  if (!nav || nav.querySelector('.skyman-nav')) {
    return;
  }
  const item = document.createElement('li');
  item.className = 'skyman-nav';
  const anchor = document.createElement('a');
  anchor.href = SETTINGS_URL;
  anchor.title = 'Настройки SkyMan';
  setIcon(anchor, MARK_SVG);
  anchor.append('SkyMan');
  item.append(anchor);
  nav.prepend(item);
}

function addMenuItem() {
  const menu = document.querySelector('#header .user-link.dropdown-toggle')?.closest('li')?.querySelector('.dropdown-menu');
  if (!menu || menu.querySelector('.skyman-menu-item')) {
    return;
  }
  const divider = document.createElement('li');
  divider.className = 'divider';
  divider.setAttribute('role', 'separator');
  const item = document.createElement('li');
  const anchor = document.createElement('a');
  anchor.className = 'skyman-menu-item';
  anchor.href = SETTINGS_URL;
  anchor.textContent = 'SkyMan';
  item.append(anchor);
  menu.append(divider, item);
}

function watchCounters() {
  const header = document.querySelector('#header');
  if (!header) {
    return;
  }
  const read = () => [...header.querySelectorAll('a.menu-item-trade .badge, a.menu-item-chat .badge')].map((node) => node.textContent?.trim() ?? '').join('|');
  let last = read();
  new MutationObserver(() => {
    const next = read();
    if (next !== last) {
      last = next;
      sendMessage({ type: 'auto-poke' }).catch(() => {});
    }
  }).observe(header, { childList: true, subtree: true, characterData: true });
}

function holdFirstPaint() {
  const root = document.documentElement;
  if (!root) return;
  const reveal = showStartupScreen(browser.runtime.getURL('/icons/skyman-mark.svg'));
  let observer: MutationObserver | undefined;
  let releasing = false;
  const release = () => {
    if (releasing) return;
    releasing = true;
    observer?.disconnect();
    window.clearTimeout(timeout);
    void reveal();
  };
  const home = /^\/(?:en\/|uk\/)?$/.test(location.pathname);
  const timeout = window.setTimeout(release, home ? 1750 : 1450);
  void Promise.all([domReady(), featuresItem.getValue(), home ? quickBarItem.getValue() : false]).then(([, features, quickBar]) => {
    const raw = document.body?.getAttribute('data-app-data');
    const waitForBar = home && quickBar && raw && parseAppDataJson(raw)?.userId &&
      document.querySelector('#header > .container') && document.querySelector('#header nav.navbar');
    const inChat = /\/(?:chat|orders)\//.test(location.pathname);
    const ready = () => root.hasAttribute('data-wm-look-ready') &&
      (!waitForBar || !!document.querySelector('#header .wm-qb')) &&
      (!document.querySelector('.navbar-nav.navbar-right') || !!document.querySelector('.skyman-nav')) &&
      (!inChat || !features.chatContacts || !document.querySelector('.chat-contacts .contact-list') || !!document.querySelector('.wm-contact-search')) &&
      (!inChat || !features.sellerTemplates || !document.querySelector('.chat[data-id]:not(.chat-not-selected) .chat-form textarea:enabled:not([readonly])') ||
        !!document.querySelector('.wm-chat-tools'));
    if (releasing) return;
    const finish = () => {
      if (ready()) release();
    };
    observer = new MutationObserver(finish);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-wm-look-ready'] });
    finish();
  }).catch(release);
}

export default defineContentScript({
  matches: ['https://funpay.com/*'],
  runAt: 'document_start',
  async main() {
    whenParsed('html', holdFirstPaint);
    whenParsed('.navbar-nav.navbar-right', addNavButton);
    whenParsed('#header .user-link.dropdown-toggle ~ .dropdown-menu', addMenuItem);
    await domReady();
    const raw = document.body?.getAttribute('data-app-data');
    const appData = raw ? parseAppDataJson(raw) : null;
    if (!appData?.userId) {
      return;
    }
    addMenuItem();
    watchCounters();
    sendMessage({
      type: 'account',
      account: {
        userId: appData.userId,
        userName: document.querySelector('.user-link-name')?.textContent?.trim() ?? '',
        csrfToken: appData.csrfToken,
        checkedAt: Date.now(),
      },
    });
  },
});
