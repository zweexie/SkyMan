import { loadOfferForm } from './bulk-lots.ts';
import { el } from './format.ts';
import { FUNPAY_ORIGIN, parseAppDataJson } from './funpay.ts';
import { SKYMAN_MARKER } from './skyman-marker.ts';

async function ownOffers(current: string) {
  const raw = document.body.getAttribute('data-app-data');
  const userId = raw ? parseAppDataJson(raw)?.userId : null;
  if (!userId) throw new Error('Войдите в FunPay, чтобы загрузить свои лоты.');
  const response = await fetch(`${FUNPAY_ORIGIN}/users/${userId}/`, { credentials: 'include' });
  if (!response.ok) throw new Error(`Не удалось загрузить лоты (HTTP ${response.status}).`);
  const profile = new DOMParser().parseFromString(await response.text(), 'text/html');
  const offers = new Map<string, string>();
  for (const row of profile.querySelectorAll<HTMLAnchorElement>('.offer a.tc-item[href]')) {
    const url = new URL(row.getAttribute('href')!, FUNPAY_ORIGIN);
    if (url.origin !== FUNPAY_ORIGIN || !/\/lots\/(?:offer|offerEdit)\/?$/.test(url.pathname)) continue;
    const id = url.searchParams.get('offer') ?? url.searchParams.get('id');
    if (!id || !/^\d+$/.test(id) || id === current) continue;
    const title = row.querySelector('.tc-desc-text, .tc-desc')?.textContent?.replaceAll(SKYMAN_MARKER, '').trim() || `Лот #${id}`;
    const section = row.closest('.offer')?.querySelector('h3')?.textContent?.trim();
    offers.set(id, section ? `${title} · ${section}` : title);
  }
  return [...offers];
}

const GROUPS = [
  ['summary', 'Краткое описание', true], ['desc', 'Подробное описание', true],
  ['payment_msg', 'Сообщение после оплаты', true], ['en', 'Английский: существующий текст источника', false],
  ['price', 'Цена', true], ['amount', 'Наличие', true], ['parameters', 'Параметры этого раздела', false],
] as const;

export function readLocalizedImport(data: FormData, name: string, selected: ReadonlySet<string>) {
  const match = /^fields\[(summary|desc|payment_msg)\]\[(ru|en)\]$/.exec(name);
  if (!match || !selected.has(match[1]!) || (match[2] === 'en' && !selected.has('en'))) return null;
  const value = data.get(name);
  const clean = typeof value === 'string' ? value.replaceAll(SKYMAN_MARKER, '') : '';
  return { group: match[1]!, locale: match[2]!, value: clean.trim() ? clean : null };
}

export function mountOfferImport(form: HTMLFormElement, bar: HTMLElement, status: HTMLElement, nodeId: string, offerId: string) {
  const toggle = el('button', 'wm-en-button', 'Импортировать лот');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  bar.insertBefore(toggle, status);

  const fold = el('div', 'wm-offer-import');
  fold.id = 'wm-offer-import';
  fold.inert = true;
  toggle.setAttribute('aria-controls', fold.id);
  const clip = el('div', 'wm-offer-import-clip');
  const panel = el('div', 'wm-offer-import-panel');
  const search = el('input', 'form-control');
  search.type = 'search';
  search.placeholder = 'Поиск по своим лотам';
  search.setAttribute('aria-label', search.placeholder);
  const selectedLot = el('div', 'wm-offer-import-selected', 'Лот не выбран');
  selectedLot.setAttribute('aria-live', 'polite');
  const resultsWrap = el('div', 'wm-offer-import-results-wrap');
  resultsWrap.inert = true;
  const results = el('div', 'wm-offer-import-results');
  results.setAttribute('role', 'radiogroup');
  results.setAttribute('aria-label', 'Лот-источник');
  resultsWrap.append(results);
  const resultStatus = el('div', 'wm-offer-import-result-status');
  resultStatus.setAttribute('role', 'status');
  const choices = el('div', 'wm-offer-import-fields');
  const groups = Object.fromEntries(GROUPS.map(([key, label, checked]) => {
    const field = el('input');
    field.type = 'checkbox';
    field.checked = checked;
    const row = el('label');
    const indicator = el('span', 'wm-offer-import-check');
    indicator.setAttribute('aria-hidden', 'true');
    row.append(field, indicator, el('span', '', label));
    choices.append(row);
    return [key, field];
  })) as Record<(typeof GROUPS)[number][0], HTMLInputElement>;
  const apply = el('button', 'wm-en-button', 'Вставить в форму');
  apply.type = 'button';
  apply.disabled = true;
  const message = el('span', 'wm-calc-note');
  message.setAttribute('role', 'status');
  const actions = el('div', 'wm-offer-import-fields');
  actions.append(apply, message);
  panel.append(search, resultsWrap, resultStatus, selectedLot, el('div', 'wm-offer-import-caption', 'Отметьте поля для импорта'), choices, actions);
  clip.append(panel);
  fold.append(clip);
  bar.after(fold);

  let offers: [string, string][] | undefined;
  let revision = 0;
  let busy = false;
  let selectedId = '';
  const resultRows = new Map<string, HTMLLabelElement>();
  let displayed: string[] = [];
  const canApply = () => {
    apply.disabled = busy || !selectedId || !GROUPS.some(([key]) => key !== 'en' && groups[key].checked);
  };
  function renderOffers() {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = (offers ?? []).filter(([id, title]) => (id + ' ' + title).toLocaleLowerCase().includes(query));
    const ids = matches.map(([id]) => id);
    if (ids.length !== displayed.length || ids.some((id, index) => id !== displayed[index])) {
      const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const visible = new Set(ids);
      for (const id of displayed) {
        if (!visible.has(id)) resultRows.get(id)!.remove();
      }
      const existing = new Set(displayed);
      let cursor = results.firstElementChild;
      for (const [id, title] of matches) {
        let row = resultRows.get(id);
        if (!row) {
          row = el('label', 'wm-offer-import-result');
          const radio = el('input');
          radio.type = 'radio';
          radio.name = 'wm-offer-import-source';
          radio.value = id;
          radio.setAttribute('form', 'wm-offer-import-no-form');
          row.append(radio, el('span', '', title));
          resultRows.set(id, row);
        }
        const radio = row.querySelector('input')!;
        if (radio.checked !== (id === selectedId)) radio.checked = id === selectedId;
        if (row === cursor) cursor = row.nextElementSibling;
        else results.insertBefore(row, cursor);
      }
      resultsWrap.style.height = matches.length ? Math.min(results.scrollHeight, 190) + 'px' : '0px';
      if (motion) {
        const bottom = results.getBoundingClientRect().bottom;
        for (const [id] of matches) {
          if (existing.has(id)) continue;
          const row = resultRows.get(id)!;
          if (row.getBoundingClientRect().top > bottom) break;
          row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
        }
      }
      displayed = ids;
    }
    resultsWrap.inert = matches.length === 0;
    resultStatus.textContent = offers ? (matches.length ? `Найдено лотов: ${matches.length}` : 'Лоты не найдены') : 'Загружаю лоты…';
    const chosen = offers?.find(([id]) => id === selectedId);
    selectedLot.textContent = chosen ? `Выбран: ${chosen[1]}` : 'Лот не выбран';
    canApply();
  }
  toggle.addEventListener('click', async () => {
    const open = !fold.hasAttribute('data-open');
    const request = ++revision;
    fold.toggleAttribute('data-open', open);
    fold.inert = !open;
    toggle.setAttribute('aria-expanded', String(open));
    busy = false;
    canApply();
    if (!open || offers) return;
    renderOffers();
    message.textContent = 'Загружаю лоты…';
    try {
      const loaded = await ownOffers(offerId);
      if (request !== revision) return;
      offers = loaded;
      renderOffers();
      message.textContent = offers.length ? '' : 'Сохранённых лотов в профиле не найдено.';
    } catch (error) {
      if (request === revision) {
        resultStatus.textContent = '';
        message.textContent = error instanceof Error ? error.message : 'Не удалось загрузить лоты.';
      }
    }
  });
  search.addEventListener('input', renderOffers);
  results.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== 'radio') return;
    selectedId = target.value;
    const chosen = offers?.find(([id]) => id === selectedId);
    selectedLot.textContent = chosen ? `Выбран: ${chosen[1]}` : 'Лот не выбран';
    canApply();
  });
  choices.addEventListener('change', canApply);

  apply.addEventListener('click', async () => {
    const id = selectedId;
    if (!id || busy) return;
    const request = ++revision;
    const selected = new Set(GROUPS.filter(([key]) => groups[key].checked).map(([key]) => key));
    busy = true;
    canApply();
    message.textContent = 'Читаю поля лота…';
    try {
      const data = await loadOfferForm(id);
      if (request !== revision) return;
      if (typeof data === 'string') throw new Error(data);
      const sameSection = Boolean(nodeId && data.get('node_id') === nodeId);
      let changed = 0;
      const emptyFields = new Set<string>();
      for (const field of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select')) {
        if (!field.name || field.disabled || field.matches('input[type=hidden], input[type=file], input[type=submit], input[type=button]')) continue;
        const localized = /^fields\[(summary|desc|payment_msg)\]\[(ru|en)\]$/.exec(field.name);
        const group = localized?.[1] as 'summary' | 'desc' | 'payment_msg' | undefined;
        const isParameter = sameSection && /^fields\[(?!summary\]|desc\]|payment_msg\]|images\]|secrets\])[\w-]+\]$/.test(field.name);
        if (group ? !selected.has(group) || (localized?.[2] === 'en' && !selected.has('en')) :
          !(field.name === 'price' && selected.has('price')) &&
          !(field.name === 'amount' && selected.has('amount')) &&
          !(isParameter && selected.has('parameters'))) continue;
        const localizedValue = group ? readLocalizedImport(data, field.name, selected) : null;
        const value = group ? localizedValue?.value : data.get(field.name);
        if (typeof value !== 'string') {
          if (group) emptyFields.add(`${GROUPS.find(([key]) => key === group)![1]} (${localized![2]!.toUpperCase()})`);
          continue;
        }
        const clean = group ? value.replaceAll(SKYMAN_MARKER, '') : value;
        if (group && !clean.trim()) {
          emptyFields.add(`${GROUPS.find(([key]) => key === group)![1]} (${localized![2]!.toUpperCase()})`);
          continue;
        }
        if (field instanceof HTMLInputElement && (field.type === 'radio' || field.type === 'checkbox')) {
          const checked = data.getAll(field.name).includes(field.value);
          if (field.checked === checked) continue;
          field.checked = checked;
        } else {
          if (field instanceof HTMLSelectElement && ![...field.options].some(option => option.value === clean && !option.disabled)) continue;
          if (field.value === clean) continue;
          field.value = clean;
        }
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        changed += 1;
      }
      message.textContent = changed ? `Вставлено полей: ${changed}. Проверьте форму перед сохранением.` : 'Выбранные поля совпадают или недоступны.';
      if (emptyFields.size) message.textContent += ` Пустые или отсутствующие поля источника пропущены: ${[...emptyFields].join(', ')}.`;
      if (selected.has('parameters') && !sameSection) message.textContent += ' Параметры другого раздела пропущены.';
    } catch (error) {
      if (request === revision) message.textContent = error instanceof Error ? error.message : 'Не удалось прочитать лот.';
    } finally {
      if (request === revision) {
        busy = false;
        canApply();
      }
    }
  });
}
