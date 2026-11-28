export const PRIVATE_TEXT_MODES = [
  { id: 'blur', label: 'Размытие' },
  { id: 'questions', label: 'Знаки вопроса' },
  { id: 'dots', label: 'Точки' },
  { id: 'bar', label: 'Сплошная плашка' },
] as const;

export const PRIVATE_AVATAR_MODES = [
  { id: 'blur', label: 'Размытие в границах аватарки' },
  { id: 'white', label: 'Белая заглушка' },
  { id: 'neutral', label: 'Серая заглушка' },
  { id: 'blank', label: 'Скрыть изображение' },
] as const;

export const PRIVATE_AUDIENCES = [
  { id: 'self', label: 'Только мои данные' },
  { id: 'all', label: 'Данные всех участников' },
] as const;

export type PrivacyStyle = {
  audience: (typeof PRIVATE_AUDIENCES)[number]['id'];
  text: (typeof PRIVATE_TEXT_MODES)[number]['id'];
  avatar: (typeof PRIVATE_AVATAR_MODES)[number]['id'];
  hideAmounts: boolean;
};

export function privacyStyle(value?: Partial<PrivacyStyle> | null): PrivacyStyle {
  return {
    audience: value?.audience === 'all' ? 'all' : 'self',
    text: PRIVATE_TEXT_MODES.find((mode) => mode.id === value?.text)?.id ?? 'blur',
    avatar: PRIVATE_AVATAR_MODES.find((mode) => mode.id === value?.avatar)?.id ?? 'blur',
    hideAmounts: value?.hideAmounts !== false,
  };
}

export function applyPrivacyStyle(target: HTMLElement, active: boolean, value?: PrivacyStyle) {
  const mode = privacyStyle(value);
  target.toggleAttribute('data-wm-privacy', active);
  target.dataset.wmPrivateAudience = mode.audience;
  target.dataset.wmPrivateText = mode.text;
  target.dataset.wmPrivateAvatar = mode.avatar;
  target.toggleAttribute('data-wm-private-amounts', active && mode.hideAmounts);
}
