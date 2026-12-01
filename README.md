# CRUD de Películas — conectado al EPN Event Manager

Examen 01 de Construcción y Evolución de Software. API REST para gestionar un
catálogo de películas (Node.js + Express + SQLite) que, cada vez que ocurre una
operación, envía un evento al **EPN Event Manager** (`POST /events`).

Este repositorio **no contiene** `epn-event-manager`: el Hub se ejecuta aparte,
desde el repositorio del grupo, en `http://localhost:3000`.

## Requisitos

- Node.js LTS (20 o 22) y npm.
- El `epn-event-manager` corriendo en `http://localhost:3000`.

## Puesta en marcha

```bash
npm install
npm start                # http://localhost:3001
```

El archivo `.env` es opcional (sin él se usan los valores por defecto). Para
crearlo: `cp .env.example .env` en Git Bash, o `Copy-Item .env.example .env`
en PowerShell.

Variables de entorno (`.env`):

| Variable | Valor por defecto | Uso |
| :--- | :--- | :--- |
| `PORT` | `3001` | Puerto del CRUD |
| `EVENT_MANAGER_URL` | `http://localhost:3000` | URL del Hub |

La interfaz web queda en `http://localhost:3001`. La base de datos
(`data/movies.sqlite`) se crea sola al arrancar y, si el catálogo está vacío,
se cargan 5 películas de ejemplo con sus pósters (`public/img/seed`). Para
volver a empezar de cero, detén el servidor y borra `data/movies.sqlite`.

## API REST

| Operación | Endpoint | `action` enviado al Hub |
| :--- | :--- | :--- |
| Listar / buscar | `GET /api/movies?q=texto&genre=Drama` | `QUERY` |
| Consultar una | `GET /api/movies/:id` | `QUERY` |
| Crear | `POST /api/movies` | `CREATE` |
| Actualizar | `PUT /api/movies/:id` | `UPDATE` |
| Eliminar | `DELETE /api/movies/:id` | `DELETE` |
| Estado | `GET /api/health` | — |

Cuerpo de una película:

```json
{
  "title": "Parasite",
  "director": "Bong Joon-ho",
  "genre": "Thriller",
  "year": 2019,
  "rating": 8.5,
  "synopsis": "Opcional"
}
```

El póster es opcional. Para enviarlo, usa `multipart/form-data` en `POST` y
`PUT` con el campo `poster` (JPG, PNG o WEBP, hasta 2 MB); las imágenes se
guardan en `public/uploads`. En `PUT`, `remove_poster=1` quita el póster y, si
no se envía ninguno, se conserva el actual. El cuerpo JSON sigue funcionando
cuando no hay imagen.

Validaciones: `title` obligatorio (máx. 150), `director` (máx. 100),
`genre` (máx. 50), `synopsis` (máx. 500), `year` entero entre 1888 y el año
actual + 5, `rating` entre 0 y 10. Los errores responden `400` con el detalle;
un id inexistente responde `404`.

## Integración con el Event Manager

Cada operación envía al Hub un evento con este formato (`src/eventClient.js`):

```json
{
  "source": "crud-peliculas",
  "entity": "movie",
  "action": "CREATE",
  "title": "Pelicula creada",
  "description": "Se agrego \"Parasite\" al catalogo",
  "payload": { "id": 1, "title": "Parasite", "year": 2019 }
}
```

- Si el Hub está apagado o responde con error, el CRUD **sigue funcionando**: el
  fallo se registra en consola y la respuesta incluye `X-Hub-Event: CREATE:failed`
  (o `:sent` si todo fue bien). La interfaz muestra ese resultado en el panel
  "Actividad enviada al Hub".
- Solo se envían los campos del contrato del Hub, con textos cortos, para
  respetar sus validaciones de longitud.

Para comprobar que los eventos llegaron:

- `GET http://localhost:3000/events`
- `GET http://localhost:3000/stats`
- `GET http://localhost:3000/events/source/crud-peliculas`

## Pruebas

```bash
npm test
```

Las pruebas levantan la API con una base en memoria y un Hub simulado, y
verifican las 4 operaciones, las validaciones, los 404 y el comportamiento con
el Hub apagado.
