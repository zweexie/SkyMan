import { el } from '../../lib/format';
import { setIcon } from '../../lib/icons';

let nextList = 0;

export function styledSelect(select: HTMLSelectElement): HTMLElement {
  const supportsPopover = typeof HTMLElement.prototype.showPopover === 'function';

  const wrap = el('div', 'wm-select-wrap');
  const trigger = el('button', select.className + ' wm-select-trigger');
  trigger.type = 'button';
  trigger.disabled = select.disabled;
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const label = el('span', 'wm-select-label');
  const caret = el('span', 'wm-select-caret');
  setIcon(caret, 'caret');
  trigger.append(label, caret);

  const list = el('div', 'wm-select-list');
  list.id = 'wm-select-' + ++nextList;
  if (supportsPopover) list.popover = 'manual';
  else list.hidden = true;
  list.setAttribute('role', 'listbox');
  const name = select.getAttribute('aria-label') ?? 'Выбор';
  list.setAttribute('aria-label', name);
  trigger.setAttribute('aria-controls', list.id);
  const options: HTMLButtonElement[] = [];
  let dismissListeners: AbortController | undefined;
  let attachmentObserver: MutationObserver | undefined;
  let visibilityObserver: IntersectionObserver | undefined;

  let animation: Animation | undefined;
  let expanded = false;
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function close(immediate = false) {
    if (!expanded) return;
    expanded = false;
    trigger.setAttribute('aria-expanded', 'false');
    dismissListeners?.abort();
    attachmentObserver?.disconnect();
    visibilityObserver?.disconnect();
    animation?.cancel();
    list.inert = true;
    const hide = () => {
      if (expanded) return;
      if (supportsPopover && list.matches(':popover-open')) list.hidePopover();
      if (!supportsPopover) {
        list.hidden = true;
        list.remove();
      }
      animation?.cancel();
      animation = undefined;
    };
    if (immediate || reducedMotion() || !list.isConnected) {
      hide();
      return;
    }
    animation = list.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(4px) scale(.985)' }],
      { duration: 150, easing: 'ease-in', fill: 'forwards' },
    );
    animation.onfinish = hide;
  }
  function sync() {
    label.textContent = select.selectedOptions[0]?.textContent ?? '';
    trigger.setAttribute('aria-label', name + ': ' + label.textContent);
    options.forEach((option, index) => option.setAttribute('aria-selected', String(index === select.selectedIndex)));
  }

  function buildOptions() {
    list.replaceChildren();
    options.length = 0;
    let group: HTMLOptGroupElement | null = null;
    for (const [index, item] of Array.from(select.options).entries()) {
      if (item.parentElement instanceof HTMLOptGroupElement && item.parentElement !== group) {
        group = item.parentElement;
        list.append(el('div', 'wm-select-group', group.label));
      }
      const option = el('button', 'wm-select-option', item.textContent ?? '');
      option.type = 'button';
      option.tabIndex = -1;
      option.disabled = item.disabled || Boolean(item.closest('optgroup')?.disabled);
      option.setAttribute('role', 'option');
      option.addEventListener('click', () => {
        const change = select.selectedIndex !== index;
        select.selectedIndex = index;
        sync();
        close();
        trigger.focus({ preventScroll: true });
        if (change) {
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      options.push(option);
      list.append(option);
    }
    sync();
  }

  function positionList() {
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(innerWidth - 16, Math.max(rect.width, 205));
    const below = innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const opensUp = below < 190 && above > below;
    list.style.width = width + 'px';
    list.style.left = Math.max(8, Math.min(rect.left, innerWidth - width - 8)) + 'px';
    list.style.maxHeight = Math.max(64, Math.min(300, opensUp ? above : below)) + 'px';
    list.style.top = opensUp ? 'auto' : rect.bottom + 5 + 'px';
    list.style.bottom = opensUp ? innerHeight - rect.top + 5 + 'px' : 'auto';
  }

  function open() {
    if (trigger.disabled || expanded) return;
    expanded = true;
    animation?.cancel();
    buildOptions();
    positionList();
    list.inert = false;
    const host = trigger.closest('dialog') ?? document.body;
    if (supportsPopover) {
      if (!list.matches(':popover-open')) list.showPopover();
    } else {
      host.append(list);
      list.classList.add('wm-select-floating');
      list.hidden = false;
    }
    trigger.setAttribute('aria-expanded', 'true');
    if (!reducedMotion()) {
      animation = list.animate(
        [{ opacity: 0, transform: 'translateY(4px) scale(.985)' }, { opacity: 1, transform: 'none' }],
        { duration: 165, easing: 'cubic-bezier(.2,.75,.3,1)' },
      );
    }
    dismissListeners = new AbortController();
    const { signal } = dismissListeners;
    document.addEventListener('pointerdown', event => {
      const path = event.composedPath();
      if (!path.includes(trigger) && !path.includes(list)) close();
    }, { capture: true, signal });
    window.addEventListener('resize', positionList, { signal });
    window.addEventListener('blur', () => close(true), { signal });
    const scope = trigger.getRootNode();
    scope.addEventListener('scroll', event => {
      if (event.target !== list) positionList();
    }, { capture: true, signal });
    attachmentObserver = new MutationObserver(() => {
      if (!trigger.isConnected || !trigger.getClientRects().length || (host instanceof HTMLDialogElement && !host.open)) close(true);
    });
    attachmentObserver.observe(host, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open'] });
    visibilityObserver = new IntersectionObserver(entries => {
      if (entries.some(entry => !entry.isIntersecting || !entry.intersectionRatio)) close(true);
    });
    visibilityObserver.observe(trigger);
    const selected = options[select.selectedIndex];
    const focused = selected?.disabled ? options.find(option => !option.disabled) : selected;
    focused?.focus({ preventScroll: true });
    if (focused) {
      const offset = focused.offsetTop;
      if (offset + focused.offsetHeight > list.clientHeight) list.scrollTop = offset;
    }
  }

  trigger.addEventListener('click', () => expanded ? close() : open());
  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open();
  });
  list.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      trigger.focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Tab') {
      close();
      trigger.focus({ preventScroll: true });
      return;
    }
    const enabled = options.filter(option => !option.disabled);
    const index = enabled.indexOf(event.target as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const next = step ? enabled[(index + step + enabled.length) % enabled.length]
      : event.key === 'Home' ? enabled[0]
      : event.key === 'End' ? enabled.at(-1)
      : event.key.length === 1 && event.key !== ' ' ? enabled.find(option => option.textContent?.toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase())) : undefined;
    if (!next) return;
    event.preventDefault();
    next.focus({ preventScroll: true });
    const offset = next.offsetTop;
    if (offset < list.scrollTop) list.scrollTop = offset;
    else if (offset + next.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = offset + next.offsetHeight - list.clientHeight;
    }
  });
  sync();
  new MutationObserver(sync).observe(select, { childList: true, subtree: true });
  select.addEventListener('wm-select-sync', sync);
  select.hidden = true;
  wrap.append(select, trigger, list);
  return wrap;
}
