import { defineConfig } from 'wxt';

export default defineConfig({
  manifestVersion: 3,
  hooks: {
    'entrypoints:found': (wxt, entries) => {
      if (wxt.config.browser !== 'edge') return;
      const telegram = entries.findIndex(entry => entry.name === 'telegram');
      if (telegram !== -1) entries.splice(telegram, 1);
    },
  },
  zip: {
    excludeSources: ['store/**'],
  },
  manifest: ({ browser }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'ru',
    permissions: ['storage', 'alarms', 'notifications', ...(browser === 'firefox' ? [] : ['offscreen'])],
    host_permissions: ['https://funpay.com/*'],
    ...(browser !== 'edge' && { optional_host_permissions: ['https://api.telegram.org/*'] }),
    action: { default_title: 'SkyMan' },
    web_accessible_resources: [{ resources: ['brand/*', 'banks/*', 'icons/*', 'sounds/ui-*.mp3'], matches: ['https://funpay.com/*'] }],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'skyman@local',
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'], optional: ['personalCommunications', 'personallyIdentifyingInfo', 'websiteContent'] },
        },
        gecko_android: { strict_min_version: '142.0' },
      },
    }),
  }),
});
