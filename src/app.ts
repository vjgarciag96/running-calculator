import { type Box, clockSpoken, syncSelection, wireBoxes } from './boxes.ts';
import { formatDuration, formatKm } from './format.ts';
import { edit, type Inputs, solve } from './inputs.ts';
import { DISTANCES, type Goal, paceFor, type PresetId, type Split } from './pace.ts';
import { type Category, RECORDS } from './records.ts';
import { type Locale, STRINGS } from './strings.ts';

// The build writes one page per language, with its text already in place.
const locale = document.documentElement.lang as Locale;
const t = STRINGS[locale];

const form = document.querySelector('form')!;
const presets = form.elements.namedItem('preset') as RadioNodeList;
const message = document.getElementById('message')!;
const splits = document.querySelector('tbody')!;

const boxes = wireBoxes(
  ['time', 'pace'],
  editBox,
  (kind, digits) => clockSpoken(kind, digits, t.perKm),
);

// The build writes each page's distance and goal into the form.
let inputs: Inputs = {
  preset: presets.value as PresetId,
  goal: 'time',
  digits: boxes.time.field.value,
};
render(inputs);

for (const radio of presets) {
  radio.addEventListener('input', () => {
    // WebKit draws no focus ring on a radio reached by an arrow key, but does once script focuses
    // it again after the key. This also focuses a clicked radio there, as other browsers do.
    radio.blur();
    radio.focus();
    changeDistance();
  });
}
// Results are live, so Enter has nothing to submit and would only reload the page.
form.addEventListener('submit', (event) => event.preventDefault());

// The record holders for the distance, with the pace that took them there.
function renderRecords(preset: PresetId): void {
  for (const category of ['men', 'women'] as const satisfies Category[]) {
    const { seconds, athlete, year } = RECORDS[preset][category];
    const [time, pace, who] = document.querySelectorAll(`.${category} dd`);
    time.textContent = formatDuration(seconds);
    pace.firstElementChild!.textContent = formatDuration(
      paceFor(seconds, DISTANCES[preset].meters),
    );
    who.textContent = `${athlete}, ${year}`;
  }
}

function changeDistance(): void {
  inputs = { ...inputs, preset: presets.value as PresetId };
  refresh();
}

function editBox(box: Box<Goal['kind']>, digits: string): void {
  // A composition in the Calculated box waits for its end, since one with no digits mustn't make
  // that box the goal on the way.
  const waitsForCommit = box.composing && box.kind !== inputs.goal;
  if (!waitsForCommit) {
    inputs = edit(inputs, box.kind, digits);
  }
  refresh();
}

function refresh(): void {
  render(inputs);
  syncSelection();
}

function render(inputs: Inputs): void {
  const { digits, result } = solve(inputs);
  renderRecords(inputs.preset);
  for (const kind of ['time', 'pace'] as const) {
    const { field } = boxes[kind];
    const isGoal = kind === inputs.goal;
    boxes[kind].show(digits[kind]);
    const tag = document.getElementById(`${kind}-tag`)!;
    tag.textContent = isGoal ? t.yourGoal : t.calculated;
    field.closest('.box')!.classList.toggle('goal', isGoal);
    field.setAttribute(
      'aria-describedby',
      `${kind}-value ${kind}-tag${isGoal ? ' message' : ''}`,
    );
    if (isGoal) {
      field.setAttribute('aria-invalid', String(!result.ok && result.error !== 'empty'));
    } else {
      field.removeAttribute('aria-invalid');
    }
  }

  if (!result.ok) {
    message.textContent = result.error === 'empty' ? '' : t[result.error];
    splits.replaceChildren();
    return;
  }
  message.textContent = '';
  splits.replaceChildren(...result.value.splits.map(row));
}

function row(split: Split): HTMLTableRowElement {
  const tr = document.createElement('tr');
  for (
    const text of [
      formatKm(split.cumulativeMeters, locale),
      formatDuration(split.seconds),
      formatDuration(split.cumulativeSeconds),
    ]
  ) {
    tr.insertCell().textContent = text;
  }
  return tr;
}
