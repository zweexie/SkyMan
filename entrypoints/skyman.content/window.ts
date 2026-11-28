import { el } from '../../lib/format';
import { setIcon } from '../../lib/icons';
import { dismissOnBackdrop } from '../../lib/dialog-backdrop';

export function mountWindow(
  container: HTMLElement,
  mountSettings: (body: HTMLElement, themeSurface: HTMLElement) => { ready: Promise<void>; selectTab(tab?: string): void },
) {
  const dialog = el('dialog', 'sk-window');
  dialog.setAttribute('aria-labelledby', 'sk-window-title');
  const bar = el('header', 'sk-window-bar');
  const title = el('span', '', 'Настройки SkyMan');
  title.id = 'sk-window-title';
  const controls = el('div', 'sk-window-controls');
  const button = (label: string, icon: string) => {
    const control = el('button', 'sk-window-button');
    control.type = 'button';
    control.title = label;
    control.setAttribute('aria-label', label);
    setIcon(control, icon);
    return control;
  };
  const maximize = button('Развернуть', 'window-maximize');
  const close = button('Закрыть', 'window-close');
  close.classList.add('sk-window-close');
  controls.append(maximize, close);
  bar.append(title, controls);
  const body = el('div', 'sk-window-scroll');
  const resize = el('div', 'sk-window-resize');
  resize.setAttribute('aria-hidden', 'true');
  const version = el('span', 'sk-window-version', 'v' + browser.runtime.getManifest().version);
  dialog.append(bar, body, version, resize);
  container.append(dialog);
  const { ready, selectTab } = mountSettings(body, dialog);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;
  let closeTimer = 0;
  let sizeMotion: Animation | undefined;
  const layoutAnimations = new WeakMap<HTMLElement, Animation>();

  function stopMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function dismiss() {
    if (!dialog.open || closeTimer) return;
    stopMotion();
    sizeMotion?.cancel();
    if (reduced()) {
      dialog.close();
      return;
    }
    dialog.classList.add('sk-closing');
    closeTimer = window.setTimeout(() => {
      closeTimer = 0;
      dialog.close();
      dialog.classList.remove('sk-closing');
    }, 145);
  }

  function toggleSize() {
    if (closeTimer) return;
    stopMotion();
    const before = dialog.getBoundingClientRect();
    sizeMotion?.cancel();
    const expanded = dialog.classList.toggle('sk-maximized');
    maximize.title = expanded ? 'Восстановить размер' : 'Развернуть';
    maximize.setAttribute('aria-label', maximize.title);
    maximize.setAttribute('aria-pressed', String(expanded));
    setIcon(maximize, expanded ? 'window-restore' : 'window-maximize');
    if (!reduced() && before.width && before.height) {
      const after = dialog.getBoundingClientRect();
      if (!after.width || !after.height) return;
      const x = before.left - after.left;
      const y = before.top - after.top;
      sizeMotion = dialog.animate([
        { transformOrigin: 'top left', transform: `translate(${x}px, ${y}px) scale(${before.width / after.width}, ${before.height / after.height})` },
        { transformOrigin: 'top left', transform: 'none' },
      ], { duration: 215, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }

  close.addEventListener('click', dismiss);
  maximize.addEventListener('click', toggleSize);
  bar.addEventListener('dblclick', (event) => {
    if (!(event.target as Element).closest('button')) toggleSize();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dismissOnBackdrop(dialog, dismiss);

  function bindPointer(handle: HTMLElement, sizing: boolean) {
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('button') || dialog.classList.contains('sk-maximized')) return;
      stopMotion();
      sizeMotion?.cancel();
      const initial = dialog.getBoundingClientRect();
      const x = event.clientX;
      const y = event.clientY;
      const pointer = event.pointerId;
      let started = false;
      let current = sizing ? [initial.width, initial.height] : [initial.left, initial.top];
      let target = current.slice();
      let last = 0;
      const properties = sizing ? ['width', 'height'] : ['left', 'top'];
      handle.setPointerCapture(pointer);

      const draw = (time: number) => {
        const factor = reduced() ? 1 : 1 - Math.exp(-Math.min(time - (last || time - 16), 40) / (sizing ? 42 : 58));
        last = time;
        current = current.map((value, index) => value + (target[index]! - value) * factor);
        const settled = current.every((value, index) => Math.abs(value - target[index]!) < .2);
        const elements = sizing && !reduced()
          ? [...body.querySelectorAll<HTMLElement>('.wm-head, .wm-nav, .wm-tab, .wm-main, .wm-panel:not([hidden]) :is(.wm-setting, .wm-hero, .wm-btn, .wm-title, .wm-hint, .wm-auto-section)')]
            .filter((node) => node.getClientRects().length)
          : [];
        const before = elements.map((node) => ({ node, rect: node.getBoundingClientRect() }));
        properties.forEach((property, index) => dialog.style.setProperty(property, (settled ? target[index] : current[index]) + 'px'));
        const moved = new Set<HTMLElement>();
        for (const { node, rect } of before) {
          if (layoutAnimations.get(node)?.playState === 'running') continue;
          let parent = node.parentElement;
          while (parent && !moved.has(parent)) parent = parent.parentElement;
          if (parent) continue;
          const after = node.getBoundingClientRect();
          const dx = rect.left - after.left;
          const dy = rect.top - after.top;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) continue;
          moved.add(node);
          layoutAnimations.set(node, node.animate(
            [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
            { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' },
          ));
        }
        frame = settled ? 0 : requestAnimationFrame(draw);
      };

      const move = (next: PointerEvent) => {
        if (next.pointerId !== pointer) return;
        const dx = next.clientX - x;
        const dy = next.clientY - y;
        if (!started) {
          if (Math.hypot(dx, dy) < 4) return;
          started = true;
          dialog.style.left = initial.left + 'px';
          dialog.style.top = initial.top + 'px';
          dialog.style.width = initial.width + 'px';
          dialog.style.height = initial.height + 'px';
          dialog.classList.add('sk-positioned');
        }
        target = sizing
          ? [Math.max(Math.min(620, innerWidth - 24), Math.min(innerWidth - initial.left, initial.width + dx)),
             Math.max(Math.min(350, innerHeight - 24), Math.min(innerHeight - initial.top, initial.height + dy))]
          : [Math.max(0, Math.min(innerWidth - initial.width, initial.left + dx)),
             Math.max(0, Math.min(innerHeight - initial.height, initial.top + dy))];
        if (!frame) {
          last = 0;
          frame = requestAnimationFrame(draw);
        }
      };

      const end = (next: PointerEvent) => {
        if (next.pointerId !== pointer) return;
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('lostpointercapture', end);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('lostpointercapture', end);
    });
  }

  bindPointer(bar, false);
  bindPointer(resize, true);
  let viewportWidth = innerWidth;
  let viewportHeight = innerHeight;
  window.addEventListener('resize', () => {
    if (viewportWidth === innerWidth && viewportHeight === innerHeight) return;
    viewportWidth = innerWidth;
    viewportHeight = innerHeight;
    stopMotion();
    sizeMotion?.cancel();
    dialog.classList.remove('sk-positioned');
    for (const property of ['left', 'top', 'width', 'height']) dialog.style.removeProperty(property);
  });

  return {
    async open(tab?: string) {
      await ready;
      window.clearTimeout(closeTimer);
      closeTimer = 0;
      dialog.classList.remove('sk-closing');
      selectTab(tab);
      if (!dialog.open) dialog.showModal();
    },
  };
}
