import '../../assets/holiday.css';
import '../../assets/privacy.css';
import '../../assets/select.css';
import '../../assets/cosmetics.css';
import './style.css';
import { mountSettings } from './settings';
import { mountWindow } from './window';
import { SETTINGS_HASH } from '../../lib/funpay';

export default defineContentScript({
  matches: ['https://funpay.com/*'],
  runAt: 'document_end',
  cssInjectionMode: 'ui',
  main(ctx) {
    let pending: Promise<ReturnType<typeof mountWindow>> | undefined;
    const open = async (tab?: string) => {
      pending ??= createShadowRootUi(ctx, {
        name: 'skyman-settings',
        position: 'inline',
        anchor: 'body',
        append: 'last',
        inheritStyles: true,
        onMount: (container) => mountWindow(container, mountSettings),
      }).then((ui) => {
        ui.mount();
        return ui.mounted!;
      }).catch((error: unknown) => {
        pending = undefined;
        throw error;
      });
      await (await pending).open(tab);
    };

    browser.runtime.onMessage.addListener((message: { type?: string; tab?: string }, sender, reply) => {
      if (sender.id !== browser.runtime.id || message.type !== 'open-settings') return;
      void open(message.tab).then(() => reply(true), () => reply(false));
      return true;
    });

    const openFromHash = () => {
      const [hash, tab] = location.hash.split(':');
      if (hash !== SETTINGS_HASH) return;
      history.replaceState(history.state, '', location.pathname + location.search);
      void open(tab).catch((error) => console.warn('SkyMan settings', error));
    };
    ctx.addEventListener(document, 'click', (event: MouseEvent) => {
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a');
      if (!link || link.hash !== SETTINGS_HASH || link.origin !== location.origin || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      void open();
    });
    ctx.addEventListener(window, 'hashchange', openFromHash);
    openFromHash();
  },
});
