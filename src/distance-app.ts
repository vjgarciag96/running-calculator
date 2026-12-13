import {
  type Box,
  clockSpoken,
  syncSelection,
  wireBox,
  wireBoxes,
  type WiredBox,
} from './boxes.ts';
import {
  DEFAULT_SESSION,
  distanceSpoken,
  edit,
  formatDistance,
  INITIAL,
  KINDS,
  MAX_SEGMENTS,
  pin,
  type SegmentInput,
  solve,
  solveSession,
} from './distance.ts';
import { type BoxKind, formatDuration } from './format.ts';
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
  return kind === 'distance'
    ? distanceSpoken(digits, locale, t.km)
    : clockSpoken(kind, digits, t.perKm);
}

function refresh(): void {
  const solved = solve(inputs);
  for (const kind of KINDS) {
    boxes[kind].show(solved.digits[kind]);
    boxes[kind].field.setAttribute('aria-invalid', String(solved.invalid.includes(kind)));
    document.getElementById(`${kind}-tag`)!.textContent = kind === inputs.calculated
      ? t.calculated
      : '';
    pinButton(kind).setAttribute('aria-pressed', String(kind === inputs.pinned));
  }
  message.textContent = solved.message ? t[solved.message] : '';
  rounded.hidden = inputs.calculated !== 'distance';
  syncSelection();
}

// The session card: segments of a distance at a pace, each with its own boxes.

const list = document.getElementById('segments')!;
const template = document.getElementById('segment')!;
const add = document.getElementById('add') as HTMLButtonElement;
const sessionMessage = document.getElementById('session-message')!;
const totalTime = document.getElementById('session-time')!;
const totalKm = document.querySelector('#session-km > :first-child')!;

type SegmentKind = keyof SegmentInput;

interface Row {
  input: SegmentInput;
  name: Element;
  boxes: Record<SegmentKind, WiredBox<SegmentKind>>;
  time: Element;
  remove: HTMLButtonElement;
}

const rows: Row[] = [];
let made = 0;

DEFAULT_SESSION.forEach((segment) => addRow({ ...segment }));
renderSession();

add.addEventListener('click', () => {
  // The quickest way to add a cool-down or another rep.
  addRow({ distance: '100', pace: rows.at(-1)!.input.pace });
  renderSession();
  // Selected, so the first key replaces the 1.00, as after a tap.
  const { field } = rows.at(-1)!.boxes.distance;
  field.focus();
  field.select();
  syncSelection();
});

function addRow(input: SegmentInput): void {
  // Ids come from a count that never goes back, so a row keeps its ids when rows are renumbered.
  const id = `s${++made}`;
  list.insertAdjacentHTML('beforeend', template.innerHTML.replaceAll('{id}', id));
  const item = list.lastElementChild!;
  const edited = (box: Box<SegmentKind>, digits: string) => {
    // The times wait for a composition to end, so they don't blank while a word that will be
    // dropped is being composed.
    if (!box.composing) {
      input[box.kind] = digits;
    }
    renderSession();
    syncSelection();
  };
  const wire = (kind: SegmentKind, spoken: (digits: string) => string) =>
    wireBox(
      {
        kind,
        field: document.getElementById(`${id}-${kind}`) as HTMLInputElement,
        value: document.getElementById(`${id}-${kind}-value`)!,
      },
      edited,
      spoken,
    );
  const row: Row = {
    input,
    name: item.querySelector('.name')!,
    boxes: {
      distance: wire('distance', (digits) => distanceSpoken(digits, locale, t.km)),
      pace: wire('pace', (digits) => clockSpoken('pace', digits, t.perKm)),
    },
    time: item.querySelector('output')!,
    remove: item.querySelector('button')!,
  };
  row.remove.addEventListener('click', () => {
    const index = rows.indexOf(row);
    rows.splice(index, 1);
    item.remove();
    renderSession();
    // Focus stays where the row was: on the remove button of the row that took its place, or of the
    // new last row, or on Add segment once the one row left can't be removed.
    (rows.length > 1 ? rows[Math.min(index, rows.length - 1)].remove : add).focus();
  });

  rows.push(row);
}

function renderSession(): void {
  const { segments, total } = solveSession(rows.map((row) => row.input));
  let outOfRange = false;
  rows.forEach((row, i) => {
    const segment = segments[i];
    const invalid = !segment.ok && segment.error.pace === 'out-of-range';
    outOfRange ||= invalid;
    row.name.textContent = t.segment.replace('{n}', `${i + 1}`);
    row.remove.setAttribute('aria-label', t.removeSegment.replace('{n}', `${i + 1}`));
    row.remove.disabled = rows.length === 1;
    row.boxes.distance.show(row.input.distance);
    row.boxes.pace.show(row.input.pace);
    row.boxes.pace.field.setAttribute('aria-invalid', String(invalid));
    row.time.textContent = segment.ok ? formatDuration(segment.value) : '';
  });
  sessionMessage.textContent = outOfRange ? t['out-of-range'] : '';
  totalTime.textContent = total.ok ? formatDuration(total.value.seconds) : '–';
  totalKm.textContent = total.ok ? formatDistance(total.value.hundredths, locale) : '–';
  add.disabled = rows.length === MAX_SEGMENTS;
}
