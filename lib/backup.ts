import { storage } from '#imports';
import { autoSettingsItem, DEFAULT_AUTO } from './auto-settings';
import { decodeBackup, encodeBackup, isRecord } from './backup-format';
import { cosmetics } from './cosmetics';
import { featuresItem, FEATURE_OPTIONS } from './features';
import { THEMES, siteRadius } from './look';
import { MENU_THEMES } from './menu-theme';
import { validThemeSchedule } from './theme-schedule';
import { privacyStyle } from './privacy-style';
import { userSoundsItem } from './sound';
import {
  autoRaiseItem, blacklistItem, chatDraftsItem, chatMarksItem, cosmeticsItem, costsItem, deliveredItem, excludedItem,
  favoritesItem, menuChecksItem, menuSoundsItem, menuTabItem, menuThemeItem, noteNamesItem, notesItem, privacyItem,
  privacyStyleItem, quickBarItem, recentItem, refreshItem, siteRadiusItem, siteScrollbarsItem, templateControlsItem, templatesItem,
  themeItem, themeScheduleItem, translateAutoItem, walletsItem,
} from './storage';

const BACKUP_ITEMS = {
  theme: themeItem, themeSchedule: themeScheduleItem, menuTheme: menuThemeItem, menuChecks: menuChecksItem, menuSounds: menuSoundsItem, menuTab: menuTabItem, cosmetics: cosmeticsItem,
  siteScrollbars: siteScrollbarsItem, siteRadius: siteRadiusItem, refresh: refreshItem, quickBar: quickBarItem,
  privacy: privacyItem, privacyStyle: privacyStyleItem, pageFeatures: featuresItem,
  autoRaise: autoRaiseItem, excluded: excludedItem, templates: templatesItem, templateControls: templateControlsItem, auto: autoSettingsItem,
  userSounds: userSoundsItem, translateAuto: translateAutoItem, notes: notesItem, noteNames: noteNamesItem,
  blacklist: blacklistItem, chatMarks: chatMarksItem, wallets: walletsItem, costs: costsItem,
  favoriteSections: favoritesItem, recentSections: recentItem, chatDrafts: chatDraftsItem, delivered: deliveredItem,
};

type Validator = (value: unknown) => boolean;
const string: Validator = value => typeof value === 'string';
const boolean: Validator = value => typeof value === 'boolean';
const number: Validator = value => typeof value === 'number' && Number.isFinite(value);
const list = (check: Validator): Validator => value => Array.isArray(value) && value.every(check);
const record = (check: Validator): Validator => value => isRecord(value) && Object.values(value).every(check);
const shape = (fields: Record<string, Validator>): Validator =>
  value => isRecord(value) && Object.entries(fields).every(([key, check]) => check(value[key]));
const nav = shape({ url: string, title: string, at: number });
const lot = shape({ node: string, title: string });

function restoreAuto(value: Record<string, unknown>, legacy: boolean) {
  const settings = {
    ...DEFAULT_AUTO,
    ...value,
    ...Object.fromEntries(Object.entries(DEFAULT_AUTO).filter(([, defaults]) => isRecord(defaults))
      .map(([key, defaults]) => [key, { ...(defaults as object), ...(isRecord(value[key]) ? value[key] : {}) }])),
  };
  const fields: Record<string, Validator> = {
    keywords: list(shape({ id: string, words: string, text: string, enabled: boolean })),
    paid: shape({ enabled: boolean, text: string, skip: list(lot),
      rules: list(shape({ id: string, lots: list(lot), text: string, enabled: boolean })) }),
    reviews: shape({ enabled: boolean, byRating: list(string) }),
  };
  for (const [key, defaults] of Object.entries(DEFAULT_AUTO)) {
    fields[key] ??= isRecord(defaults)
      ? shape(Object.fromEntries(Object.entries(defaults).map(([name, entry]) => [name, typeof entry === 'boolean' ? boolean : typeof entry === 'number' ? number : string])))
      : typeof defaults === 'boolean' ? boolean : typeof defaults === 'number' ? number : string;
  }
  if (!shape(fields)(settings)) throw new Error('Повреждены настройки автоответов или уведомлений');
  if (import.meta.env.EDGE) {
    settings.telegram = { ...DEFAULT_AUTO.telegram };
    settings.summary = { ...DEFAULT_AUTO.summary };
  }
  if (legacy) {
    settings.enabled = false;
    settings.away.enabled = false;
  }
  return Object.fromEntries(Object.keys(DEFAULT_AUTO).map(key => [key, (settings as Record<string, unknown>)[key]]));
}

const validators: Partial<Record<keyof typeof BACKUP_ITEMS, Validator>> = {
  themeSchedule: validThemeSchedule,
  theme: value => THEMES.some(theme => theme.id === value),
  menuTheme: value => MENU_THEMES.some(theme => theme.id === value),
  siteRadius: number,
  menuSounds: shape({ enabled: boolean, volume: value => number(value) && Number(value) >= 0 && Number(value) <= 100 }),
  pageFeatures: record(boolean), privacyStyle: isRecord, cosmetics: isRecord,
  excluded: list(string), templates: list(string), auto: isRecord,
  templateControls: shape({ placement: value => value === 'composer' || value === 'sidebar', send: boolean }),
  userSounds: list(shape({ id: string, name: string, data: value => typeof value === 'string' && /^data:audio\/[^,]+;base64,/i.test(value) })),
  notes: record(string), noteNames: record(string), costs: record(number),
  blacklist: record(shape({ name: string, at: number })),
  chatMarks: shape({ pinned: list(string), tags: record(shape({ tag: string, name: string })) }),
  wallets: record(shape({ label: string, bankId: string, bankName: string, usedAt: number })),
  favoriteSections: list(nav), recentSections: list(nav),
  chatDrafts: record(shape({ text: string, at: number })),
  delivered: record(shape({ buyer: string, items: list(string), at: number })),
};

function knownPageFeatures(value: Record<string, unknown>) {
  return Object.fromEntries(FEATURE_OPTIONS
    .filter(({ id }) => Object.hasOwn(value, id))
    .map(({ id }) => [id, value[id]]));
}

export async function exportBackup(version: string) {
  const settings = await storage.getItems(Object.values(BACKUP_ITEMS));
  return encodeBackup({ version, ...Object.fromEntries(settings.map(({ key, value }) => [
    key.slice(6), key === featuresItem.key ? knownPageFeatures(isRecord(value) ? value : {}) :
      key === cosmeticsItem.key ? cosmetics(value as Parameters<typeof cosmetics>[0]) : value,
  ])) });
}

export async function prepareBackup(file: Blob) {
  const { data, legacy } = await decodeBackup(file);
  const changes: Parameters<typeof storage.setItems>[0] = [];
  for (const [name, item] of Object.entries(BACKUP_ITEMS)) {
    if (!Object.hasOwn(data, name)) continue;
    const value = data[name];
    const check = validators[name as keyof typeof BACKUP_ITEMS] ?? (typeof item.fallback === 'boolean' ? boolean : string);
    if (!check(value)) throw new Error(`Некорректное поле «${name}»`);
    let next = value;
    if (name === 'privacyStyle') next = privacyStyle(value as Parameters<typeof privacyStyle>[0]);
    if (name === 'cosmetics') next = cosmetics(value as Parameters<typeof cosmetics>[0]);
    if (name === 'siteRadius') next = siteRadius(value);
    if (name === 'auto') next = restoreAuto(value as Record<string, unknown>, legacy);
    if (name === 'pageFeatures') next = knownPageFeatures(value as Record<string, unknown>);
    if (legacy && ['notes', 'noteNames', 'wallets', 'costs', 'blacklist'].includes(name)) {
      next = { ...await item.getValue() as object, ...value as object };
    }
    changes.push({ key: item.key, value: next });
  }
  if (!changes.length) throw new Error('В файле нет настроек SkyMan');
  return { legacy, restore: () => storage.setItems(changes) };
}
