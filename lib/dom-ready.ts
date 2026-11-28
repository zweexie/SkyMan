export function whenParsed(selector: string, callback: () => void) {
  if (document.querySelector(selector) || document.readyState !== 'loading') {
    callback();
    return;
  }
  const finish = () => {
    observer.disconnect();
    document.removeEventListener('DOMContentLoaded', finish);
    callback();
  };
  const observer = new MutationObserver(() => {
    if (document.querySelector(selector)) finish();
  });
  observer.observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', finish, { once: true });
}

export function domReady(): Promise<void> {
  return document.readyState === 'loading' ? new Promise(resolve => {
    document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
  }) : Promise.resolve();
}
