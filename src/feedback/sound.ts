'use client';

/**
 * CANAL DE SONIDO — cableado completo, solo faltan los archivos.
 *
 * Todo lo que muerde ya esta resuelto: la precarga, el desbloqueo por gesto,
 * el silenciador y la mezcla. Para que el canal empiece a sonar basta con
 * dejar los archivos en `public/sounds/` y nombrarlos en SOUND_FILES; no hace
 * falta uno por momento ni volver a tocar este archivo.
 *
 *     export const SOUND_FILES = {
 *       buzz: '/sounds/buzz.ogg',
 *       correct: '/sounds/correct.ogg',
 *     };
 *
 * `ready` se calcula solo a partir de ese mapa, asi que mientras este vacio
 * el provider salta el canal entero y no se descarga nada.
 *
 * Al elegir los sonidos: cortos (menos de un segundo), normalizados y pocos.
 * En una clase de preguntas, siete efectos distintos se vuelven ruido de
 * fondo; `buzz` y `correct` son los que de verdad aportan.
 */
import type { FeedbackChannel, FeedbackEvent, FeedbackOptions } from './events';
import { isMuted } from './settings';

/** Ruta del sonido de cada momento. Vacio = canal mudo y sin descargas. */
export const SOUND_FILES: Partial<Record<FeedbackEvent, string>> = {};

/**
 * Volumen de salida.
 *
 * Bajo a proposito: son treinta telefonos en el mismo salon, y el sonido
 * esta para acompañar al docente, no para taparlo.
 */
export const SOUND_VOLUME = 0.35;

export function createSoundChannel(): FeedbackChannel {
  const pistas = new Map<FeedbackEvent, HTMLAudioElement>();
  let desbloqueado = false;

  /** Crea el elemento de un momento la primera vez que hace falta. */
  function pista(event: FeedbackEvent): HTMLAudioElement | null {
    const ruta = SOUND_FILES[event];
    if (!ruta) return null;

    const guardada = pistas.get(event);
    if (guardada) return guardada;

    const audio = new Audio(ruta);
    audio.preload = 'auto';
    audio.volume = SOUND_VOLUME;
    pistas.set(event, audio);
    return audio;
  }

  return {
    name: 'sound',
    ready: Object.keys(SOUND_FILES).length > 0,

    /*
     * El primer toque del alumno (unirse, o el propio pulsador) es la unica
     * oportunidad de dejar el audio listo. Se reproduce cada pista en silencio
     * y se rebobina: el navegador cuenta eso como "sono durante un gesto" y
     * deja de bloquear las siguientes.
     */
    unlock() {
      if (desbloqueado) return;
      desbloqueado = true;
      for (const event of Object.keys(SOUND_FILES) as FeedbackEvent[]) {
        const audio = pista(event);
        if (!audio) continue;
        audio.muted = true;
        void audio
          .play()
          .then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = false;
          })
          .catch(() => {
            audio.muted = false;
          });
      }
    },

    play(event: FeedbackEvent, _options?: FeedbackOptions) {
      if (isMuted()) return;
      const audio = pista(event);
      if (!audio) return;
      // Rebobinar permite repetir el mismo efecto en rondas seguidas.
      audio.currentTime = 0;
      void audio.play().catch(() => {
        /* sin gesto previo o pestaña en segundo plano: no es un error */
      });
    },

    dispose() {
      for (const audio of pistas.values()) {
        audio.pause();
        audio.src = '';
      }
      pistas.clear();
    },
  };
}
