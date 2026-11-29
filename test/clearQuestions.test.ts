/**
 * Pruebas del boton que vacia el banco de preguntas.
 *
 * Es la accion mas destructiva de la pantalla de configuracion, asi que
 * importan los limites: que no se pueda en vivo y que diga cuantas borro.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongo: MongoMemoryServer;
let activities: typeof import('../src/controllers/activityController');

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'amai_clear_test';
  await import('../src/models');
  activities = await import('../src/controllers/activityController');
});

after(async () => {
  const mongoose = (await import('mongoose')).default;
  await mongoose.disconnect();
  await mongo.stop();
});

/** Actividad con tres preguntas abiertas. */
async function salaConPreguntas() {
  const activity = await activities.createActivity({
    title: 'Prueba de vaciado',
    teamCount: 2,
    teamCapacity: 5,
    withSamples: false,
  });
  for (const prompt of ['Pregunta una', 'Pregunta dos', 'Pregunta tres']) {
    await activities.addQuestion(activity, { type: 'open', prompt });
  }
  return activity;
}

describe('vaciar el banco de preguntas', () => {
  it('borra todas y dice cuantas eran', async () => {
    const activity = await salaConPreguntas();
    const { removed } = await activities.clearQuestions(activity);
    assert.equal(removed, 3);
    assert.equal(activity.questions.length, 0);
  });

  it('deja el vaciado guardado en la base', async () => {
    const activity = await salaConPreguntas();
    await activities.clearQuestions(activity);
    const vuelto = await activities.findByJoinCode(activity.joinCode);
    assert.ok(vuelto, 'la actividad sigue existiendo');
    assert.equal(vuelto.questions.length, 0);
  });

  it('no toca los equipos', async () => {
    const activity = await salaConPreguntas();
    const antes = (await activities.getAdminSnapshot(activity)).teams.length;
    await activities.clearQuestions(activity);
    const despues = (await activities.getAdminSnapshot(activity)).teams.length;
    assert.equal(despues, antes);
    assert.equal(antes, 2);
  });

  it('se niega con la sesion en vivo', async () => {
    const activity = await salaConPreguntas();
    activity.status = 'live';
    await activity.save();
    await assert.rejects(() => activities.clearQuestions(activity), /en vivo/i);
    assert.equal(activity.questions.length, 3);
  });

  it('se niega si el banco ya esta vacio', async () => {
    const activity = await activities.createActivity({
      title: 'Sin preguntas',
      teamCount: 2,
      teamCapacity: 5,
      withSamples: false,
    });
    await assert.rejects(() => activities.clearQuestions(activity), /vacio/i);
  });

  it('reinicia el indice de la pregunta en curso', async () => {
    const activity = await salaConPreguntas();
    activity.live.questionIndex = 2;
    await activity.save();
    await activities.clearQuestions(activity);
    assert.equal(activity.live.questionIndex, -1);
  });

  it('permite volver a llenar el banco despues de vaciarlo', async () => {
    const activity = await salaConPreguntas();
    await activities.clearQuestions(activity);
    await activities.addQuestion(activity, { type: 'open', prompt: 'Pregunta nueva' });
    assert.equal(activity.questions.length, 1);
    assert.equal(activity.questions[0].prompt, 'Pregunta nueva');
  });
});
