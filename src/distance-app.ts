import { wireBoxes } from './boxes.ts';
import { formatDistance, solveDistance } from './distance.ts';
import { keepDigits } from './format.ts';
import type { Goal } from './pace.ts';
import { type Locale, STRINGS } from './strings.ts';

// The build writes one page per language, with its text already in place.
const locale = document.documentElement.lang as Locale;
const t = STRINGS[locale];

const message = document.getElementById('message')!;
const result = document.querySelector('#result > :first-child')!;

// Each box keeps what was typed in it; neither is worked out from the other.
const digits: Record<Goal['kind'], string> = { time: '10000', pace: '500' };

const boxes = wireBoxes((box) => {
  digits[box.kind] = keepDigits(box.field.value, box.kind);
  render();
  boxes.syncSelection();
}, t.perKm);

render();

function render(): void {
  const solved = solveDistance(digits);
  for (const kind of ['time', 'pace'] as const) {
    boxes.show(boxes[kind], digits[kind]);
    boxes[kind].field.setAttribute(
      'aria-invalid',
      String(!solved.ok && solved.error[kind] === 'out-of-range'),
    );
  }
  const outOfRange = !solved.ok && Object.values(solved.error).includes('out-of-range');
  message.textContent = outOfRange ? t['out-of-range'] : '';
  result.textContent = solved.ok ? formatDistance(solved.value, locale) : '–';
}
