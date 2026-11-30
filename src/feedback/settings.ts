'use client';

/**
 * Preferencia de silencio, compartida por los canales que hacen ruido.
 *
 * Vive fuera de React porque la consultan los canales, que no son
 * componentes. El provider se suscribe para repintar el boton.
 *
 * Silenciar apaga el sonido y la vibracion, no el confeti: lo que molesta en
 * un salon con treinta telefonos es el ruido, y el canal visual es justo el
 * que si llega a todos los aparatos.
 */
const KEY = 'amai:feedback:muted';

/*
 * Mismo respaldo en memoria que la identidad del participante: en Safari con
 * navegacion privada `localStorage` lanza al escribir. Aqui perder el ajuste
 * al recargar es un detalle, pero una excepcion sin atrapar tumbaria la
 * pantalla entera por un boton de sonido.
 */
let silenciado = false;
const oyentes = new Set<() => void>();

/** Lee la preferencia guardada. Idempotente: el provider la llama al montar. */
export function loadMuted(): boolean {
  try {
    silenciado = localStorage.getItem(KEY) === '1';
  } catch {
    /* sin almacenamiento: queda el valor en memoria */
  }
  return silenciado;
}

export function isMuted(): boolean {
  return silenciado;
}

export function setMuted(valor: boolean) {
  silenciado = valor;
  try {
    localStorage.setItem(KEY, valor ? '1' : '0');
  } catch {
    /* sin almacenamiento: dura lo que dure la pestaña */
  }
  for (const oyente of oyentes) oyente();
}

/** Avisa de los cambios. Devuelve la baja, como espera `useSyncExternalStore`. */
export function subscribeMuted(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}
