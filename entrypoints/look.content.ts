import '../assets/funpay-theme.css';
import '../assets/themes.css';
import '../assets/refresh.css';
import '../assets/refresh-global.css';
import '../assets/refresh-buyer.css';
import '../assets/refresh-seller.css';
import '../assets/refresh-responsive.css';
import '../assets/privacy.css';
import '../assets/site-radius.css';
import '../assets/compact-lots.css';
import '../assets/cosmetics.css';
import '../assets/site-motion.css';
import '../assets/site-shell.css';
import '../assets/holiday.css';
import { featuresItem } from '../lib/features';
import { parseAppDataJson } from '../lib/funpay';
import { applyLook, LOOK_CACHE_KEY, type Look } from '../lib/look';
import { scheduledSiteTheme } from '../lib/theme-schedule';
import { changeSiteAppearance } from '../lib/site-transition';
import { accountItem, cosmeticsItem, privacyItem, privacyStyleItem, refreshItem, siteRadiusItem, siteScrollbarsItem, themeItem, themeScheduleItem, type Account } from '../lib/storage';

function mountHolidaySnow(root: HTMLElement) {
  if (!root.hasAttribute('data-wm-holiday-snow')) return;
  const header = document.querySelector('#header > .container > .navbar.navbar-default');
  if (!header || header.querySelector('.wm-holiday-snow')) return;
  const snow = document.createElement('span');
  snow.className = 'wm-holiday-snow';
  snow.setAttribute('aria-hidden', 'true');
  function vary(flake: HTMLElement) {
    flake.style.left = `${Math.random() * 100}%`;
    flake.style.setProperty('--wm-drift', `${Math.round(Math.random() * 36 - 18)}px`);
    flake.style.setProperty('--wm-flake-size', `${1.4 + Math.random() * 1.8}px`);
  }
  for (let index = 0; index < 32; index++) {
    const flake = document.createElement('i');
    vary(flake);
    flake.style.setProperty('--wm-fall-time', `${4 + Math.random() * 7}s`);
    flake.style.animationDelay = `-${Math.random() * 10}s`;
    snow.append(flake);
  }
  snow.addEventListener('animationiteration', event => {
    if (event.target instanceof HTMLElement) vary(event.target);
  });
  header.prepend(snow);
}

function animateOfferLanguageChanges(root: HTMLElement) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('click', (event) => {
    if (!root.hasAttribute('data-wm-site-motion') || reducedMotion.matches || !(event.target instanceof Element)) return;
    const tab = event.target.closest<HTMLElement>('.lot-fields-multilingual .js-locale-switcher');
    const container = tab?.closest<HTMLElement>('.lot-fields-multilingual');
    if (!tab || !container || tab.classList.contains('active')) return;
    const previous = container.querySelector('.js-locale-switcher.active');
    requestAnimationFrame(() => {
      if (!root.hasAttribute('data-wm-site-motion') || reducedMotion.matches || !tab.isConnected ||
          tab === previous || !tab.classList.contains('active')) return;
      const locale = tab.dataset.locale;
      if (!locale) return;
      for (const field of container.querySelectorAll<HTMLElement>('.lot-field[data-locale]')) {
        if (field.dataset.locale !== locale || field.classList.contains('hidden') || !field.getClientRects().length) continue;
        field.animate(
          [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: 180, easing: 'ease-out' },
        );
      }
    });
  }, true);
}

function readCache(): Look | null {
  try {
    const raw = localStorage.getItem(LOOK_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(look: Look) {
  try {
    localStorage.setItem(LOOK_CACHE_KEY, JSON.stringify(look));
  } catch {}
}

function trackOwnPrivacy(look: () => Look) {
  const body = document.body;
  if (!body) return;
  let observer: MutationObserver | undefined;
  let frame = 0;
  const scanned = new WeakMap<Text, string>();
  const searched = new WeakMap<HTMLInputElement, string>();
  let lastNick = '';
  let account: Account | null = null;
  function markOwnProfile() {
    const raw = body!.getAttribute('data-app-data');
    const userId = raw ? parseAppDataJson(raw)?.userId : undefined;
    body!.classList.toggle('wm-private-own-profile', Boolean(userId && new RegExp(`/users/${userId}/?$`).test(location.pathname)));
    return userId;
  }
  function nicknamePattern(nick: string) {
    const escaped = nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'giu');
  }
  function nicknameMask(value: string, pattern: RegExp) {
    const fragment = document.createDocumentFragment();
    let end = 0;
    for (const match of value.matchAll(pattern)) {
      fragment.append(value.slice(end, match.index));
      const span = document.createElement('span');
      span.className = 'wm-private-own-name';
      span.textContent = match[0];
      fragment.append(span);
      end = match.index + match[0].length;
    }
    if (!end) return null;
    fragment.append(value.slice(end));
    return fragment;
  }
  function maskSearch(input: HTMLInputElement) {
    const field = input.closest('.wm-contact-search-field');
    const overlay = field?.querySelector('.wm-contact-search-mask');
    if (!field || !overlay) return;
    const key = lastNick + '\0' + input.value;
    if (searched.get(input) === key) return;
    searched.set(input, key);
    const mask = lastNick ? nicknameMask(input.value, nicknamePattern(lastNick)) : null;
    field.toggleAttribute('data-masked', mask !== null);
    overlay.replaceChildren(...(mask ? [mask] : []));
  }
  const refreshSearch = (event: Event) => {
    if (look().privacy && event.target instanceof HTMLInputElement && event.target.matches('.wm-contact-search')) {
      maskSearch(event.target);
    }
  };
  body.addEventListener('input', refreshSearch);
  body.addEventListener('focusout', refreshSearch);
  const clearMentions = () => {
    for (const node of body.querySelectorAll('.wm-private-own-mention')) node.replaceWith(document.createTextNode(node.textContent ?? ''));
  };
  function wrapMaskContent(selector: string, className: string) {
    for (const target of body!.querySelectorAll(selector)) {
      if (!target.childNodes.length || target.querySelector(':scope > .' + className)) continue;
      const text = document.createElement('span');
      text.className = className;
      text.append(...target.childNodes);
      target.append(text);
    }
  }
  const mark = () => {
    frame = 0;
    if (look().privacy) {
      wrapMaskContent('.orders-table .tc-item > :is(.tc-order, .tc-price)', 'wm-private-cell-text');
      wrapMaskContent('.chat-msg-text a:is([href*="/users/"], [href*="/orders/"])', 'wm-private-chat-text');
    }
    const userId = markOwnProfile();
    for (const node of body.querySelectorAll('.wm-private-own-name:not(.wm-private-own-mention, .wm-contact-search-mask *), .wm-private-own-message, .wm-private-own-avatar')) {
      node.classList.remove('wm-private-own-name', 'wm-private-own-message', 'wm-private-own-avatar');
    }
    const nick = userId ? (body.querySelector('.user-link-name')?.textContent?.trim() ||
      (body.classList.contains('wm-private-own-profile') ? body.querySelector('.profile h1 .mr4')?.textContent?.trim() : '') ||
      (account?.userId === userId ? account.userName : '')) : '';
    if (nick !== lastNick) {
      clearMentions();
      lastNick = nick;
    }
    for (const input of body.querySelectorAll<HTMLInputElement>('.wm-contact-search')) maskSearch(input);
    if (!userId) return;
    const ownProfile = body.classList.contains('wm-private-own-profile');
    const ownUserPath = new RegExp(`/users/${userId}/?$`);
    body.querySelector('.user-link-name')?.classList.add('wm-cosmetic-nick');
    body.querySelector('.profile h1 .mr4')?.classList.toggle('wm-cosmetic-nick', ownProfile);
    const names = '.chat a[href*="/users/"], .chat-msg-author-link, .chat-header .media-user-name a, .contact-item .media-user-name a, .review-item-user .media-user-name a, .tc-item .media-user-name a, .param-item a[href*="/users/"]';
    for (const anchor of body.querySelectorAll<HTMLAnchorElement>(names)) {
      if (!ownUserPath.test(anchor.pathname)) continue;
      anchor.classList.add('wm-private-own-name');
      anchor.classList.toggle('wm-cosmetic-nick', Boolean(nick && anchor.textContent?.trim().toLowerCase() === nick.toLowerCase()));
      if (anchor.matches('.chat-msg-author-link')) anchor.closest('.chat-msg-item')?.classList.add('wm-private-own-message');
    }
    const avatarPath = (node: Element) => (node.getAttribute('src') ?? node.getAttribute('style') ?? '').match(/\/s\/avatar\/[^\s"'()?#]+/)?.[0];
    const headerPhoto = body.querySelector('.user-link-photo');
    const avatar = headerPhoto ? avatarPath(headerPhoto) ?? (headerPhoto.querySelector('img') ? avatarPath(headerPhoto.querySelector('img')!) : undefined) : undefined;
    for (const photo of body.querySelectorAll('img[src*="/s/avatar/"], [style*="/s/avatar/"]')) {
      if ((avatar && avatarPath(photo) === avatar) || photo.closest('.wm-private-own-profile .profile-header')) {
        photo.classList.add('wm-private-own-avatar');
      }
    }
    if (!nick) return;
    const mention = nicknamePattern(nick);
    for (const box of body.querySelectorAll('.chat-msg-text, .contact-item-message, .wm-find-text, .wm-find-name')) {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const texts: Text[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        if (!node.parentElement?.closest('.wm-private-own-name')) texts.push(node);
      }
      for (const node of texts) {
        if (scanned.get(node) === nick + '\0' + node.data) continue;
        scanned.set(node, nick + '\0' + node.data);
        const mask = nicknameMask(node.data, mention);
        if (!mask) continue;
        for (const span of mask.querySelectorAll('span')) span.classList.add('wm-private-own-mention');
        node.replaceWith(mask);
      }
    }
  };

  const updateAccount = (value: Account | null) => {
    account = value;
    if (observer && !frame) frame = requestAnimationFrame(mark);
  };
  accountItem.watch(updateAccount);
  void accountItem.getValue().then(updateAccount);
  return () => {
    const current = look();
    if (!current.privacy && (!current.cosmetics || current.cosmetics.mode === 'off')) {
      markOwnProfile();
      observer?.disconnect();
      observer = undefined;
      cancelAnimationFrame(frame);
      frame = 0;
      clearMentions();
      return;
    }
    mark();
    if (observer) return;
    observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(mark); });
    observer.observe(body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href', 'src', 'data-app-data'] });
  };
}

function commonTail(texts: string[]): string[] {
  const words = texts.map((text) => text.trim().split(/\s+/));
  const tail: string[] = [];
  for (let i = 1; ; i++) {
    const word = words[0]![words[0]!.length - i];
    if (!word || words.some((list) => list.length <= i || list[list.length - i] !== word)) {
      return tail;
    }
    tail.unshift(word);
  }
}

function shortenQuantityChips(enabled: boolean) {
  for (const box of document.querySelectorAll('.lot-field-radio-box')) {
    const buttons = [...box.querySelectorAll<HTMLButtonElement>('button.btn')].filter((button) => /^\d/.test(button.value));
    if (!enabled) {
      for (const button of buttons) {
        if (button.dataset.wmFull) {
          button.textContent = button.dataset.wmFull;
          delete button.dataset.wmFull;
          button.removeAttribute('title');
        }
      }
      continue;
    }
    if (buttons.length < 2 || buttons.some((button) => button.dataset.wmFull)) {
      continue;
    }
    const tail = commonTail(buttons.map((button) => button.textContent ?? ''));
    if (!tail.length) {
      continue;
    }
    for (const button of buttons) {
      const full = (button.textContent ?? '').trim();
      button.dataset.wmFull = full;
      button.title = full;
      button.textContent = full.split(/\s+/).slice(0, -tail.length).join(' ');
    }
  }
}

function trackHeaderHeight(root: HTMLElement) {
  const header = document.getElementById('header');
  if (!header) {
    return;
  }
  let last = header.offsetHeight;
  root.style.setProperty('--wm-header-h', `${last}px`);
  new ResizeObserver(() => {
    const height = header.offsetHeight;
    if (height !== last) {
      last = height;
      root.style.setProperty('--wm-header-h', `${height}px`);
      window.dispatchEvent(new Event('resize'));
    }
  }).observe(header);
}

export default defineContentScript({
  matches: ['https://funpay.com/*'],
  runAt: 'document_start',
  async main() {
    const root = document.documentElement;
    root.toggleAttribute('data-wm-lots-page', /^(?:\/(?:en|uk))?\/lots\/\d+\/?$/.test(location.pathname));
    let look: Look = readCache() ?? { theme: 'default', refresh: false, privacy: false };
    applyLook(root, look);

    const onReady = (callback: () => void) => {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', callback, { once: true });
      } else {
        callback();
      }
    };

    let revision = 0;
    let scheduleTimer = 0;
    let syncOwnPrivacy: ReturnType<typeof trackOwnPrivacy>;
    const sync = async (animate = true) => {
      const current = ++revision;
      const [theme, refresh, privacy, scrollbars, privacyStyle, radius, cosmetics, features, schedule] = await Promise.all([
        themeItem.getValue(), refreshItem.getValue(), privacyItem.getValue(), siteScrollbarsItem.getValue(), privacyStyleItem.getValue(), siteRadiusItem.getValue(),
        cosmeticsItem.getValue(), featuresItem.getValue(), themeScheduleItem.getValue(),
      ]);
      const next: Look = {
        theme: scheduledSiteTheme(theme, schedule), refresh, privacy, scrollbars, privacyStyle, radius, cosmetics, siteMotion: features.siteMotion,
        compactLots: features.compactLots, compactSales: features.compactSales, holidaySnow: features.holidaySnow, hideAlphabet: features.hideAlphabet,
        floatingHeader: features.floatingHeader, hideSiteBanners: features.hideSiteBanners,
      };
      if (current !== revision) return;
      clearTimeout(scheduleTimer);
      scheduleTimer = 0;
      if (schedule.enabled) {
        const tick = () => {
          if (scheduledSiteTheme(theme, schedule) !== look.theme) void sync();
          else scheduleTimer = window.setTimeout(tick, 60_050 - Date.now() % 60_000);
        };
        scheduleTimer = window.setTimeout(tick, 60_050 - Date.now() % 60_000);
      }
      const changed = look.theme !== next.theme || look.refresh !== next.refresh || look.privacy !== next.privacy ||
        (privacy && JSON.stringify(look.privacyStyle) !== JSON.stringify(next.privacyStyle)) ||
        look.cosmetics?.mode !== next.cosmetics?.mode ||
        (['scrollbars', 'compactLots', 'compactSales', 'holidaySnow', 'hideAlphabet', 'floatingHeader', 'hideSiteBanners'] as const)
          .some(key => Boolean(look[key]) !== Boolean(next[key]));
      const commit = () => {
        if (current !== revision) return;
        look = next;
        applyLook(root, look);
        root.setAttribute('data-wm-look-ready', '');
        writeCache(look);
        onReady(() => {
          mountHolidaySnow(root);
          shortenQuantityChips(look.refresh);
          syncOwnPrivacy ??= trackOwnPrivacy(() => look);
          syncOwnPrivacy?.();
        });
      };
      await changeSiteAppearance(commit, animate && changed);
    };

    themeItem.watch(() => sync());
    themeScheduleItem.watch(() => sync());
    window.addEventListener('focus', () => { if (scheduleTimer) void sync(); });
    refreshItem.watch(() => sync());
    privacyItem.watch(() => sync());
    privacyStyleItem.watch(() => sync());
    siteScrollbarsItem.watch(() => sync());
    siteRadiusItem.watch(() => sync(false));
    cosmeticsItem.watch(() => sync());
    featuresItem.watch((value, previous) => {
      if ((['siteMotion', 'compactLots', 'compactSales', 'holidaySnow', 'hideAlphabet', 'floatingHeader', 'hideSiteBanners'] as const)
        .some(key => Boolean(value[key]) !== Boolean(previous?.[key]))) void sync();
    });
    await sync(false);
    onReady(() => {
      trackHeaderHeight(root);
      animateOfferLanguageChanges(root);
    });
  },
});
