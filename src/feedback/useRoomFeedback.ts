'use client';

/**
 * Convierte el estado en vivo en momentos de feedback.
 *
 * Vive aqui y no en las pantallas por dos razones. Una, los momentos no son
 * eventos del servidor sino CAMBIOS de estado ("la fase paso a running"), y
 * detectarlos pide guardas para no repetir el efecto en cada tick del
 * cronometro; esa logica es la misma en el pulsador y en el proyector. Dos,
 * si mañana se agrega un momento, se agrega aqui y lo reciben las dos
 * pantallas sin tocarlas.
 *
 * `buzz` no esta: ese no es un cambio de estado sino el dedo del alumno, y se
 * dispara desde el propio boton para que la vibracion sea inmediata.
 */
import { useEffect, useRef } from 'react';
import type { LiveStateView } from '@/lib/types';
import { useFeedback } from './FeedbackProvider';

export interface RoomFeedbackParams {
  state: LiveStateView | null;
  /** Equipo del espectador. Sin el solo se disparan los momentos de sala. */
  teamId?: string | null;
  /** Elemento a sacudir cuando el equipo falla. Por omision, toda la pantalla. */
  target?: HTMLElement | null;
  /**
   * Cronometro de la respuesta verbal, el de `useLiveRoom`.
   *
   * Se pide aparte porque en el estado no sirve: el servidor no cambia de fase
   * al agotarse ese tiempo (espera el veredicto del docente), asi que no
   * difunde una fotografia nueva y `state.floor.remainingMs` se queda en el
   * valor de la ultima. El cero solo existe en el tick, y el tick solo se ve
   * desde aqui.
   */
  floorMs?: number | null;
}

/** Lo que ya se vio del cronometro del piso, entre un repintado y el siguiente. */
export interface FloorWatch {
  /** Piso que se vio corriendo. Null mientras no se haya visto ninguno. */
  corriendo: string | null;
  /** Piso al que ya se le aviso. Null cuando el aviso esta armado. */
  avisado: string | null;
}

/**
 * Decide si toca avisar que se acabo el tiempo de hablar.
 *
 * Esta fuera del efecto porque es la parte que puede estar mal: no avisar a
 * quien llega con el cronometro ya en cero, avisar una sola vez, y rearmarse
 * si el cronometro vuelve a correr. Devuelve lo visto en lugar de mutarlo,
 * para poder probarla sin montar React.
 *
 * `clave` identifica al que tiene la palabra, no al cronometro: cambia cuando
 * la palabra pasa a otro, y sigue siendo la misma si al relanzar la pregunta
 * vuelve a pedirla el mismo alumno.
 */
export function watchFloorClock(
  visto: FloorWatch,
  clave: string | null,
  restanteMs: number | null,
): FloorWatch & { avisar: boolean } {
  if (clave === null || restanteMs === null) return { ...visto, avisar: false };
  if (restanteMs > 0) return { corriendo: clave, avisado: null, avisar: false };
  if (visto.corriendo !== clave) return { ...visto, avisar: false };
  if (visto.avisado === clave) return { ...visto, avisar: false };
  return { corriendo: visto.corriendo, avisado: clave, avisar: true };
}

export function useRoomFeedback({
  state,
  teamId = null,
  target = null,
  floorMs = null,
}: RoomFeedbackParams) {
  const { play } = useFeedback();

  /* Cada ref guarda la ultima ronda en la que ya se disparo ese momento. */
  const arranque = useRef<number | null>(null);
  const seAcabo = useRef<number | null>(null);
  const conPalabra = useRef(false);
  const pisoVisto = useRef<FloorWatch>({ corriendo: null, avisado: null });
  const celebrado = useRef<string | null>(null);
  const enPodio = useRef(false);

  const phase = state?.phase ?? null;
  const ronda = state?.questionIndex ?? -1;

  /* Arranca el cronometro: es el momento en que el alumno ve la pregunta. */
  useEffect(() => {
    if (phase !== 'running' || ronda < 0) return;
    if (arranque.current === ronda) return;
    arranque.current = ronda;
    play('questionStart');
  }, [phase, ronda, play]);

  /*
   * Se acabo el tiempo.
   *
   * Se mira el cronometro DEL SERVIDOR, no el de la pantalla. El de la
   * pantalla esta interpolado y llega a cero por su cuenta; ademas, al
   * agotarse el tiempo el servidor revela en el mismo instante, asi que la
   * fase salta de 'running' a 'revealed' y la ventana en la que se veria
   * "corriendo y en cero" puede no renderizarse nunca.
   *
   * `timer.remainingMs` solo vale cero si el cronometro se consumio, y por
   * eso se exige que la ronda haya arrancado: antes de empezar tambien vale
   * cero y eso no es que se haya acabado nada.
   */
  const restanteServidor = state?.timer.remainingMs ?? null;
  useEffect(() => {
    if (ronda < 0 || restanteServidor === null || restanteServidor > 0) return;
    if (arranque.current !== ronda) return;
    if (seAcabo.current === ronda) return;
    seAcabo.current = ronda;
    play('timeUp');
  }, [restanteServidor, ronda, play]);

  /* El equipo del espectador toma la palabra. */
  useEffect(() => {
    if (!teamId) return;
    const tienePalabra = state?.floor?.teamId === teamId;
    if (tienePalabra && !conPalabra.current) play('floor');
    conPalabra.current = tienePalabra;
  }, [state, teamId, play]);

  /*
   * Se le acaba el tiempo de hablar.
   *
   * Solo lo siente el equipo que tiene la palabra. Es el unico a quien le toca
   * callarse, y treinta telefonos vibrando cada vez que un equipo se pasa de
   * tiempo seria ruido en lugar de aviso. En el proyector ya esta el conteo a
   * la vista de todos.
   *
   * Se exige haberlo visto corriendo antes de avisar: quien entra tarde o se
   * reconecta recibe la fotografia con el cero ya puesto, y no hay que
   * vibrarle por un tiempo que se acabo sin el.
   *
   * El aviso se rearma en cuanto el cronometro vuelve a correr, que es lo que
   * pasa si el docente relanza la pregunta y el mismo alumno vuelve a pedir la
   * palabra. Ojo: el boton "Tiempo rebote" NO es ese caso, manda `timer:add` y
   * alarga la pregunta, no el turno de hablar.
   */
  const pisoMio = Boolean(teamId) && state?.floor?.teamId === teamId;
  const pisoClave = pisoMio && state?.floor ? `${ronda}:${state.floor.participantId}` : null;
  useEffect(() => {
    const siguiente = watchFloorClock(pisoVisto.current, pisoClave, floorMs);
    pisoVisto.current = { corriendo: siguiente.corriendo, avisado: siguiente.avisado };
    if (siguiente.avisar) play('floorTimeUp');
  }, [pisoClave, floorMs, play]);

  /*
   * Festejo y consuelo.
   *
   * Se dispara con `lastOutcome`, que viene del servidor, y no con el delta:
   * una pregunta con penalizacion en cero deja delta 0 al fallar, que es
   * indistinguible de no haber jugado. La clave incluye la ronda para que el
   * confeti salga una vez y no en cada repintado.
   */
  const outcome = teamId ? (state?.teams.find((t) => t.id === teamId)?.lastOutcome ?? null) : null;
  useEffect(() => {
    if (!outcome || ronda < 0) return;
    const clave = `${ronda}:${outcome}`;
    if (celebrado.current === clave) return;
    celebrado.current = clave;
    play(outcome, { target });
  }, [outcome, ronda, target, play]);

  /* Aparece el podio. Se arma el ref para que vuelva a sonar en otra sesion. */
  useEffect(() => {
    const visible = Boolean(state?.podiumVisible);
    if (visible && !enPodio.current) play('podium');
    enPodio.current = visible;
  }, [state, play]);
}
