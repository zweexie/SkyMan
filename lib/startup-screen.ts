export function showStartupScreen(iconUrl: string) {
  const root = document.documentElement;
  const screen = document.createElement('div');
  screen.className = 'skyman-startup-screen';
  screen.setAttribute('role', 'status');
  screen.setAttribute('aria-label', 'Загрузка SkyMan');
  const logo = document.createElement('img');
  logo.src = iconUrl;
  logo.alt = '';
  screen.append(logo);

  root.setAttribute('data-wm-startup', '');
  root.append(screen);
  // The top layer keeps the fade above FunPay's own overlays.
  if (typeof screen.showPopover === 'function') {
    screen.popover = 'manual';
    try { screen.showPopover(); } catch { screen.removeAttribute('popover'); }
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = performance.now();
  if (!reducedMotion) {
    logo.style.opacity = '0';
    void logo.decode().catch(() => {}).then(() => {
      if (!screen.isConnected) return;
      logo.animate(
        [{ opacity: 0, scale: .86 }, { opacity: 1, scale: 1 }],
        { duration: 220, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'forwards' },
      );
    });
  }

  return async function reveal() {
    try {
      if (!reducedMotion) {
        const remaining = 340 - (performance.now() - started);
        if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
        root.setAttribute('data-wm-startup', 'leaving');
        await screen.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 260, easing: 'ease-in-out', fill: 'forwards',
        }).finished;
      }
    } catch {
      // The page must be revealed even when an animation is interrupted.
    } finally {
      screen.remove();
      root.removeAttribute('data-wm-startup');
    }
  };
}
