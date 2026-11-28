import { AUTO_ALARM, openNotification, runAuto, scheduleAuto } from '../lib/auto';
import { autoSettingsItem, withDefaults } from '../lib/auto-settings';
import type { Message } from '../lib/messages';
import { findTelegramChat, sendTelegram } from '../lib/telegram';
import { checkAccount, currentRun, RAISE_ALARM, rescheduleRaise, runRaise, runRefresh } from '../lib/raise';
import { openSettings } from '../lib/settings-tab';
import { loadSummary } from '../lib/summary';
import { hasTelegramAccess, revokeTelegramAccess } from '../lib/telegram-access';
import { accountItem, autoRaiseItem, blacklistItem, quickBarItem, runningItem } from '../lib/storage';
import { migrateSounds, playSound, soundSource } from '../lib/sound';

const BADGE_ALARM = 'badge';

export default defineBackground(() => {
  runningItem.setValue(false);
  browser.alarms.create(BADGE_ALARM, { periodInMinutes: 2 });

  browser.runtime.onInstalled.addListener(async (details) => {
    if (details.reason === 'install') {
      await openSettings();
    }
    if (details.reason === 'update') {
      const auto = withDefaults(await autoSettingsItem.getValue());
      const sound = await migrateSounds(auto.sound);
      if (sound) {
        await autoSettingsItem.setValue({ ...auto, sound });
      }
      await rescheduleRaise();
    }
  });

  browser.runtime.onUpdateAvailable.addListener(async () => {
    await currentRun();
    browser.runtime.reload();
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === RAISE_ALARM) {
      runRaise(false);
    }
    if (alarm.name === AUTO_ALARM) {
      runAuto();
    }
    if (alarm.name === BADGE_ALARM) {
      refreshBadge();
    }
  });

  async function refreshBadge() {
    if ((await quickBarItem.getValue()) && !(await browser.alarms.get(AUTO_ALARM)) && (await accountItem.getValue())) {
      await loadSummary();
    }
  }

  browser.notifications.onClicked.addListener(openNotification);
  autoSettingsItem.watch(() => {
    scheduleAuto();
    runAuto();
  });
  blacklistItem.watch(() => scheduleAuto());
  scheduleAuto();

  let pokeTimer: ReturnType<typeof setTimeout> | undefined;

  autoRaiseItem.watch((enabled) => {
    if (enabled) {
      runRaise(false);
    } else {
      browser.alarms.clear(RAISE_ALARM);
    }
  });

  browser.runtime.onStartup.addListener(async () => {
    if (await autoRaiseItem.getValue()) {
      runRaise(false);
    }
  });

  browser.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || !message || typeof message !== 'object') return false;
    const reply = (task: Promise<unknown>) => {
      task.then(sendResponse);
      return true;
    };
    switch (message.type) {
      case 'account':
        return reply(accountItem.setValue(message.account));
      case 'check-account':
        return reply(checkAccount());
      case 'raise-now':
        return reply(runRaise(true).then((error) => ({ error })));
      case 'refresh-sections':
        return reply(runRefresh().then((error) => ({ error })));
      case 'reschedule':
        return reply(rescheduleRaise());
      case 'telegram-test':
        if (import.meta.env.EDGE) return false;
        return reply(sendTelegram(message.token, message.chatId, 'SkyMan: уведомления будут приходить сюда').then((error) => ({ error })));
      case 'telegram-find':
        if (import.meta.env.EDGE) return false;
        return reply(findTelegramChat(message.token, message.recipient));
      case 'telegram-access':
        if (import.meta.env.EDGE) return false;
        return reply(hasTelegramAccess());
      case 'telegram-consent':
        if (import.meta.env.EDGE) return false;
        return reply(browser.tabs.create({ url: browser.runtime.getURL('/telegram.html') }).then(() => null));
      case 'telegram-revoke':
        if (import.meta.env.EDGE) return false;
        return reply(revokeTelegramAccess());
      case 'summary':
        return reply(loadSummary());
      case 'sound-preview':
        return reply((async () => {
          try {
            const src = await soundSource(message.id);
            if (!src) return { error: 'Этот звук недоступен.' };
            await playSound(src, message.volume);
            return { error: null };
          } catch {
            return { error: 'Не удалось воспроизвести звук. Проверьте формат файла и настройки звука браузера.' };
          }
        })());
      case 'auto-poke':
        clearTimeout(pokeTimer);
        pokeTimer = setTimeout(runAuto, 2000);
        return false;
      default:
        return false;
    }
  });
});
