import { appendStarText } from './rating-star';
import { dismissOnBackdrop } from './dialog-backdrop';
import { applyMenuTheme } from './menu-theme';
import { menuThemeItem } from './storage';

export type ConfirmOptions = {
  title: string;
  text?: string;
  points?: string[];
  confirm: string;
  cancel?: string;
  danger?: boolean;
};

const STYLE = `
:host { all: initial; }
dialog {
  box-sizing: border-box;
  width: min(460px, calc(100vw - 32px));
  padding: 22px 22px 18px;
  border: 0;
  border-radius: 16px;
  background: var(--wm-bg, #fff);
  color: var(--wm-text, #1f2126);
  box-shadow: 0 18px 50px rgb(0 0 0 / 0.35);
  font: 15px/1.5 'Graphik', 'Helvetica Neue', Helvetica, Arial, sans-serif;
}
dialog::backdrop { background: rgb(0 0 0 / 0.5); }
@media (prefers-reduced-motion: no-preference) {
  dialog[open] { animation: confirm-in 180ms ease-out both; }
  dialog[open]::backdrop { animation: backdrop-in 180ms ease-out both; }
  dialog[open].closing { animation: confirm-out 140ms ease-in both; }
  dialog[open].closing::backdrop { animation: backdrop-out 140ms ease-in both; }
  @keyframes confirm-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
  @keyframes confirm-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(5px) scale(.98); } }
  @keyframes backdrop-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes backdrop-out { from { opacity: 1; } to { opacity: 0; } }
}
h2 { margin: 0 0 8px; font-size: 19px; font-weight: 700; line-height: 1.3; }
p { margin: 0 0 10px; color: var(--wm-text-2, #5f6269); }
ul { margin: 0 0 12px; padding-left: 20px; }
li { margin: 2px 0; overflow-wrap: anywhere; }
.actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
button {
  min-height: 42px;
  padding: 0 18px;
  border: 0;
  border-radius: 10px;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.cancel { background: var(--wm-bg-3, #eef0f3); color: var(--wm-text, #1f2126); }
.ok { background: var(--wm-link, #2f78c4); color: #fff; }
.ok.danger { background: var(--wm-bad, #d93025); }
button:focus-visible { outline: 2px solid var(--wm-link, #2f78c4); outline-offset: 2px; }
`;

export async function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const menuTheme = await menuThemeItem.getValue();
  return new Promise((resolve) => {
    const host = document.createElement('div');
    applyMenuTheme(host, menuTheme);
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    const dialog = document.createElement('dialog');
    const title = document.createElement('h2');
    title.textContent = options.title;
    dialog.append(title);
    if (options.text) {
      const text = document.createElement('p');
      text.textContent = options.text;
      dialog.append(text);
    }
    if (options.points?.length) {
      const list = document.createElement('ul');
      for (const point of options.points) {
        const item = document.createElement('li');
        appendStarText(item, point);
        list.append(item);
      }
      dialog.append(list);
    }
    const actions = document.createElement('div');
    actions.className = 'actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'cancel';
    cancel.textContent = options.cancel ?? 'Отмена';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = options.danger ? 'ok danger' : 'ok';
    ok.textContent = options.confirm;
    actions.append(cancel, ok);
    dialog.append(actions);
    root.append(style, dialog);
    document.body.append(host);
    let answered = false;
    const finish = (value: boolean) => {
      if (answered) {
        return;
      }
      answered = true;
      const complete = () => {
        dialog.close();
        host.remove();
        resolve(value);
      };
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        complete();
      } else {
        dialog.classList.add('closing');
        window.setTimeout(complete, 140);
      }
    };
    cancel.addEventListener('click', () => finish(false));
    ok.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(false);
    });
    dismissOnBackdrop(dialog, () => finish(false));
    dialog.showModal();
    cancel.focus();
  });
}

