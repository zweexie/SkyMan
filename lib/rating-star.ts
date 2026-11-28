import { makeIcon } from './icons';

export function appendStarText(node: HTMLElement, text: string): void {
  for (const part of text.split(/([★☆])/)) {
    if (part !== '★' && part !== '☆') {
      node.append(part);
      continue;
    }
    const icon = makeIcon(node, part === '★' ? 'rating-filled' : 'rating-outline');
    icon.classList.add('wm-rating-star');
    icon.style.width = '.9em';
    icon.style.height = '.9em';
    icon.style.verticalAlign = '-.08em';
    icon.setAttribute('role', 'img');
    icon.removeAttribute('aria-hidden');
    icon.setAttribute('aria-label', part === '★' ? 'звезда' : 'пустая звезда');
    node.append(icon);
  }
}
