// The hh:mm:ss and mm:ss boxes: digits fill from the right, a tap selects the value so the first
// key replaces it, and only digits get in. Each page decides what the digits mean.
import { formatDuration, keepDigits, MAX_DIGITS, parseDuration, parsePace } from './format.ts';
import type { Goal } from './pace.ts';

export interface Box {
  readonly kind: Goal['kind'];
  readonly field: HTMLInputElement;
  /** A composition is open in this box. */
  readonly composing: boolean;
}

export interface Boxes {
  readonly time: Box;
  readonly pace: Box;
  /**
   * Draws the digits in the box's pairs and spoken value, and in the field unless a composition
   * is open there; the box then shows the digits being composed instead.
   */
  show(kind: Goal['kind'], digits: string): void;
  /** Moves each focused field's caret after its digits and draws which boxes are highlighted. */
  syncSelection(): void;
}

interface Parts extends Box {
  clock: Element;
  pairs: NodeListOf<Element>;
  value: HTMLElement;
}

/**
 * Finds #time and #pace and their pairs and spoken values, and installs every listener. `onEdit`
 * gets the box and the digits in its field.
 */
export function wireBoxes(onEdit: (box: Box, digits: string) => void, perKm: string): Boxes {
  // The box being composed in and its value when the composition started, kept until it ends.
  let composition: { box: Box; before: string } | undefined;

  // Each input's id is its kind, and the elements that describe it are named after it.
  function parts(kind: Goal['kind']): Parts {
    const field = document.getElementById(kind) as HTMLInputElement;
    const clock = field.parentElement!;
    return {
      kind,
      field,
      get composing() {
        return composition?.box === this;
      },
      clock,
      pairs: clock.querySelectorAll('.pair > :first-child'),
      value: document.getElementById(`${kind}-value`)!,
    };
  }

  const boxes = { time: parts('time'), pace: parts('pace') };

  for (const box of Object.values(boxes)) {
    const { kind, field } = box;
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
  }
  document.addEventListener('selectionchange', syncSelection);

  // Digits fill from the right, so the only caret that means anything is the one after them.
  function syncSelection(): void {
    // A composition keeps its text selected until it ends; moving that selection makes the
    // browser add each update again instead of replacing it.
    if (composition) {
      return;
    }
    for (const { field, clock } of Object.values(boxes)) {
      const end = field.value.length;
      const selected = end > 0 && field.selectionStart === 0 && field.selectionEnd === end;
      if (document.activeElement === field && !selected && field.selectionStart !== end) {
        field.setSelectionRange(end, end);
      }
      clock.classList.toggle('selected', selected);
    }
  }

  function show(kind: Goal['kind'], digits: string): void {
    const box = boxes[kind];
    const { field, pairs, value } = box;
    let shown = digits;
    if (box.composing) {
      // Rewriting the field ends a composition without a compositionend, so it waits for that,
      // and the box shows the digits being composed.
      shown = keepDigits(field.value, kind) || shown;
    } else {
      field.value = shown;
    }
    // Two strings lined up with the box's places: the zeros the user hasn't typed, and the digits
    // they have.
    const places = MAX_DIGITS[kind];
    const untyped = '0'.repeat(places - shown.length);
    const typedDigits = shown.padStart(places);
    pairs.forEach((pair, i) => {
      const [zeros, typed] = pair.children;
      zeros.textContent = untyped.slice(2 * i, 2 * i + 2);
      typed.textContent = typedDigits.slice(2 * i, 2 * i + 2).trimStart();
    });
    const seconds = (kind === 'time' ? parseDuration : parsePace)(shown);
    value.textContent = seconds.ok
      ? formatDuration(seconds.value) + (kind === 'pace' ? ` ${perKm}` : '')
      : '';
  }

  return { ...boxes, show, syncSelection };
}
