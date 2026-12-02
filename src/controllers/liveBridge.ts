/**
 * PUENTE entre las rutas HTTP y el motor en vivo.
 *
 * Hace falta porque conviven VARIAS copias de `liveController`. Next compila
 * las rutas en su propio grafo de modulos, y `server.ts` importa el servidor
 * de sockets fuera de el, asi que cada lado carga el modulo por su cuenta.
 *
 * Cada copia tiene su propio `Map` de salas. La del servidor de sockets es la
 * que tiene las salas de verdad; las de las rutas lo tienen vacio. Por eso una
 * ruta que llamaba al motor directamente hablaba con su propia copia, no
 * encontraba la sala y SE CALLABA: agregar una pregunta con la sesion abierta
 * no llegaba nunca a la consola, y lo mismo el resto de avisos por HTTP.
 *
 * Lo unico que cruza la frontera es el codigo de la sala, una cadena. El
 * trabajo lo hace quien tiene las salas, con sus propios modelos de Mongoose;
 * asi no se pasean documentos entre copias, que es la otra forma de que esto
 * salga mal.
 *
 * El registro vive en un `Symbol.for`, que es por proceso y no por modulo:
 * justo lo que no se duplica.
 *
 * OJO, y esto se midio imprimiendo `process.pid`:
 *
 * - Con `npm start` (lo que corre en Render) todo esta en UN proceso: dos
 *   copias del modulo, el mismo `globalThis`, y la señal llega. Ahi funciona.
 * - Con `npm run dev`, Next atiende las rutas en procesos APARTE del que tiene
 *   los sockets. No comparten `globalThis`, asi que la señal no llega y no hay
 *   mecanismo en memoria que la haga llegar. En desarrollo, para ver en la
 *   consola una pregunta agregada a media sesion hay que recargarla.
 *
 * Si algun dia hace falta que tambien funcione en desarrollo, o que funcione
 * con mas de una instancia del servidor, esto se queda corto: tocaria avisar
 * por fuera del proceso (un comando por el socket desde el navegador que hizo
 * el cambio, o escuchar los cambios de la coleccion en Mongo).
 */

/** Las dos cosas que HTTP puede cambiar por detras de una sala viva. */
export type LiveSignal = 'activity' | 'roster';

type Oyente = (code: string) => Promise<void> | void;

const CLAVE = Symbol.for('amai.activity.liveBridge');

interface Registro {
  oyentes: Map<LiveSignal, Oyente>;
}

function registro(): Registro {
  const global = globalThis as typeof globalThis & { [CLAVE]?: Registro };
  global[CLAVE] ??= { oyentes: new Map() };
  return global[CLAVE];
}

/**
 * Apunta quien atiende una señal.
 *
 * Hay uno solo, el motor que tiene las salas, y por eso se REEMPLAZA en vez de
 * acumularse: con la recarga en caliente esto se vuelve a llamar, y dos
 * oyentes relerian la actividad y difundirian el estado dos veces.
 */
export function listenLive(signal: LiveSignal, oyente: Oyente) {
  registro().oyentes.set(signal, oyente);
}

/**
 * Manda una señal y espera a que se atienda, para que quien responde el HTTP
 * ya devuelva la foto nueva.
 *
 * Si nadie escucha no pasa nada: puede que no haya sala viva, o que esto corra
 * en una prueba sin capa de sockets.
 */
export async function signalLive(signal: LiveSignal, code: string) {
  await registro().oyentes.get(signal)?.(code);
}
