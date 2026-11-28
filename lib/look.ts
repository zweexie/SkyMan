import { applyPrivacyStyle, type PrivacyStyle } from './privacy-style';
import { applyCosmetics, cosmetics, type Cosmetics } from './cosmetics';

export type ThemeId = 'default' | 'dark' | 'black' | 'oled' | 'midnight' | 'sky-light' | 'sky-dark' | 'wave-light' | 'wave-dark' | 'holiday-light' | 'holiday-dark';

export const THEMES: { id: ThemeId; name: string; bg: string; surface: string; text: string }[] = [
  { id: 'default', name: 'FunPay', bg: '#ffffff', surface: '#f3f3f3', text: '#222222' },
  { id: 'dark', name: 'Тёмная', bg: '#1c1c1c', surface: '#2a2a2a', text: '#ededed' },
  { id: 'black', name: 'Чёрная', bg: '#121212', surface: '#1f1f1f', text: '#f2f2f2' },
  { id: 'oled', name: 'OLED', bg: '#000000', surface: '#111111', text: '#ffffff' },
  { id: 'midnight', name: 'Midnight', bg: '#111a2e', surface: '#1c2744', text: '#e8edf7' },
  { id: 'sky-light', name: 'Sky светлая', bg: '#f1f9ff', surface: '#dff4ff', text: '#172c3d' },
  { id: 'sky-dark', name: 'Sky тёмная', bg: '#111e2a', surface: '#203344', text: '#e8f5ff' },
  { id: 'wave-light', name: 'Лазурная светлая', bg: '#eefaff', surface: '#d7f2fc', text: '#173247' },
  { id: 'wave-dark', name: 'Лазурная тёмная', bg: '#0c1c2a', surface: '#173548', text: '#e5f7ff' },
  { id: 'holiday-light', name: 'Леденцы', bg: '#fff8ed', surface: '#d7efe4', text: '#33262c' },
  { id: 'holiday-dark', name: 'Новогодняя ночь', bg: '#13182b', surface: '#204039', text: '#fff3dc' },
];

export function isLightTheme(theme: ThemeId) {
  return theme === 'default' || theme === 'sky-light' || theme === 'wave-light' || theme === 'holiday-light';
}

export const LOOK_CACHE_KEY = 'wingman:look';

export type Look = { theme: ThemeId; refresh: boolean; privacy: boolean; privacyStyle?: PrivacyStyle; scrollbars?: boolean; radius?: number; cosmetics?: Cosmetics; siteMotion?: boolean; compactLots?: boolean; compactSales?: boolean; holidaySnow?: boolean; hideAlphabet?: boolean; floatingHeader?: boolean; hideSiteBanners?: boolean };

export const SITE_RADIUS_MAX = 24;
export const SITE_RADIUS_MIN = 4;

export function siteRadius(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(Math.min(SITE_RADIUS_MAX, Math.max(SITE_RADIUS_MIN, value))) : 0;
}

export function applySiteRadius(root: HTMLElement, value: unknown) {
  const radius = siteRadius(value);
  root.style.setProperty('--wm-site-radius', `${radius}px`);
  root.toggleAttribute('data-wm-site-radius', radius > 0);
}

export function applyLook(root: HTMLElement, look: Look) {
  const light = look.theme !== 'default' && isLightTheme(look.theme);
  root.toggleAttribute('data-wm-holiday-light', look.theme === 'holiday-light');
  root.toggleAttribute('data-wm-sky-light', light);
  root.toggleAttribute('data-wm-wave-light', look.theme === 'wave-light');
  if (look.theme === 'default' || light) {
    root.removeAttribute('data-wm-theme');
  } else {
    root.setAttribute('data-wm-theme', look.theme);
  }
  root.toggleAttribute('data-wm-refresh', look.refresh);
  applyPrivacyStyle(root, Boolean(look.privacy), look.privacyStyle);
  root.toggleAttribute('data-wm-site-scrollbars', Boolean(look.scrollbars));
  applySiteRadius(root, look.radius);
  applyCosmetics(root, cosmetics(look.cosmetics));
  root.toggleAttribute('data-wm-site-motion', Boolean(look.siteMotion));
  root.toggleAttribute('data-wm-compact-sales', Boolean(look.refresh && look.compactSales && /^\/(?:en\/|uk\/)?orders\/trade\/?$/.test(root.ownerDocument.location?.pathname ?? '')));
  root.toggleAttribute('data-wm-holiday-snow', Boolean(look.holidaySnow && (look.theme === 'holiday-light' || look.theme === 'holiday-dark')));
  root.toggleAttribute('data-wm-compact-lots', Boolean(look.compactLots));
  root.toggleAttribute('data-wm-hide-alphabet', Boolean(look.hideAlphabet));
  root.toggleAttribute('data-wm-floating-header', Boolean(look.floatingHeader));
  root.toggleAttribute('data-wm-hide-site-banners', Boolean(look.hideSiteBanners));
}
