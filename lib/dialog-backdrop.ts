export function dismissOnBackdrop(dialog: HTMLDialogElement, dismiss: () => void) {
  function isBackdrop(event: MouseEvent) {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  }

  let pressedOutside = false;
  dialog.addEventListener('pointerdown', event => {
    pressedOutside = event.isPrimary && event.button === 0 && isBackdrop(event);
  });
  dialog.addEventListener('pointercancel', () => { pressedOutside = false; });
  dialog.addEventListener('click', event => {
    const shouldDismiss = pressedOutside && isBackdrop(event);
    pressedOutside = false;
    if (shouldDismiss) dismiss();
  });
}
