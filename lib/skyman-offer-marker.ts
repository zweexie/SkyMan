import { withSkyManMarker } from './skyman-marker.ts';

export function offerMarkerUpdates(form: HTMLFormElement) {
  const changes: { field: HTMLInputElement | HTMLTextAreaElement; value: string }[] = [];
  if (!form.classList.contains('form-offer-editor') || !form.querySelector('input[name="csrf_token"][value]')) return changes;
  for (const field of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input[name^="fields[summary]["], textarea[name^="fields[summary]["]',
  )) {
    if (!/^fields\[summary\]\[(?:ru|en|uk)\]$/.test(field.name) || field.disabled || field.readOnly ||
        (field instanceof HTMLInputElement && field.type !== 'text')) continue;
    const value = withSkyManMarker(field.value, field.maxLength);
    if (value !== field.value) changes.push({ field, value });
  }
  return changes;
}
