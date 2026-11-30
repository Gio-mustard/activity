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
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { FeedbackChannel, FeedbackEvent, FeedbackOptions } from './events';
import { createSoundChannel } from './sound';
import { createHapticsChannel } from './haptics';
import { createVisualChannel } from './visual';
import { isMuted, loadMuted, setMuted, subscribeMuted } from './settings';

export interface FeedbackApi {
  /** Dispara un momento en todos los canales listos. */
  play: (event: FeedbackEvent, options?: FeedbackOptions) => void;
  /** Que canales estan dando señal ahora mismo. Util para depurar. */
  channels: () => string[];
  /** True si el sonido y la vibracion estan apagados. El confeti sigue. */
  muted: boolean;
  toggleMuted: () => void;
}

const SILENCIO: FeedbackApi = {
  play: () => {},
  channels: () => [],
  muted: false,
  toggleMuted: () => {},
};

const FeedbackContext = createContext<FeedbackApi>(SILENCIO);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const canales = useRef<FeedbackChannel[] | null>(null);
  /** True en cuanto el usuario toca la pagina por primera vez. */
  const conGesto = useRef(false);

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
      // Un canal nacido despues del primer toque ya puede sonar.
      if (conGesto.current) abrirCanales(canales.current);
    }
    return canales.current;
  }, []);

  /*
   * El servidor no tiene preferencia guardada, asi que el primer render dice
   * "con sonido" en ambos lados y React no se queja; el valor real entra en
   * el efecto de abajo.
   */
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);

  useEffect(() => {
    loadMuted();
  }, []);

  /*
   * Desbloqueo por gesto.
   *
   * Ningun navegador deja sonar nada hasta que el usuario toca la pagina, y
   * Android pide lo mismo para vibrar. Se escucha el primer toque o tecla que
   * caiga, sea donde sea (unirse, el pulsador, una opcion). En captura, para
   * que llegue aunque el elemento detenga la propagacion.
   */
  useEffect(() => {
    const opciones = { capture: true } as const;

    function abrir() {
      conGesto.current = true;
      abrirCanales(obtenerCanales());
      quitar();
    }

    function quitar() {
      window.removeEventListener('pointerdown', abrir, opciones);
      window.removeEventListener('keydown', abrir, opciones);
      window.removeEventListener('touchstart', abrir, opciones);
    }

    window.addEventListener('pointerdown', abrir, opciones);
    window.addEventListener('keydown', abrir, opciones);
    window.addEventListener('touchstart', abrir, opciones);
    return quitar;
  }, [obtenerCanales]);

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
      muted,
      toggleMuted: () => setMuted(!isMuted()),
    }),
    [play, obtenerCanales, muted],
  );

  return <FeedbackContext.Provider value={api}>{children}</FeedbackContext.Provider>;
}

/** Avisa a cada canal que ya hubo gesto. Uno que falle no frena a los demas. */
function abrirCanales(lista: FeedbackChannel[]) {
  for (const canal of lista) {
    try {
      canal.unlock?.();
    } catch {
      /* se ignora a proposito */
    }
  }
}

export function useFeedback(): FeedbackApi {
  return useContext(FeedbackContext);
}
