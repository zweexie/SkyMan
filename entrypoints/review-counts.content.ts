import '../assets/review-counts.css';
import { featuresItem } from '../lib/features';
import { FUNPAY_ORIGIN } from '../lib/funpay';
import { el } from '../lib/format';
import { makeIcon } from '../lib/icons';
import { parseReviews } from '../lib/rows';
import { changeSiteAppearance } from '../lib/site-transition';

const REVIEW_FORM = '.dyn-table-form[action$="/users/reviews"]';
const SCORES = [5, 4, 3, 2, 1] as const;

function collect(page: ParentNode, reviews: Map<string, number>) {
  for (const { key, rating } of parseReviews(page)) if (rating >= 1 && rating <= 5) reviews.set(key, rating);
}

async function readCounts(userId: string, total: number, signal: AbortSignal) {
  const reviews = new Map<string, number>();
  let page: ParentNode = document;
  const cursors = new Set<string>();
  for (;;) {
    signal.throwIfAborted();
    collect(page, reviews);
    if (reviews.size === total) break;
    const form = page.querySelector<HTMLFormElement>(REVIEW_FORM);
    const cursor = form?.querySelector<HTMLInputElement>('input[name="continue"]')?.value;
    if (reviews.size > total || !cursor || cursors.has(cursor)) return null;
    cursors.add(cursor);
    await new Promise<void>(resolve => setTimeout(resolve, 900));
    signal.throwIfAborted();
    const response = await fetch(`${FUNPAY_ORIGIN}/users/reviews`, {
      method: 'POST', signal,
      headers: { 'x-requested-with': 'XMLHttpRequest' },
      body: new URLSearchParams({ user_id: userId, continue: cursor, filter: '' }),
    });
    if (!response.ok) return null;
    page = new DOMParser().parseFromString(await response.text(), 'text/html');
  }
  const ratings = [...reviews.values()];
  return SCORES.map(score => ratings.filter(rating => rating === score).length);
}

export default defineContentScript({
  matches: ['https://funpay.com/users/*', 'https://funpay.com/en/users/*', 'https://funpay.com/uk/users/*'],
  runAt: 'document_idle',
  async main() {
    const id = location.pathname.match(/\/users\/(\d+)\/?$/)?.[1];
    const anchor = document.querySelector('.profile-header-col-rating > .rating-full-count');
    const count = anchor?.textContent?.match(/\d(?:[\d\u00a0\u202f ]*\d)?/)?.[0];
    if (!id || !anchor || !count) return;
    const total = Number(count.replace(/\s/g, ''));
    if (!Number.isSafeInteger(total) || !total) return;
    const panel = el('div', 'wm-review-counts');
    panel.setAttribute('aria-label', 'Количество отзывов по оценкам');
    let active: AbortController | undefined;
    let cached: number[] | undefined;

    const sync = async (enabled: boolean | undefined, animate = false) => {
      if (enabled && panel.isConnected && !active?.signal.aborted) return;
      active?.abort();
      if (!enabled) {
        await changeSiteAppearance(() => { if (active?.signal.aborted) panel.remove(); }, animate && panel.isConnected);
        return;
      }
      const request = new AbortController();
      active = request;
      await changeSiteAppearance(() => {
        if (request.signal.aborted) return;
        panel.textContent = 'Считаю…';
        anchor.append(panel);
      }, animate);
      if (request.signal.aborted) return;
      const result = cached ?? await readCounts(id, total, request.signal).catch(() => null);
      if (request.signal.aborted) return;
      if (!result) {
        panel.textContent = 'Нет точных данных';
        return;
      }
      cached = result;
      panel.replaceChildren(...SCORES.map((score, index) => {
        const row = el('div', 'wm-review-counts-row');
        row.setAttribute('aria-label', `Оценка ${score} из 5: ${result[index]}`);
        const star = makeIcon(row, 'star');
        star.classList.add('wm-review-counts-star');
        row.append(el('span', '', String(score)), star, el('span', '', result[index]!.toLocaleString('ru-RU')));
        return row;
      }));
    };
    featuresItem.watch((value, previous) => {
      if (Boolean(value.reviewCounts) !== Boolean(previous?.reviewCounts)) void sync(value.reviewCounts, true);
    });
    void sync((await featuresItem.getValue()).reviewCounts);
    window.addEventListener('pagehide', () => active?.abort(), { once: true });
  },
});
