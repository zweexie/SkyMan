import { browser } from '#imports';

export const ICONS = {
  sales: 'sales',
  chat: 'chat',
  lots: 'lots',
  balance: 'balance',
  raise: 'raise',
};

export const MARK_MONO_SVG = 'skyman-mono';
export const MARK_SVG = 'skyman-mark';

export const TOOL_ICONS = {
  up: 'up',
  down: 'down',
  trash: 'trash',
  refresh: 'refresh',
  caret: 'caret',
  star: 'star',
  play: 'play',
  close: 'close',
  warning: 'warning',
};

export function iconUrl(name: string): string {
  const path = ('/icons/' + name + '.svg') as Parameters<typeof browser.runtime.getURL>[0];
  return 'url("' + browser.runtime.getURL(path) + '")';
}

export function makeIcon(node: Element, name: string): HTMLElement {
  const icon = node.ownerDocument.createElement('span');
  icon.className = 'wm-svg-icon';
  icon.setAttribute('aria-hidden', 'true');
  const url = iconUrl(name);
  icon.style.cssText = name === 'skyman-mark'
    ? 'background:' + url + ' center / contain no-repeat'
    : 'background-color:currentColor;mask:' + url + ' center / contain no-repeat';
  return icon;
}

export function setIcon(node: Element, name: string) {
  node.replaceChildren(makeIcon(node, name));
}
