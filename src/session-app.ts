import { syncSelection, wireBox, type WiredBox } from './boxes.ts';
import { formatDistance } from './distance.ts';
import { formatDuration } from './format.ts';
import {
  cleanKm,
  DEFAULT_SESSION,
  MAX_SEGMENTS,
  type SegmentInput,
  solveSession,
} from './session.ts';
import { type Locale, STRINGS } from './strings.ts';

// The build writes one page per language, with its text already in place.
const locale = document.documentElement.lang as Locale;
const t = STRINGS[locale];

const list = document.getElementById('segments')!;
const template = document.getElementById('segment')!;
const add = document.getElementById('add') as HTMLButtonElement;
const message = document.getElementById('session-message')!;
const totalTime = document.getElementById('session-time')!;
const totalKm = document.querySelector('#session-km > :first-child')!;

interface Row {
  input: SegmentInput;
  name: Element;
  km: HTMLInputElement;
  box: WiredBox;
  time: Element;
  remove: HTMLButtonElement;
}

const rows: Row[] = [];
let made = 0;

DEFAULT_SESSION.forEach((segment) => addRow({ ...segment }));
render();

add.addEventListener('click', () => {
  // The quickest way to add a cool-down or another rep.
  addRow({ km: '1', pace: rows.at(-1)!.input.pace });
  render();
  rows.at(-1)!.km.focus();
});

function addRow(input: SegmentInput): void {
  // Ids come from a count that never goes back, so a row keeps its ids when rows are renumbered.
  list.insertAdjacentHTML('beforeend', template.innerHTML.replaceAll('{id}', `s${++made}`));
  const item = list.lastElementChild!;
  const [km, pace] = item.querySelectorAll('input');
  km.value = input.km;
  const box = wireBox(
    { kind: 'pace', field: pace, value: item.querySelector('.sr')! },
    (box, digits) => {
      // The times wait for a composition to end, so they don't blank while a word that will be
      // dropped is being composed.
      if (!box.composing) {
        input.pace = digits;
      }
      render();
      syncSelection();
    },
    t.perKm,
  );
  const row: Row = {
    input,
    name: item.querySelector('.name')!,
    km,
    box,
    time: item.querySelector('output')!,
    remove: item.querySelector('button')!,
  };

  const edited = () => {
    // Setting the same text leaves the caret alone; other text puts it at the end.
    km.value = input.km = cleanKm(km.value, locale);
    render();
  };
  // Composed text is cleaned once it is committed, since rewriting the field would end it.
  km.addEventListener('input', (event) => {
    if (!(event as InputEvent).isComposing) {
      edited();
    }
  });
  km.addEventListener('compositionend', edited);
  row.remove.addEventListener('click', () => {
    const index = rows.indexOf(row);
    rows.splice(index, 1);
    item.remove();
    render();
    // Focus stays where the row was: on the remove button of the row that took its place, or of the
    // new last row, or on Add segment once the one row left can't be removed.
    (rows.length > 1 ? rows[Math.min(index, rows.length - 1)].remove : add).focus();
  });

  rows.push(row);
}

function render(): void {
  const { segments, total } = solveSession(rows.map((row) => row.input));
  let outOfRange = false;
  rows.forEach((row, i) => {
    const segment = segments[i];
    const invalid = !segment.ok && segment.error.pace === 'out-of-range';
    outOfRange ||= invalid;
    row.name.textContent = t.segment.replace('{n}', `${i + 1}`);
    row.remove.setAttribute('aria-label', t.removeSegment.replace('{n}', `${i + 1}`));
    row.remove.disabled = rows.length === 1;
    row.box.show(row.input.pace);
    row.box.field.setAttribute('aria-invalid', String(invalid));
    row.time.textContent = segment.ok ? formatDuration(segment.value) : '';
  });
  message.textContent = outOfRange ? t['out-of-range'] : '';
  totalTime.textContent = total.ok ? formatDuration(total.value.seconds) : '–';
  totalKm.textContent = total.ok ? formatDistance(total.value.hundredths, locale) : '–';
  add.disabled = rows.length === MAX_SEGMENTS;
}
