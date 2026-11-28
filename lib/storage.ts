import type { PrivacyStyle } from './privacy-style';
import { DEFAULT_COSMETICS, type Cosmetics } from './cosmetics';
import { storage } from '#imports';
import type { RaiseStatus } from './funpay';
import { DEFAULT_THEME_SCHEDULE, type ThemeSchedule } from './theme-schedule';
import type { ThemeId } from './look';
import type { MenuThemeId } from './menu-theme';

export type Account = {
  userId: number;
  userName: string;
  csrfToken: string;
  checkedAt: number;
};

export type SectionState = {
  nodeId: string;
  gameId: string | null;
  name: string;
  nextAt: number;
  lastRaisedAt: number | null;
  status: RaiseStatus | null;
  message: string;
};

export type WalletMeta = { label: string; bankId: string; bankName: string; usedAt: number };

export const summaryCacheItem = storage.defineItem<{ userId: number; unread: number; orders: number; at: number } | null>('local:summaryCache', { fallback: null });
export const accountItem = storage.defineItem<Account | null>('local:account', { fallback: null });
export const autoRaiseItem = storage.defineItem<boolean>('local:autoRaise', { fallback: false });
export const sectionsItem = storage.defineItem<SectionState[]>('local:sections', { fallback: [] });
export const excludedItem = storage.defineItem<string[]>('local:excluded', { fallback: [] });
export const raiseFailureItem = storage.defineItem<{ at: number; retryAt: number | null } | null>('local:raiseFailure', { fallback: null });
export const menuTabItem = storage.defineItem<string>('local:menuTab', { fallback: 'raise' });
export const siteScrollbarsItem = storage.defineItem<boolean>('local:siteScrollbars', { fallback: false });
export const siteRadiusItem = storage.defineItem<number>('local:siteRadius', { fallback: 0 });
export const menuChecksItem = storage.defineItem<boolean>('local:menuChecks', { fallback: false });
export const menuSoundsItem = storage.defineItem<{ enabled: boolean; volume: number }>('local:menuSounds', { fallback: { enabled: true, volume: 30 } });
export const lastErrorItem = storage.defineItem<string | null>('local:lastError', { fallback: null });
export const runningItem = storage.defineItem<boolean>('local:raiseRunning', { fallback: false });
export const themeScheduleItem = storage.defineItem<ThemeSchedule>('local:themeSchedule', { fallback: DEFAULT_THEME_SCHEDULE });
export const themeItem = storage.defineItem<ThemeId>('local:theme', { fallback: 'default' });
export const cosmeticsItem = storage.defineItem<Cosmetics>('local:cosmetics', { fallback: DEFAULT_COSMETICS });
export const skyManBadgesItem = storage.defineItem<{
  users: Record<string, number>;
  chats: Record<string, { id: string; until: number }>;
}>('local:skyManBadges', { fallback: { users: {}, chats: {} } });
export const menuThemeItem = storage.defineItem<MenuThemeId>('local:menuTheme', { fallback: 'default' });
export const refreshItem = storage.defineItem<boolean>('local:refresh', { fallback: false });
export const quickBarItem = storage.defineItem<boolean>('local:quickBar', { fallback: false });
export const notesItem = storage.defineItem<Record<string, string>>('local:notes', { fallback: {} });
export const noteNamesItem = storage.defineItem<Record<string, string>>('local:noteNames', { fallback: {} });
export const privacyStyleItem = storage.defineItem<PrivacyStyle>('local:privacyStyle', { fallback: { audience: 'self', text: 'blur', avatar: 'blur', hideAmounts: true } });
export const privacyItem = storage.defineItem<boolean>('local:privacy', { fallback: false });
export const templatesItem = storage.defineItem<string[]>('local:templates', {
  fallback: ['Здравствуйте! Выдаю заказ.', 'Спасибо! Подтвердите заказ и оставьте отзыв.'],
});
export type TemplateControls = { placement: 'composer' | 'sidebar'; send: boolean };
export const templateControlsItem = storage.defineItem<TemplateControls>('local:templateControls', {
  fallback: { placement: 'sidebar', send: false },
});
export const walletsItem = storage.defineItem<Record<string, WalletMeta>>('local:wallets', { fallback: {} });
export const costsItem = storage.defineItem<Record<string, number>>('local:costs', { fallback: {} });
export type NavEntry = { url: string; title: string; at: number };
export const recentItem = storage.defineItem<NavEntry[]>('local:recentSections', { fallback: [] });
export const favoritesItem = storage.defineItem<NavEntry[]>('local:favoriteSections', { fallback: [] });
export const ticketedItem = storage.defineItem<Record<string, number>>('local:ticketed', { fallback: {} });
export type CachedLot = { offerId: string; nodeId: string; section: string; title: string; price: number; currency: 'RUB' | 'USD' | 'EUR'; amount: string; active: boolean; autoDelivery?: boolean; listingDescription?: string };
export const lotsCacheItem = storage.defineItem<{ at: number; lots: CachedLot[] } | null>('local:lotsCache', { fallback: null });
export type ChatMarks = { pinned: string[]; tags: Record<string, { tag: string; name: string }> };
export const chatMarksItem = storage.defineItem<ChatMarks>('local:chatMarks', { fallback: { pinned: [], tags: {} } });
export type Delivered = { buyer: string; items: string[]; at: number };
export const deliveredItem = storage.defineItem<Record<string, Delivered>>('local:delivered', { fallback: {} });
export type BlacklistEntry = { name: string; at: number };
export const blacklistItem = storage.defineItem<Record<string, BlacklistEntry>>('local:blacklist', { fallback: {} });
export const translateAutoItem = storage.defineItem<boolean>('local:translateAuto', { fallback: false });
export type BuyerAge = { registeredAt: number | null; at: number };
export const buyerAgesItem = storage.defineItem<Record<string, BuyerAge>>('local:buyerAges', { fallback: {} });
export type ChatDraft = { text: string; at: number };
export const chatDraftsItem = storage.defineItem<Record<string, ChatDraft>>('local:chatDrafts', { fallback: {} });
