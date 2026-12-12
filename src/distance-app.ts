import { clockSpoken, wireBoxes } from './boxes.ts';
import { formatDistance, solveDistance } from './distance.ts';
import type { Goal } from './pace.ts';
import { type Locale, STRINGS } from './strings.ts';

// The build writes one page per language, with its text already in place.
const locale = document.documentElement.lang as Locale;
const t = STRINGS[locale];

const message = document.getElementById('message')!;
const result = document.querySelector('#result > :first-child')!;

// Each box keeps what was typed in it; neither is worked out from the other.
const digits: Record<Goal['kind'], string> = { time: '10000', pace: '500' };

const boxes = wireBoxes(['time', 'pace'], (box, typed) => {
  // The distance waits for a composition to end, so it doesn't blank while a word that will be
  // dropped is being composed.
  if (!box.composing) {
    digits[box.kind] = typed;
  }
  render();
  boxes.syncSelection();
}, (kind, digits) => clockSpoken(kind, digits, t.perKm));

render();

function render(): void {
  const solved = solveDistance(digits);
  for (const kind of ['time', 'pace'] as const) {
    boxes.show(kind, digits[kind]);
    boxes[kind].field.setAttribute(
      'aria-invalid',
      String(!solved.ok && solved.error[kind] === 'out-of-range'),
    );
  }
  const outOfRange = !solved.ok && Object.values(solved.error).includes('out-of-range');
  message.textContent = outOfRange ? t['out-of-range'] : '';
  result.textContent = solved.ok ? formatDistance(solved.value, locale) : '–';
}
