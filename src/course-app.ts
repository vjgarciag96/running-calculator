import { clockSpoken, syncSelection, wireBoxes } from './boxes.ts';
import {
  type Course,
  type CourseError,
  type CourseSplit,
  formatClimb,
  MAX_BYTES,
  measure,
  plan,
  type RawPoint,
  readPoints,
  startingSeconds,
} from './course.ts';
import { formatDuration, formatKm, parseDuration, type Result, toDigits } from './format.ts';
import type { Meters, Seconds } from './pace.ts';
import type { Locale } from './strings.ts';

// The build writes one page per language, with its text and every message already in place, so
// the script only shows and hides them. The file is only ever read here, never sent anywhere.
const locale = document.documentElement.lang as Locale;

const picker = document.getElementById('file') as HTMLInputElement;
const fileMessages = document.querySelectorAll<HTMLElement>('#file-message p');
const outOfRange = document.querySelector<HTMLElement>('#message span')!;
const summary = document.getElementById('summary')!;
const splitsCard = document.getElementById('splits-card')!;
const splits = document.querySelector('tbody')!;

let course: Course | undefined;
let digits = '';
// Until the runner types a time, each course they load sets one.
let typed = false;

const { time } = wireBoxes(['time'], (box, edited) => {
  // The time waits for a composition to end, so the splits don't blank on the way.
  if (!box.composing) {
    digits = edited;
    typed = true;
  }
  refresh();
}, (kind, shown) => clockSpoken(kind, shown, ''));

picker.addEventListener('change', async () => {
  const file = picker.files?.[0];
  if (!file) {
    return;
  }
  const loaded = await load(file);
  for (const message of fileMessages) {
    message.hidden = loaded.ok || message.id !== loaded.error;
  }
  course = loaded.ok ? loaded.value : undefined;
  if (course && !typed) {
    digits = toDigits(startingSeconds(course.meters), 'time');
  }
  refresh();
});

refresh();

async function load(file: File): Promise<Result<Course, CourseError>> {
  if (file.size > MAX_BYTES) {
    return { ok: false, error: 'tooLarge' };
  }
  // A file that can't be read parses as nothing, which isn't a GPX file.
  const text = await file.text().catch(() => '');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (
    doc.getElementsByTagName('parsererror').length > 0
    || doc.documentElement.localName !== 'gpx'
  ) {
    return { ok: false, error: 'unreadable' };
  }
  const read = readPoints({ trkpt: found(doc, 'trkpt'), rtept: found(doc, 'rtept') });
  return read.ok ? measure(read.value) : read;
}

// In any namespace, or none, so prefixed and unprefixed files read the same.
function found(doc: Document, tag: string): RawPoint[] {
  return [...doc.getElementsByTagNameNS('*', tag)].map((point) => ({
    lat: point.getAttribute('lat'),
    lon: point.getAttribute('lon'),
    ele: [...point.children].find((child) => child.localName === 'ele')?.textContent ?? null,
  }));
}

function refresh(): void {
  time.show(digits);
  const goal = parseDuration(digits);
  const invalid = !goal.ok && goal.error === 'out-of-range';
  time.field.setAttribute('aria-invalid', String(invalid));
  outOfRange.hidden = !invalid;
  summary.hidden = splitsCard.hidden = !(course && goal.ok);
  if (course && goal.ok) {
    render(course, goal.value);
  }
  syncSelection();
}

function render(course: Course, goal: Seconds): void {
  const values = [
    new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      .format(course.meters / 1000),
    Math.round(course.ascent),
    Math.round(course.descent),
    formatDuration((goal * 1000) / course.meters),
  ];
  document.querySelectorAll('.summary b > :first-child').forEach((cell, i) => {
    cell.textContent = String(values[i]);
  });
  splits.replaceChildren(...plan(course, goal).map(row));
}

function row(split: CourseSplit): HTMLTableRowElement {
  const tr = document.createElement('tr');
  for (
    const text of [
      // To 10 m, since a measured course never ends on a round number.
      formatKm((Math.round(split.cumulativeMeters / 10) * 10) as Meters, locale),
      formatDuration(split.secondsPerKm),
      formatDuration(split.cumulativeSeconds),
      formatClimb(split.climb),
    ]
  ) {
    tr.insertCell().textContent = text;
  }
  return tr;
}
