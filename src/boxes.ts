// The boxes digits fill from the right: hh:mm:ss, mm:ss and ddd.dd. A tap selects the value so the
// first key replaces it, and only digits get in. Each page decides what the digits mean.
import {
  type BoxKind,
  formatDuration,
  keepDigits,
  MAX_DIGITS,
  parseDuration,
  parsePace,
} from './format.ts';
import type { Goal } from './pace.ts';

export interface Box<K extends BoxKind = BoxKind> {
  readonly kind: K;
  readonly field: HTMLInputElement;
  /** A composition is open in this box. */
  readonly composing: boolean;
}

export interface WiredBox<K extends BoxKind = BoxKind> extends Box<K> {
  /**
   * Draws the digits in the box's groups and spoken value, and in the field unless a composition
   * is open there; the box then shows the digits being composed instead.
   */
  show(digits: string): void;
}

// Every box on the page, so one selectionchange listener and one composition cover them all.
const wired = new Set<WiredBox>();
// The box being composed in and its value when the composition started, kept until it ends.
let composition: { box: Box; before: string } | undefined;

/**
 * Installs every listener on one box: its field, its clock (the field's parent) and the element
 * that speaks its value. `onEdit` gets the box and the digits in its field; `spoken` gives what a
 * screen reader hears for its digits. A box whose field has left the document drops out on the
 * next sync.
 */
function wireBox<K extends BoxKind>(
  { kind, field, value }: { kind: K; field: HTMLInputElement; value: HTMLElement },
  onEdit: (box: Box<K>, digits: string) => void,
  spoken: (digits: string) => string,
): WiredBox<K> {
  const groups = field.parentElement!.querySelectorAll('.pair > :first-child');
  const box: WiredBox<K> = {
    kind,
    field,
    get composing() {
      return composition?.box === box;
    },
    show,
  };
  // Adding the same listener again adds nothing, so there is one for the page.
  document.addEventListener('selectionchange', syncSelection);
  wired.add(box);

  const edited = () => onEdit(box, keepDigits(field.value, kind));
  field.addEventListener('input', edited);
  // On click because a tap places its caret after focus, which would undo a selection made then.
  field.addEventListener('click', () => {
    field.select();
    // Selecting what is already selected fires no selectionchange.
    syncSelection();
  });
  // WebKit collapses a selection pressed inside just after the click, undoing the select above.
  field.addEventListener('mousedown', (event) => {
    if (document.activeElement === field) {
      event.preventDefault();
    }
  });
  // Left alone, a letter over a selection would replace the value and then be stripped, losing
  // it.
  field.addEventListener('beforeinput', (event) => {
    // selectionchange arrives late, so a quick key could still land where the caret was moved.
    syncSelection();
    if (event.data && !/\d/.test(event.data)) {
      event.preventDefault();
    }
  });
  // Composed text (an input method, or a phone keyboard's suggestions) can't be cancelled like
  // a key, so over a highlighted value it replaces it even when it has no digits.
  field.addEventListener('compositionstart', () => {
    composition = { box, before: field.value };
  });
  field.addEventListener('compositionend', () => {
    if (!/\d/.test(field.value)) {
      field.value = composition!.before;
    }
    composition = undefined;
    edited();
  });

  function show(digits: string): void {
    let shown = digits;
    if (box.composing) {
      // Rewriting the field ends a composition without a compositionend, so it waits for that,
      // and the box shows the digits being composed.
      shown = keepDigits(field.value, kind) || shown;
    } else {
      field.value = shown;
    }
    // Two strings lined up with the box's places: the zeros the user hasn't typed, and the digits
    // they have. Every group holds 2 digits but the first, which holds what is left: ddd.dd.
    const places = MAX_DIGITS[kind];
    const untyped = '0'.repeat(places - shown.length);
    const typedDigits = shown.padStart(places);
    let start = 0;
    let end = places - 2 * (groups.length - 1);
    for (const { children: [zeros, typed] } of groups) {
      zeros.textContent = untyped.slice(start, end);
      typed.textContent = typedDigits.slice(start, end).trimStart();
      start = end;
      end += 2;
    }
    value.textContent = spoken(shown);
  }

  return box;
}

/**
 * Moves each focused field's caret after its digits and draws which boxes are highlighted, for
 * every box on the page. Digits fill from the right, so the only caret that means anything is the
 * one after them.
 */
export function syncSelection(): void {
  // A composition keeps its text selected until it ends; moving that selection makes the
  // browser add each update again instead of replacing it.
  if (composition) {
    return;
  }
  for (const box of wired) {
    const { field } = box;
    if (!field.isConnected) {
      wired.delete(box);
      continue;
    }
    const end = field.value.length;
    const selected = end > 0 && field.selectionStart === 0 && field.selectionEnd === end;
    if (document.activeElement === field && !selected && field.selectionStart !== end) {
      field.setSelectionRange(end, end);
    }
    field.parentElement!.classList.toggle('selected', selected);
  }
}

/**
 * Finds the box for each of `kinds`, by its id, `{prefix}{kind}`, and its spoken value,
 * `{prefix}{kind}-value`, and wires each one. `onEdit` gets the box and the digits in its field;
 * `spoken` gives what a screen reader hears for a box's digits.
 */
export function wireBoxes<K extends BoxKind>(
  kinds: readonly K[],
  onEdit: (box: Box<K>, digits: string) => void,
  spoken: (kind: K, digits: string) => string,
  prefix = '',
): Record<K, WiredBox<K>> {
  return Object.fromEntries(kinds.map((kind) => [
    kind,
    wireBox(
      {
        kind,
        field: document.getElementById(prefix + kind) as HTMLInputElement,
        value: document.getElementById(`${prefix}${kind}-value`)!,
      },
      onEdit,
      (digits) => spoken(kind, digits),
    ),
  ])) as Record<K, WiredBox<K>>;
}

/** What a screen reader hears for a time or pace box's digits: '1:15:00', '5:45 /km', or ''. */
export function clockSpoken(kind: Goal['kind'], digits: string, perKm: string): string {
  const seconds = (kind === 'time' ? parseDuration : parsePace)(digits);
  return seconds.ok
    ? formatDuration(seconds.value) + (kind === 'pace' ? ` ${perKm}` : '')
    : '';
}
