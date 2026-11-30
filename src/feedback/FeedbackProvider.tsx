'use client';

/**
 * Punto de entrada del feedback para los componentes.
 *
 * Una pantalla no sabe si un acierto suena, vibra o lanza confeti: pide el
 * momento y ya. Eso permite agregar el sonido mañana sin tocar el pulsador.
 *
 *   const { play } = useFeedback();
 *   play('correct');
 *   play('incorrect', { target: tarjetaRef.current });
 *
 * Fuera del provider el hook devuelve un `play` que no hace nada, en vez de
 * reventar: el feedback es un adorno y jamas debe tumbar una pantalla.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { FeedbackChannel, FeedbackEvent, FeedbackOptions } from './events';
import { createSoundChannel } from './sound';
import { createHapticsChannel } from './haptics';
import { createVisualChannel } from './visual';

export interface FeedbackApi {
  /** Dispara un momento en todos los canales listos. */
  play: (event: FeedbackEvent, options?: FeedbackOptions) => void;
  /** Que canales estan dando señal ahora mismo. Util para depurar. */
  channels: () => string[];
}

const SILENCIO: FeedbackApi = { play: () => {}, channels: () => [] };

const FeedbackContext = createContext<FeedbackApi>(SILENCIO);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const canales = useRef<FeedbackChannel[] | null>(null);

  /*
   * Los canales se crean a demanda, y se vuelven a crear si alguien los pide
   * despues de haberlos liberado.
   *
   * Importa que sea asi y no una sola vez al renderizar: en desarrollo React
   * monta, desmonta y vuelve a montar cada provider a proposito. Ese
   * desmontaje ejecuta la limpieza de abajo, y como el provider vive en el
   * layout, nada lo obliga a renderizar de nuevo: los canales se quedaban en
   * null y el feedback enmudecia el resto de la sesion sin un solo error en
   * consola, porque `play` recorria una lista vacia tan contento.
   */
  const obtenerCanales = useCallback((): FeedbackChannel[] => {
    if (canales.current === null) {
      canales.current = [createVisualChannel(), createSoundChannel(), createHapticsChannel()];
    }
    return canales.current;
  }, []);

  useEffect(() => {
    return () => {
      for (const canal of canales.current ?? []) canal.dispose?.();
      canales.current = null;
    };
  }, []);

  const play = useCallback(
    (event: FeedbackEvent, options?: FeedbackOptions) => {
      for (const canal of obtenerCanales()) {
        if (!canal.ready) continue;
        // Un canal roto no debe arrastrar a los demas ni a la pantalla.
        try {
          canal.play(event, options);
        } catch {
          /* se ignora a proposito */
        }
      }
    },
    [obtenerCanales],
  );

  const api = useMemo<FeedbackApi>(
    () => ({
      play,
      channels: () => obtenerCanales().filter((c) => c.ready).map((c) => c.name),
    }),
    [play, obtenerCanales],
  );

  return <FeedbackContext.Provider value={api}>{children}</FeedbackContext.Provider>;
}

export function useFeedback(): FeedbackApi {
  return useContext(FeedbackContext);
}
