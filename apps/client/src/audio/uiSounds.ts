import { playSound, soundRequests } from './engine';

/** What counts as a control of the interface. */
const CONTROL = 'button, a, summary, input[type="checkbox"], select';

/** Disabled, or a tile that only keeps its tooltip. */
const isOff = (control: Element) => control.matches(':disabled, [aria-disabled]');

const controlOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest(CONTROL) : null;

/**
 * Sounds of the interface as a whole, from one place instead of every component: a
 * click on any control, a quiet tick on hovering a button, and opening or closing a
 * folding panel. A control whose own handler asks for a sound (an order, a refusal)
 * gets that one instead of the click. Disabled buttons send no click, so stay quiet.
 */
export function attachUiSounds(): () => void {
  let requestsBefore = 0;
  const beforeClick = () => (requestsBefore = soundRequests());
  // Runs after the controls' own handlers (React listens below the window).
  const afterClick = (event: MouseEvent) => {
    const control = controlOf(event.target);
    if (!control || isOff(control) || soundRequests() !== requestsBefore) return;
    // A folding panel sounds as it opens or closes.
    if (control.tagName !== 'SUMMARY') playSound('uiClick');
  };
  const onToggle = (event: Event) => {
    if (event.target instanceof HTMLDetailsElement) {
      playSound(event.target.open ? 'uiOpen' : 'uiClose');
    }
  };
  const onOver = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button || isOff(button)) return;
    // Moving between a button's own parts isn't entering it again.
    if (event.relatedTarget instanceof Node && button.contains(event.relatedTarget)) return;
    playSound('uiHover');
  };

  window.addEventListener('click', beforeClick, true);
  window.addEventListener('click', afterClick);
  // `toggle` doesn't bubble.
  document.addEventListener('toggle', onToggle, true);
  window.addEventListener('pointerover', onOver);
  return () => {
    window.removeEventListener('click', beforeClick, true);
    window.removeEventListener('click', afterClick);
    document.removeEventListener('toggle', onToggle, true);
    window.removeEventListener('pointerover', onOver);
  };
}
