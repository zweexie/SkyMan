import { isLightTheme, THEMES, type ThemeId } from './look';

export type ThemeSchedule = {
  enabled: boolean;
  lightAt: string;
  darkAt: string;
  light: ThemeId;
  dark: ThemeId;
};

export const DEFAULT_THEME_SCHEDULE: ThemeSchedule = {
  enabled: false, lightAt: '09:00', darkAt: '21:00', light: 'wave-light', dark: 'wave-dark',
};

export function validThemeSchedule(value: unknown): value is ThemeSchedule {
  if (!value || typeof value !== 'object') return false;
  const { enabled, lightAt, darkAt, light, dark } = value as Partial<ThemeSchedule>;
  const validTime = (time: unknown) => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  return typeof enabled === 'boolean' && validTime(lightAt) && validTime(darkAt) && lightAt !== darkAt &&
    THEMES.some(theme => theme.id === light && isLightTheme(theme.id)) &&
    THEMES.some(theme => theme.id === dark && !isLightTheme(theme.id));
}

export function scheduledSiteTheme(manual: ThemeId, schedule: ThemeSchedule, now = new Date()): ThemeId {
  if (!schedule.enabled || !validThemeSchedule(schedule)) return manual;
  const time = [now.getHours(), now.getMinutes()].map(part => String(part).padStart(2, '0')).join(':');
  const { lightAt, darkAt } = schedule;
  const light = lightAt < darkAt ? time >= lightAt && time < darkAt : time >= lightAt || time < darkAt;
  return light ? schedule.light : schedule.dark;
}
