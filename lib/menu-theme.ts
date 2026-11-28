import { isLightTheme, THEMES, type ThemeId } from './look';

export type MenuThemeId = ThemeId;

export const MENU_THEMES: { id: MenuThemeId; name: string; bg: string; surface: string; text: string }[] = [
  ...THEMES,
];

const PALETTES: Record<MenuThemeId, string[]> = {
  default: ['#ffffff', '#f8fafb', '#f4f4f1', '#e8eced', '#111214', '#636363', '#7b858d', '#e6e6e2', '#d2d2cc', '#4384d0', '#4384d0', '#ffffff'],
  dark: ['#1c1c1c', '#161616', '#2a2a2a', '#3a3a3a', '#ececec', '#aaaaaa', '#929292', '#2e2e2e', '#444444', '#6ea8ff', '#6ea8ff', '#102033'],
  black: ['#121212', '#0c0c0c', '#1f1f1f', '#2c2c2c', '#f2f2f2', '#a5a5a5', '#888888', '#242424', '#3a3a3a', '#6ea8ff', '#6ea8ff', '#102033'],
  oled: ['#000000', '#070707', '#111111', '#1c1c1c', '#ffffff', '#a8a8a8', '#8a8a8a', '#1e1e1e', '#333333', '#6ea8ff', '#6ea8ff', '#102033'],
  midnight: ['#111a2e', '#0c1322', '#1c2744', '#34405f', '#e8edf7', '#a3aec6', '#8b96b0', '#28334d', '#34405f', '#7fb0ff', '#7fb0ff', '#102033'],
  'sky-light': ['#f1f9ff', '#e8f5fc', '#dff4ff', '#cce7f5', '#172c3d', '#536e80', '#687f8d', '#cfe4ef', '#b6d2e0', '#287cab', '#287cab', '#ffffff'],
  'sky-dark': ['#111e2a', '#0d1822', '#203344', '#344d60', '#e8f5ff', '#a8c0d0', '#8aa4b5', '#293e4e', '#405b6c', '#86c8f2', '#8acdef', '#102b3d'],
  'wave-light': ['#eefaff', '#e5f6fc', '#d7f2fc', '#c1e7f5', '#173247', '#4c7185', '#6990a4', '#cee8f2', '#a8d0df', '#287ea7', '#287fa8', '#ffffff'],
  'holiday-light': ['#fff8ed', '#fff1e3', '#d7efe4', '#bce4d1', '#33262c', '#634750', '#795461', '#eacfc8', '#d39a9f', '#a32446', '#ad2145', '#ffffff'],
  'holiday-dark': ['#13182b', '#171e31', '#204039', '#2d5047', '#fff3dc', '#e2cfc1', '#c1aba6', '#3a4850', '#50645f', '#ffc879', '#ff9fae', '#301321'],
  'wave-dark': ['#0c1c2a', '#0a1925', '#173548', '#275169', '#e5f7ff', '#a5c5d6', '#83a8bb', '#244458', '#3a6478', '#87cfe9', '#89d4ee', '#0b2b3c'],
};

const NAMES = ['bg', 'bg-2', 'bg-3', 'bg-4', 'text', 'text-2', 'text-3', 'line', 'line-2', 'link', 'accent', 'accent-ink'];

export function applyMenuTheme(node: HTMLElement, theme: MenuThemeId): void {
  const values = PALETTES[theme] ?? PALETTES.default;
  NAMES.forEach((name, index) => node.style.setProperty(`--wm-${name}`, values[index]!));
  const dark = !isLightTheme(theme);
  node.dataset.wmMenuTheme = theme;
  node.style.setProperty('--wm-good', dark ? '#3ddc84' : '#1e8e3e');
  node.style.setProperty('--wm-bad', dark ? '#ff6961' : '#d93025');
  node.style.setProperty('--wm-scroll-track', values[1]!);
  node.style.setProperty('--wm-scroll-thumb', values[6]!);
  node.style.colorScheme = dark ? 'dark' : 'light';
}
