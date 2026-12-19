import { clockSpoken, syncSelection, wireBoxes } from './boxes.ts';
import {
  type Course,
  COURSE_ERRORS,
  type CourseError,
  type CourseSplit,
  formatClimb,
  MAX_BYTES,
  plan,
  type RawPoint,
  readCourse,
  startingSeconds,
} from './course.ts';
import {
  formatDistance,
  formatDuration,
  formatKm,
  parseDuration,
  type Result,
  toDigits,
} from './format.ts';
import type { Meters, Seconds } from './pace.ts';
import type { Locale } from './strings.ts';

// The build writes one page per language, with its text and every message already in place, so
// the script only shows and hides them. The file is only ever read here, never sent anywhere.
const locale = document.documentElement.lang as Locale;

const picker = document.getElementById('file') as HTMLInputElement;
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
  for (const error of COURSE_ERRORS) {
    document.getElementById(error)!.hidden = loaded.ok || error !== loaded.error;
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
  return readCourse({ trkpt: found(doc, 'trkpt'), rtept: found(doc, 'rtept') });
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
  const values = {
    distance: formatDistance(course.meters / 10, locale),
    ascent: Math.round(course.ascent),
    descent: Math.round(course.descent),
    pace: formatDuration((goal * 1000) / course.meters),
  };
  for (const [name, value] of Object.entries(values)) {
    document.getElementById(`course-${name}`)!.textContent = String(value);
  }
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
