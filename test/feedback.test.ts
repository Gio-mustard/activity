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
import { HAPTIC_PATTERNS, hapticsSupported } from '../src/feedback/haptics';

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

describe('vibracion sin soporte', () => {
  it('se reconoce que este entorno no vibra, como iOS', () => {
    assert.equal(hapticsSupported(), false);
  });
});
