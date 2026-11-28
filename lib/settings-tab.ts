import { browser } from '#imports';
import { SETTINGS_URL } from './funpay';

export async function openSettings(tabName = '') {
  const [active] = await browser.tabs.query({ active: true, currentWindow: true });
  const target = active?.url?.startsWith('https://funpay.com/')
    ? active
    : (await browser.tabs.query({ url: 'https://funpay.com/*', currentWindow: true }))[0];
  if (target?.id !== undefined) {
    const opened = await browser.tabs.sendMessage(target.id, { type: 'open-settings', tab: tabName }).catch(() => false);
    if (opened) {
      await browser.tabs.update(target.id, { active: true });
      return;
    }
  }
  const url = target?.url ? new URL(target.url) : new URL(SETTINGS_URL);
  url.hash = new URL(SETTINGS_URL).hash;
  if (tabName) url.hash += ':' + tabName;
  const tab = await browser.tabs.create({ url: url.href });
  return tab;
}
