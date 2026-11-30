/**
 * Pruebas del modulo de feedback que no necesitan navegador.
 *
 * Lo que de verdad se protege aqui es el catalogo: agregar un momento nuevo y
 * olvidar su patron de vibracion no rompe nada, simplemente no pasa nada en
 * el telefono, que es el tipo de fallo que nadie nota hasta la clase.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FEEDBACK_EVENTS, type FeedbackEvent } from '../src/feedback/events';
import { HAPTIC_PATTERNS, createHapticsChannel, hapticsSupported } from '../src/feedback/haptics';
import { SOUND_FILES, SOUND_VOLUME } from '../src/feedback/sound';
import { isMuted, loadMuted, setMuted, subscribeMuted } from '../src/feedback/settings';

const MOMENTOS = Object.keys(FEEDBACK_EVENTS) as FeedbackEvent[];

describe('catalogo de momentos', () => {
  it('tiene un patron de vibracion para cada momento', () => {
    const sinPatron = MOMENTOS.filter((m) => HAPTIC_PATTERNS[m] === undefined);
    assert.deepEqual(sinPatron, []);
  });

  it('no define patrones para momentos que no existen', () => {
    const sobrantes = Object.keys(HAPTIC_PATTERNS).filter((k) => !MOMENTOS.includes(k as FeedbackEvent));
    assert.deepEqual(sobrantes, []);
  });

  it('usa vibraciones cortas, que el telefono esta en la mano toda la clase', () => {
    for (const momento of MOMENTOS) {
      const patron = HAPTIC_PATTERNS[momento];
      const total = Array.isArray(patron) ? patron.reduce((a, b) => a + b, 0) : (patron ?? 0);
      assert.ok(total <= 500, `${momento} vibra ${total} ms, demasiado`);
    }
  });
});

describe('canal de sonido', () => {
  it('arranca sin archivos, asi que el provider lo salta', () => {
    assert.deepEqual(Object.keys(SOUND_FILES), []);
  });

  it('sale con el volumen bajo, por el salon lleno', () => {
    assert.ok(SOUND_VOLUME > 0 && SOUND_VOLUME <= 0.5);
  });
});

describe('vibracion sin soporte', () => {
  it('se reconoce que este entorno no vibra, como iOS', () => {
    assert.equal(hapticsSupported(), false);
  });
});

describe('silenciador', () => {
  it('empieza encendido', () => {
    assert.equal(loadMuted(), false);
    assert.equal(isMuted(), false);
  });

  it('sobrevive sin localStorage, como Safari en privado', () => {
    // En node no existe `localStorage`: si no estuviera atrapado, esto lanza.
    setMuted(true);
    assert.equal(isMuted(), true);
    setMuted(false);
    assert.equal(isMuted(), false);
  });

  it('avisa a quien este suscrito y permite darse de baja', () => {
    let avisos = 0;
    const baja = subscribeMuted(() => {
      avisos += 1;
    });
    setMuted(true);
    setMuted(false);
    assert.equal(avisos, 2);
    baja();
    setMuted(true);
    assert.equal(avisos, 2);
    setMuted(false);
  });

  /*
   * Finge el almacenamiento del navegador, que en node no existe.
   *
   * Igual que con `navigator`: `defineProperty` y no una asignacion, y una
   * asercion dentro de la prueba de que el doble responde, para que no pueda
   * pasar sin probar nada si algun dia node trae su propio `localStorage`.
   */
  function conAlmacenamiento(guardado: string | null, prueba: () => void) {
    const previo = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const datos = new Map<string, string>();
    if (guardado !== null) datos.set('amai:feedback:muted', guardado);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (clave: string) => datos.get(clave) ?? null,
        setItem: (clave: string, valor: string) => void datos.set(clave, valor),
      },
    });
    try {
      prueba();
    } finally {
      if (previo) Object.defineProperty(globalThis, 'localStorage', previo);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  }

  it('repinta el boton cuando encuentra un silencio de otra visita', () => {
    setMuted(false); // como el primer render, que no sabe de preferencias
    conAlmacenamiento('1', () => {
      assert.equal(localStorage.getItem('amai:feedback:muted'), '1', 'el doble responde');
      let avisos = 0;
      const baja = subscribeMuted(() => {
        avisos += 1;
      });
      assert.equal(loadMuted(), true);
      assert.equal(avisos, 1, 'sin aviso, useSyncExternalStore no vuelve a leer y el boton miente');
      baja();
    });
    setMuted(false);
  });

  it('no repinta si lo guardado es lo que ya tenia', () => {
    setMuted(false);
    conAlmacenamiento('0', () => {
      let avisos = 0;
      const baja = subscribeMuted(() => {
        avisos += 1;
      });
      assert.equal(loadMuted(), false);
      assert.equal(avisos, 0, 'leer lo mismo no tiene que provocar un render');
      baja();
    });
  });
});

describe('el canal haptico espera al gesto', () => {
  /*
   * Finge un telefono que si sabe vibrar y anota lo que le piden.
   *
   * Hace falta `defineProperty` y no una asignacion: node ya trae su propio
   * `navigator` como getter, asi que `globalThis.navigator = ...` no hace
   * nada y la prueba pasaria sin probar nada.
   */
  function conNavegador(prueba: (vibras: (number | number[])[]) => void) {
    const vibras: (number | number[])[] = [];
    const previo = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        vibrate: (p: number | number[]) => {
          vibras.push(p);
          return true;
        },
      },
    });
    try {
      prueba(vibras);
    } finally {
      if (previo) Object.defineProperty(globalThis, 'navigator', previo);
      else Reflect.deleteProperty(globalThis, 'navigator');
    }
  }

  it('el doble de navegador si llega al canal', () => {
    conNavegador(() => {
      assert.equal(hapticsSupported(), true);
    });
  });

  it('no vibra antes del primer toque', () => {
    conNavegador((vibras) => {
      const canal = createHapticsChannel();
      canal.play('buzz');
      assert.deepEqual(vibras, []);
    });
  });

  it('vibra en cuanto hubo toque', () => {
    conNavegador((vibras) => {
      const canal = createHapticsChannel();
      canal.unlock?.();
      canal.play('buzz');
      assert.deepEqual(vibras, [HAPTIC_PATTERNS.buzz]);
    });
  });

  it('no vibra si esta silenciado, aunque haya habido toque', () => {
    conNavegador((vibras) => {
      const canal = createHapticsChannel();
      canal.unlock?.();
      setMuted(true);
      canal.play('buzz');
      setMuted(false);
      assert.deepEqual(vibras, []);
    });
  });

  it('ignora un momento sin patron en lugar de vibrar cualquier cosa', () => {
    conNavegador((vibras) => {
      const canal = createHapticsChannel();
      canal.unlock?.();
      canal.play('noExiste' as never);
      assert.deepEqual(vibras, []);
    });
  });
});
