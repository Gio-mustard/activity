'use client';

/**
 * CANAL HAPTICO — implementado.
 *
 * A diferencia del sonido, la vibracion no necesita archivos: un patron es
 * una lista de milisegundos alternando vibracion y pausa, que es justo lo que
 * espera `navigator.vibrate`. Por eso este canal si funciona desde ya.
 *
 * DONDE NO VA A PASAR NADA, y no es un error que se pueda arreglar:
 * - Safari en iOS no implementa `navigator.vibrate`. En iPhone este canal
 *   queda mudo por mucho que se afine el patron; el feedback que llega a
 *   todos los aparatos es el visual.
 * - Android exige que la pagina haya recibido un toque antes de vibrar.
 */
import type { FeedbackChannel, FeedbackEvent, FeedbackOptions } from './events';

/**
 * Patron de vibracion por momento, en milisegundos.
 *
 * Cortos a proposito: el telefono esta en la mano del alumno durante toda la
 * clase, y una vibracion larga se siente como una alarma. El unico que se
 * sale de la regla es `incorrect`, que es un zumbido seco y se entiende solo.
 */
export const HAPTIC_PATTERNS: Partial<Record<FeedbackEvent, number | number[]>> = {
  questionStart: 25,
  buzz: 20,
  floor: [0, 40, 60, 40],
  correct: [0, 30, 50, 30, 50, 70],
  incorrect: 160,
  timeUp: [0, 80, 60, 80],
  podium: [0, 50, 40, 50, 40, 120],
};

/** True si este navegador sabe vibrar. En iPhone siempre es false. */
export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function createHapticsChannel(): FeedbackChannel {
  return {
    name: 'haptics',
    ready: Object.keys(HAPTIC_PATTERNS).length > 0,

    play(event: FeedbackEvent, _options?: FeedbackOptions) {
      const patron = HAPTIC_PATTERNS[event];
      if (patron === undefined || !hapticsSupported()) return;
      navigator.vibrate(patron);
    },

    dispose() {
      // Corta cualquier patron a medias al salir de la pantalla.
      if (hapticsSupported()) navigator.vibrate(0);
    },
  };
}
