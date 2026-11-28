export const NICK_MODES = ['off', 'solid', 'gradient', 'flow2', 'flow3'] as const;
export type Cosmetics = {
  mode: typeof NICK_MODES[number];
  colors: [string, string, string];
  seconds: number;
};

export const DEFAULT_COSMETICS: Cosmetics = {
  mode: 'off', colors: ['#38a5fa', '#a66bea', '#1abb99'], seconds: 6,
};

export const validColor = (value: unknown): value is string => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);

export function colorToHsl(hex: string): [number, number, number] {
  const rgb = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
  const [r, g, b] = rgb as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const delta = max - min;
  if (!delta) return [0, 0, light * 100];
  const hue = max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return [(hue * 60 + 360) % 360, delta / (1 - Math.abs(2 * light - 1)) * 100, light * 100];
}

export function hslToColor(hue: number, saturation: number, lightness: number): string {
  const light = lightness / 100;
  const amplitude = saturation / 100 * Math.min(light, 1 - light);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const value = light - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return '#' + channel(0) + channel(8) + channel(4);
}

export function cosmetics(value?: Partial<Cosmetics> | null): Cosmetics {
  const color = (index: 0 | 1 | 2) => {
    const selected = value?.colors?.[index];
    return validColor(selected) ? selected : DEFAULT_COSMETICS.colors[index];
  };
  return {
    mode: value?.mode && NICK_MODES.includes(value.mode) ? value.mode : 'off',
    colors: [color(0), color(1), color(2)],
    seconds: typeof value?.seconds === 'number' && Number.isFinite(value.seconds) ? Math.min(16, Math.max(2, value.seconds)) : 6,
  };
}

export function applyCosmetics(root: HTMLElement, value: Cosmetics) {
  root.dataset.wmNickMode = value.mode;
  value.colors.forEach((color, index) => root.style.setProperty(`--wm-nick-${index + 1}`, color));
  root.style.setProperty('--wm-nick-seconds', `${value.seconds}s`);
}
