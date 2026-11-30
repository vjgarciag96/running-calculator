// The text of each distance page, by locale. Only the build reads it, so none of it ships to the
// browser: the tab title stays the page's after a switch, and the footer is static.
import type { PresetId } from '../src/pace.ts';
import type { Locale } from '../src/strings.ts';

export interface DistanceCopy {
  /** The page's folder under its locale: 'media-maraton'. */
  slug: string;
  /** The footer link's text. */
  name: string;
  title: string;
  description: string;
}

export const COPY: Record<Locale, {
  /** The footer's heading. */
  nav: string;
  /** Follows the title in the page's heading. */
  headingSuffix: string;
  distances: Record<PresetId, DistanceCopy>;
}> = {
  en: {
    nav: 'Pace calculators',
    headingSuffix: 'finish time and 1 km splits',
    distances: {
      '5k': {
        slug: '5k',
        name: '5K',
        title: '5K pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a 5K (5 km), with the world records.',
      },
      '10k': {
        slug: '10k',
        name: '10K',
        title: '10K pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a 10K (10 km), with the world records.',
      },
      half: {
        slug: 'half-marathon',
        name: 'Half marathon',
        title: 'Half marathon pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a half marathon (21.0975 km), with the world records.',
      },
      marathon: {
        slug: 'marathon',
        name: 'Marathon',
        title: 'Marathon pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a marathon (42.195 km), with the world records.',
      },
    },
  },
  es: {
    nav: 'Calculadoras de ritmo',
    headingSuffix: 'tiempo final y parciales de 1 km',
    distances: {
      '5k': {
        slug: '5k',
        name: '5K',
        title: 'Calculadora de ritmo para 5K',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para un 5K (5 km), con los récords mundiales.',
      },
      '10k': {
        slug: '10k',
        name: '10K',
        title: 'Calculadora de ritmo para 10K',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para un 10K (10 km), con los récords mundiales.',
      },
      half: {
        slug: 'media-maraton',
        name: 'Media maratón',
        title: 'Calculadora de ritmo para media maratón',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para una media maratón (21,0975 km), con los récords mundiales.',
      },
      marathon: {
        slug: 'maraton',
        name: 'Maratón',
        title: 'Calculadora de ritmo para maratón',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para un maratón (42,195 km), con los récords mundiales.',
      },
    },
  },
};
