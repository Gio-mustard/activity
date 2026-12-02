# Capa de RUTEO

> `src/app/` — App Router de Next. Adaptadores delgados, no lógica.

## Qué hace

Dos cosas, ninguna de negocio:

1. **Páginas** (`page.tsx`): resuelven los parámetros de la URL y montan la
   pantalla correspondiente de `views/screens/`. Suelen tener cinco líneas.
2. **Route handlers** (`api/*/route.ts`): parsean la petición, llaman a un
   controlador y serializan el resultado.

## Rutas de página

| Ruta | Pantalla |
|---|---|
| `/` | Inicio: entrar con código o crear actividad |
| `/admin/nueva` | Crear la sala |
| `/admin/[code]/configuracion` | Equipos y banco de preguntas |
| `/admin/[code]/consola` | Consola en vivo del docente |
| `/admin/[code]/podio` | Resultados y bitácora |
| `/pantalla/[code]` | Proyector del salón (solo lectura) |
| `/unirse/[code]` | Identificarse y elegir equipo |
| `/jugar/[code]` | Pulsador del participante |

## API

| Método y ruta | Para qué |
|---|---|
| `POST /api/activities` | Crear sala; devuelve código de sala y de administrador |
| `POST /api/admin/resolve` | Volver a una sala desde el inicio con el código de administrador (o el de sala) |
| `GET · PATCH · DELETE /api/activities/[code]` | Leer, editar o borrar la actividad |
| `POST /api/activities/[code]/questions` | Agregar pregunta |
| `DELETE /api/activities/[code]/questions` | Vaciar el banco entero (no en vivo) |
| `POST /api/activities/[code]/questions/import` | Alta de un lote desde un JSON |
| `PATCH · DELETE · POST /api/activities/[code]/questions/[id]` | Editar, borrar, reordenar |
| `PATCH /api/activities/[code]/teams/[id]` | Editar un equipo |
| `POST /api/activities/[code]/reset` | Poner puntajes a cero |
| `GET /api/lobby/[code]` | Datos públicos de ingreso (acepta código de sala o de equipo) |
| `POST /api/join` | Alta del participante |
| `GET /api/identity/[id]` | Revalidar la identidad guardada en el navegador |
| `GET /api/podium/[code]` | Podio y bitácora |
| `GET /api/health` | Diagnóstico de la conexión a Mongo |

## Autenticación

No hay cuentas. Las rutas de administración exigen la cabecera `x-admin-code`,
que se compara contra `activity.adminCode`. El navegador del docente guarda ese
código en `localStorage` y `views/components/AdminGate.tsx` lo pide la primera
vez en cada dispositivo.

`POST /api/admin/resolve` es el atajo desde la pantalla de inicio: acepta el
código de administrador o el de la sala. Es POST y no GET a propósito, para que
el código de administrador no acabe en la URL, el historial ni los logs. Solo
devuelve ese código cuando fue justamente el que se tecleó.

Las mutaciones en vivo (veredictos, cronómetro, puntajes) **no pasan por HTTP**:
viajan por WebSocket, donde el rol se validó una sola vez al entrar a la sala.

## Relación con las otras capas

```
app/page.tsx      ──monta──>   views/screens/
app/api/route.ts  ──llama──>   controllers/  ──>  models/
```

Después de cada mutación HTTP que afecte una sala abierta, el handler llama a
`notifyActivityChanged(code)` para que el motor relea y difunda: así, agregar o
editar una pregunta desde Configuración se ve al instante en la consola y en el
proyector.

Ese aviso **no es una llamada directa**, y no puede serlo: las rutas y el motor
en vivo corren en copias distintas del módulo, cada una con su propio mapa de
salas en memoria. Va por `controllers/liveBridge.ts`, que lleva el registro de
oyentes en un `Symbol.for` del proceso. Ahí está escrito el detalle, incluida la
diferencia medida entre `npm start` (un proceso: funciona) y `npm run dev`
(Next atiende las rutas en procesos aparte: no llega, hay que recargar la
consola). Si agregas una ruta que cambie el banco o los equipos, llama al aviso
igual; si la escribes y en desarrollo no ves el efecto, es esto y no tu código.

Con la sesión en vivo, **borrar o reordenar** una pregunta se rechaza con 409:
la ronda en curso apunta a una posición del banco, así que quitar o mover una
le cambiaría la pregunta debajo a quien está respondiendo. Agregar y corregir
sí se pueden.
