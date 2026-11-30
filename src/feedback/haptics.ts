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
 * - Android exige que la pagina haya recibido un toque antes de vibrar. Lo
 *   resuelve el desbloqueo del provider, igual que con el audio.
 */
import type { FeedbackChannel, FeedbackEvent, FeedbackOptions } from './events';
import { isMuted } from './settings';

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
  floorTimeUp: [0, 60, 50, 60],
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
  /*
   * El navegador no deja vibrar hasta que el usuario toca la pagina, y si se
   * intenta antes escribe un error en la consola. Esperar al gesto no quita
   * nada (esa vibracion no iba a ocurrir de todos modos) y deja limpia la
   * consola del proyector, donde nadie toca nunca.
   */
  let conGesto = false;

  return {
    name: 'haptics',
    ready: Object.keys(HAPTIC_PATTERNS).length > 0,

    unlock() {
      conGesto = true;
    },

    play(event: FeedbackEvent, _options?: FeedbackOptions) {
      if (!conGesto || isMuted()) return;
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
