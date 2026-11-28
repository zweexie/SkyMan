export function changeSiteAppearance(change: () => void, animate = true): Promise<void> {
  if (animate && document.visibilityState === 'visible' && document.readyState !== 'loading' &&
      typeof document.startViewTransition === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const transition = document.startViewTransition(change);
    void transition.finished.catch(() => {});
    return transition.updateCallbackDone;
  }
  change();
  return Promise.resolve();
}
