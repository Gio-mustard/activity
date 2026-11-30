# Capa `feedback`

Respuesta sensorial a lo que pasa en el juego: confeti al acertar, sacudida al
fallar, vibracion en cada momento y sonido en cuanto haya archivos.

## Por que es una capa y no un par de funciones sueltas

Las pantallas piden un **momento del juego**, no un efecto:

```tsx
const { play } = useFeedback();
play('buzz');
```

El pulsador no sabe si pulsar suena, vibra o no hace nada. Gracias a eso se
puede agregar el sonido sin volver a abrir `BuzzerScreen`, y se puede apagar
un canal entero sin tocar una sola vista.

## Piezas

| Archivo | Que hace |
| --- | --- |
| `events.ts` | Catalogo cerrado de momentos y el contrato `FeedbackChannel`. |
| `visual.ts` | **Implementado.** Confeti en canvas y sacudida de pantalla. |
| `haptics.ts` | **Implementado.** Patrones de vibracion por momento. |
| `sound.ts` | **Cableado, mudo.** Solo falta llenar `SOUND_FILES`. |
| `settings.ts` | Preferencia de silencio, fuera de React porque la leen los canales. |
| `FeedbackProvider.tsx` | Monta los canales, desbloquea el audio y expone `useFeedback()`. |
| `useRoomFeedback.ts` | Traduce el estado en vivo a momentos. |

## Los momentos y quien los dispara

`useRoomFeedback` mira el estado del socket y detecta los **cambios**; las
guardas por ronda estan ahi para que un efecto no se repita en cada tick del
cronometro.

| Momento | Quien lo dispara |
| --- | --- |
| `questionStart` | `useRoomFeedback`, al pasar la fase a `running`. |
| `timeUp` | `useRoomFeedback`, cuando el reloj llega a cero en `running`. |
| `floor` | `useRoomFeedback`, cuando el equipo del espectador toma la palabra. |
| `floorTimeUp` | `useRoomFeedback`, cuando se acaba el tiempo de hablar de su equipo. |
| `correct` / `incorrect` | `useRoomFeedback`, con `team.lastOutcome`. |
| `podium` | `useRoomFeedback`, al volverse visible el podio. |
| `buzz` | `BuzzerScreen`, en el propio gesto, antes de la red. |

`buzz` es el unico que no sale de un cambio de estado: esperar el acuse del
servidor haria que la vibracion llegara tarde y se sintiera como un error de
la app, no como la respuesta al dedo del alumno.

## Quien escucha hoy

- **`BuzzerScreen`** (el telefono) recibe todos los momentos, porque tiene
  equipo.
- **`ScreenView`** (el proyector) recibe solo los de sala: `questionStart`,
  `timeUp` y `podium`.

`floorTimeUp` es a proposito solo del equipo que tiene la palabra. Es el unico
a quien le toca callarse, y treinta telefonos vibrando cada vez que un equipo
se pasa de tiempo seria ruido en lugar de aviso; en el proyector el conteo ya
esta a la vista de todos.

Queda por decidir si el sonido debe salir por la bocina del salon en lugar de
por treinta telefonos. Si se opta por eso, el cambio es quitar la llamada a
`useRoomFeedback` del pulsador o darle canales distintos segun el rol; no hay
que tocar los momentos.

## Los dos relojes

`timeUp` y `floorTimeUp` no se detectan igual, y la diferencia no es un
capricho:

- El de la **pregunta** se lee de `state.timer.remainingMs`, verdad del
  servidor. Al agotarse, el servidor revela en el mismo instante y difunde una
  fotografia nueva, asi que el cero siempre llega en el estado.
- El de **hablar** se lee del reloj de `useLiveRoom`, que el hook recibe en
  `floorMs`. Al agotarse, el servidor NO cambia de fase: espera el veredicto
  del docente. Como no hay cambio de estado no difunde fotografia, manda un
  tick y se calla, de modo que `state.floor.remainingMs` se queda con el valor
  de la fotografia anterior y nunca se ve el cero ahi.

La decision de avisar vive en `watchFloorClock`, aparte del efecto y sin
React, porque es la parte que puede estar mal: no avisar a quien llega con el
cronometro ya en cero, avisar una sola vez, y rearmarse cuando el cronometro
vuelve a correr (relanzar la pregunta con el mismo alumno pidiendo la palabra).
El boton "Tiempo rebote" de la consola no es ese caso: manda `timer:add` y
alarga la pregunta, no el turno de hablar.

## Falta para que suene

1. Dejar los archivos en `public/sounds/` (la carpeta no existe todavia):
   cortos, normalizados y pocos.
2. Nombrarlos en `SOUND_FILES`, en `sound.ts`.

Nada mas. `ready` se calcula solo a partir de ese mapa, y la precarga, el
desbloqueo por gesto, el silenciador y el volumen ya estan puestos.

## El silenciador

`settings.ts` guarda la preferencia en `localStorage` con respaldo en memoria,
por lo mismo que la identidad del participante: en Safari con navegacion
privada `setItem` lanza. Apaga **sonido y vibracion**, no el confeti: lo que
molesta en un salon lleno es el ruido, y el canal visual es el unico que llega
a todos los aparatos. El boton vive en el encabezado del pulsador.

Al montar, el provider llama a `loadMuted()`, que **avisa a los suscriptores**
si lo guardado no coincide con lo que hay en memoria. Ese aviso no es un
detalle: el primer render dice "con sonido" en los dos lados, porque el
servidor no tiene `localStorage`, y `useSyncExternalStore` solo vuelve a
consultar cuando la suscripcion avisa.

## Relacion con las otras capas

- **views** es quien la usa: envuelve la app en `FeedbackProvider` y llama a
  `useRoomFeedback()` o a `play()`.
- **realtime** no la toca. El estado llega por el socket y es la vista la que
  decide que eso merece un festejo; el servidor no manda efectos.
- **controllers** tampoco. Lo unico que aporta el servidor es el dato
  `team.lastOutcome`, que dice si la ronda se gano o se perdio, porque con
  penalizacion en cero el delta no alcanza para distinguirlo.

## Agregar un canal

Implementar `FeedbackChannel` y sumarlo en `FeedbackProvider`. Mientras
`ready` sea `false`, el provider lo salta: se puede dejar a medias sin
estorbar. Si necesita un gesto del usuario para arrancar, que implemente
`unlock()`; el provider lo llama en el primer toque de la pagina.

## Tres cosas aprendidas que conviene no reaprender

- Safari en iOS no soporta `navigator.vibrate`. En iPhone el canal haptico no
  hara nada por bien que se afinen los patrones; el visual es el unico que
  llega a todos.
- Los navegadores no dejan sonar audio hasta que el usuario toca la pagina.
  Por eso el provider escucha el primer `pointerdown` de la sesion, en fase de
  captura, y avisa a los canales: si se esperara al primer efecto, ese se
  perderia siempre.
- Guardar una preferencia no es lo mismo que mostrarla. `loadMuted()` cambiaba
  el valor sin avisar, asi que el silencio se aplicaba de verdad pero el boton
  seguia diciendo "Sonido encendido", y hacian falta dos toques para volver a
  oir. Un estado que se lee fuera de React tiene que avisar siempre que cambie,
  tambien cuando el cambio viene de leer el disco.
