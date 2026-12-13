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

export interface WiredBox extends Box {
  /** As Boxes.show, for this box. */
  show(digits: string): void;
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

// Every box on the page, so one selectionchange listener and one composition cover them all.
const wired = new Set<WiredBox>();
// The box being composed in and its value when the composition started, kept until it ends.
let composition: { box: Box; before: string } | undefined;

/**
 * Installs every listener on one box: its field, its clock (the field's parent) and the element
 * that speaks its value. `onEdit` gets the box and the digits in its field. A box whose field has
 * left the document drops out on the next sync.
 */
export function wireBox(
  { kind, field, value }: { kind: Goal['kind']; field: HTMLInputElement; value: HTMLElement },
  onEdit: (box: Box, digits: string) => void,
  perKm: string,
): WiredBox {
  const pairs = field.parentElement!.querySelectorAll('.pair > :first-child');
  const box: WiredBox = {
    kind,
    field,
    get composing() {
      return composition?.box === box;
    },
    show,
  };
  if (wired.size === 0) {
    document.addEventListener('selectionchange', syncSelection);
  }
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
  if (composition?.box.field.isConnected) {
    return;
  }
  // A box removed mid-composition never ends it.
  composition = undefined;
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
 * Finds #time and #pace and their spoken values, #time-value and #pace-value, and wires both.
 * `onEdit` gets the box and the digits in its field.
 */
export function wireBoxes(onEdit: (box: Box, digits: string) => void, perKm: string): Boxes {
  // Each input's id is its kind, and the elements that describe it are named after it.
  const parts = (kind: Goal['kind']) => ({
    kind,
    field: document.getElementById(kind) as HTMLInputElement,
    value: document.getElementById(`${kind}-value`)!,
  });
  const boxes = {
    time: wireBox(parts('time'), onEdit, perKm),
    pace: wireBox(parts('pace'), onEdit, perKm),
  };
  return { ...boxes, show: (kind, digits) => boxes[kind].show(digits), syncSelection };
}
