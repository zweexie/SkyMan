import { menuSoundsItem } from '../../lib/storage';

export function mountMenuSounds(surface: HTMLElement, toggle: HTMLButtonElement, slider: HTMLInputElement, amount: HTMLOutputElement) {
  function audio(name: 'click' | 'switch') {
    const file = `/sounds/ui-${name}.mp3` as Parameters<typeof browser.runtime.getURL>[0];
    return new Audio(browser.runtime.getURL(file));
  }

  const clips = { click: audio('click'), switch: audio('switch') };
  let active: HTMLAudioElement | undefined;
  let settings = menuSoundsItem.fallback;

  function play(type: keyof typeof clips) {
    if (!settings.enabled || settings.volume <= 0) return;
    active?.pause();
    active = clips[type];
    active.currentTime = 0;
    active.volume = settings.volume / 100;
    void active.play().catch(() => {});
  }

  function paint(next: typeof settings) {
    settings = next;
    toggle.setAttribute('aria-checked', String(settings.enabled));
    slider.disabled = !settings.enabled;
    slider.value = String(settings.volume);
    amount.textContent = settings.volume + '%';
    if (!settings.enabled || settings.volume === 0) active?.pause();
    else if (active) active.volume = settings.volume / 100;
  }

  paint(settings);
  menuSoundsItem.watch(paint);
  const ready = menuSoundsItem.getValue().then(paint);
  toggle.addEventListener('click', () => {
    paint({ ...settings, enabled: !settings.enabled });
    if (settings.enabled) play('switch');
    void menuSoundsItem.setValue(settings);
  });
  slider.addEventListener('input', () => paint({ ...settings, volume: slider.valueAsNumber }));
  slider.addEventListener('change', () => {
    void menuSoundsItem.setValue(settings);
    play('click');
  });

  surface.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest('button, a[href], summary, [role="button"], [role="tab"]');
    if (!control || control === toggle || control.matches(':disabled, [aria-disabled="true"], [role="tab"][aria-selected="true"], [role="radio"][aria-checked="true"]')) return;
    play(control.matches('[role="switch"], [role="checkbox"]') ? 'switch' : 'click');
  }, { capture: true });
  surface.addEventListener('change', event => {
    if (event.target instanceof HTMLInputElement && event.target.type === 'checkbox') play('switch');
  }, { capture: true });
  return ready;
}
