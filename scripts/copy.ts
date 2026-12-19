// The text only the build fills in, by locale: the labels the pages share, each tool's page's and
// each distance page's own text, and the distance and course tools' own labels. None of it ships
// to the browser, and the tab title stays the page's after a switch.
import type { CourseError } from '../src/course.ts';
import type { PresetId } from '../src/pace.ts';
import type { Locale } from '../src/strings.ts';

interface ToolCopy {
  title: string;
  heading: string;
  description: string;
}

interface DistanceCopy {
  /** The page's folder under its locale: 'media-maraton'. */
  slug: string;
  title: string;
  description: string;
}

/** The distance tool's own text, over the locale's strings, for its data-t keys. */
interface DistanceToolCopy extends ToolCopy {
  timeLabel: string;
  /** Between the kilometres and their hundredths in the distance box. */
  decimal: string;
  pinTime: string;
  pinPace: string;
  pinDistance: string;
  /** Follows "Even pace." while the distance is Calculated. */
  roundedDown: string;
  /** The session card's heading. */
  session: string;
  addSegment: string;
  sessionHelp: string;
}

/**
 * The course tool's own text, over the locale's strings, for its data-t keys, with a message for
 * each reason a file gives no course.
 */
interface CourseToolCopy extends ToolCopy, Record<CourseError, string> {
  fileLabel: string;
  hint: string;
  /** Says the file never leaves the device. */
  privacy: string;
  ascent: string;
  descent: string;
  average: string;
  /** Beside the splits' heading. */
  adjusted: string;
  /** The splits' column of net elevation change. */
  elevation: string;
}

/** The labels the pages share, filled in for their data-t keys. `en` defines the keys. */
const enLabels = {
  calculator: 'Calculator',
  pace: 'Pace',
  distance: 'Distance',
  course: 'Course',
  '5k': '5K',
  '10k': '10K',
  half: 'Half',
  marathon: 'Marathon',
  timeField: 'Finish time',
  paceField: 'Pace per km',
  records: 'World records',
  men: 'Men',
  women: 'Women',
  splits: 'Splits',
  evenPace: 'Even pace',
  split: 'Split',
  total: 'Total',
};

export const COPY: Record<Locale, {
  labels: Record<keyof typeof enLabels, string>;
  tools: { pace: ToolCopy; distance: DistanceToolCopy; course: CourseToolCopy };
  /** Follows a distance's title in its page's heading. */
  headingSuffix: string;
  distances: Record<PresetId, DistanceCopy>;
}> = {
  en: {
    labels: enLabels,
    tools: {
      pace: {
        title: 'Running calculator',
        heading: 'Running calculator: pace, finish time and 1 km splits',
        description: 'Pace, finish time and 1 km splits for a 5K, 10K, half marathon or marathon.',
      },
      distance: {
        title: 'Distance and session calculator',
        heading:
          'Distance calculator: work out distance, time or pace from the other two, and how long a session takes',
        description:
          'Work out how far you run, how long it takes or the pace you need, from the other two, and how long a session of segments at different paces takes.',
        timeLabel: 'Time',
        decimal: '.',
        pinTime: 'Pin time',
        pinPace: 'Pin pace',
        pinDistance: 'Pin distance',
        // A no-break space, so "m." never wraps onto a line of its own.
        roundedDown: 'Rounded down to the nearest 10\u00a0m.',
        session: 'Session',
        addSegment: 'Add segment',
        sessionHelp: 'Estimate at an even pace in each segment.',
      },
      course: {
        title: 'Course pace calculator',
        heading:
          'Course pace calculator: 1 km splits adjusted for the climbs and descents of a GPX course',
        description:
          'Goal pace for each km of a race course from its GPX file, adjusted for its climbs and descents.',
        fileLabel: 'Course (GPX file)',
        hint: 'Choose the GPX file of your race course, then set your goal finish time.',
        privacy: 'The file stays on your device: it is read in your browser and never uploaded.',
        tooLarge: 'This file is too large.',
        unreadable: "This file isn't a GPX file we can read.",
        noRoute: 'This GPX file has no route to follow.',
        noElevation: "This GPX file has no elevation, so it can't adjust the pace.",
        ascent: 'Ascent',
        descent: 'Descent',
        average: 'Average pace',
        adjusted: 'Adjusted for elevation',
        elevation: 'Elev. (m)',
      },
    },
    headingSuffix: 'finish time and 1 km splits',
    distances: {
      '5k': {
        slug: '5k',
        title: '5K pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a 5K (5 km), with the world records.',
      },
      '10k': {
        slug: '10k',
        title: '10K pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a 10K (10 km), with the world records.',
      },
      half: {
        slug: 'half-marathon',
        title: 'Half marathon pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a half marathon (21.0975 km), with the world records.',
      },
      marathon: {
        slug: 'marathon',
        title: 'Marathon pace calculator',
        description:
          'Pace per km, finish time and 1 km splits for a marathon (42.195 km), with the world records.',
      },
    },
  },
  es: {
    labels: {
      calculator: 'Calculadora',
      pace: 'Ritmo',
      distance: 'Distancia',
      course: 'Recorrido',
      '5k': '5K',
      '10k': '10K',
      half: 'Media maratón',
      marathon: 'Maratón',
      timeField: 'Tiempo final',
      paceField: 'Ritmo por km',
      records: 'Récords mundiales',
      men: 'Hombres',
      women: 'Mujeres',
      splits: 'Parciales',
      evenPace: 'Ritmo constante',
      split: 'Parcial',
      total: 'Total',
    },
    tools: {
      pace: {
        title: 'Calculadora de ritmo',
        heading: 'Calculadora de ritmo: tiempo final y parciales de 1 km',
        description:
          'Ritmo, tiempo final y parciales de 1 km para 5K, 10K, media maratón o maratón.',
      },
      distance: {
        title: 'Calculadora de distancia y sesiones',
        heading:
          'Calculadora de distancia: calcula la distancia, el tiempo o el ritmo a partir de los otros dos, y cuánto dura una sesión',
        description:
          'Calcula cuánto recorres, cuánto tardas o a qué ritmo vas, a partir de los otros dos, y cuánto dura una sesión con tramos a distintos ritmos.',
        timeLabel: 'Tiempo',
        decimal: ',',
        pinTime: 'Fijar el tiempo',
        pinPace: 'Fijar el ritmo',
        pinDistance: 'Fijar la distancia',
        roundedDown: 'Redondeado a la baja a los 10\u00a0m más cercanos.',
        session: 'Sesión',
        addSegment: 'Añadir tramo',
        sessionHelp: 'Estimación a ritmo constante en cada tramo.',
      },
      course: {
        title: 'Calculadora de ritmo por recorrido',
        heading:
          'Calculadora de ritmo por recorrido: parciales de 1 km ajustados a las subidas y bajadas de un recorrido GPX',
        description:
          'Ritmo objetivo para cada km del recorrido de una carrera a partir de su archivo GPX, ajustado a sus subidas y bajadas.',
        fileLabel: 'Recorrido (archivo GPX)',
        hint: 'Elige el archivo GPX del recorrido de tu carrera y pon tu tiempo final objetivo.',
        privacy: 'El archivo no sale de tu dispositivo: se lee en tu navegador y nunca se sube.',
        tooLarge: 'Este archivo es demasiado grande.',
        unreadable: 'Este archivo no es un archivo GPX que podamos leer.',
        noRoute: 'Este archivo GPX no tiene un recorrido que seguir.',
        noElevation: 'Este archivo GPX no tiene altitud, así que no se puede ajustar el ritmo.',
        ascent: 'Desnivel positivo',
        descent: 'Desnivel negativo',
        average: 'Ritmo medio',
        adjusted: 'Ajustado al desnivel',
        elevation: 'Desnivel (m)',
      },
    },
    headingSuffix: 'tiempo final y parciales de 1 km',
    distances: {
      '5k': {
        slug: '5k',
        title: 'Calculadora de ritmo para 5K',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para un 5K (5 km), con los récords mundiales.',
      },
      '10k': {
        slug: '10k',
        title: 'Calculadora de ritmo para 10K',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para un 10K (10 km), con los récords mundiales.',
      },
      half: {
        slug: 'media-maraton',
        title: 'Calculadora de ritmo para media maratón',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para una media maratón (21,0975 km), con los récords mundiales.',
      },
      marathon: {
        slug: 'maraton',
        title: 'Calculadora de ritmo para maratón',
        description:
          'Ritmo por km, tiempo final y parciales de 1 km para un maratón (42,195 km), con los récords mundiales.',
      },
    },
  },
};
