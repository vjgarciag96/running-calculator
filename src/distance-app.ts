import { clockSpoken, wireBoxes } from './boxes.ts';
import { edit, formatDistance, INITIAL, KINDS, parseDistance, pin, solve } from './distance.ts';
import type { BoxKind } from './format.ts';
import { type Locale, STRINGS } from './strings.ts';

// The build writes one page per language, with its text already in place.
const locale = document.documentElement.lang as Locale;
const t = STRINGS[locale];

const message = document.getElementById('message')!;
const rounded = document.getElementById('rounded')!;

let inputs = INITIAL;

const boxes = wireBoxes(KINDS, (box, typed) => {
  // Roles wait for a composition to end, so a word that will be dropped doesn't make the box it
  // is composed in an input, or blank the Calculated box on the way.
  if (!box.composing) {
    inputs = edit(inputs, box.kind, typed);
  }
  refresh();
}, spoken);

for (const kind of KINDS) {
  pinButton(kind).addEventListener('click', () => {
    inputs = pin(inputs, kind);
    refresh();
  });
}

refresh();

function pinButton(kind: BoxKind): HTMLElement {
  return document.getElementById(`${kind}-pin`)!;
}

function spoken(kind: BoxKind, digits: string): string {
  if (kind !== 'distance') {
    return clockSpoken(kind, digits, t.perKm);
  }
  const hundredths = parseDistance(digits);
  return hundredths.ok ? `${formatDistance(hundredths.value, locale)} ${t.km}` : '';
}

function refresh(): void {
  const solved = solve(inputs);
  for (const kind of KINDS) {
    boxes.show(kind, solved.digits[kind]);
    boxes[kind].field.setAttribute('aria-invalid', String(solved.invalid.includes(kind)));
    document.getElementById(`${kind}-tag`)!.textContent = kind === inputs.calculated
      ? t.calculated
      : '';
    pinButton(kind).setAttribute('aria-pressed', String(kind === inputs.pinned));
  }
  message.textContent = solved.message ? t[solved.message] : '';
  rounded.hidden = inputs.calculated !== 'distance';
  boxes.syncSelection();
}
