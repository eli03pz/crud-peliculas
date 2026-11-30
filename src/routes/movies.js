const express = require('express');
const db = require('../db');
const { sendEvent } = require('../eventClient');
const { validateMovie, parseId } = require('../validation');

const router = express.Router();

const selectById = db.prepare('SELECT * FROM movies WHERE id = ?');

/** Envia el evento al Hub y deja el resultado en una cabecera de la respuesta. */
async function notifyHub(res, event) {
  const sent = await sendEvent(event);
  res.set('X-Hub-Event', `${event.action}:${sent ? 'sent' : 'failed'}`);
}

function badRequest(res, errors) {
  return res.status(400).json({ error: 'Datos invalidos', details: errors });
}

function notFound(res, id) {
  return res.status(404).json({ error: `No existe la pelicula con id ${id}` });
}

// Listar / buscar -> QUERY
router.get('/', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const genre =
    typeof req.query.genre === 'string' ? req.query.genre.trim() : '';

  const where = [];
  const params = [];
  if (q) {
    where.push('(title LIKE ? OR director LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (genre) {
    where.push('genre = ?');
    params.push(genre);
  }
  const sql = `SELECT * FROM movies ${
    where.length ? `WHERE ${where.join(' AND ')}` : ''
  } ORDER BY id DESC`;
  const movies = db.prepare(sql).all(...params);

  await notifyHub(res, {
    action: 'QUERY',
    title: 'Consulta de peliculas',
    description: q || genre
      ? `Busqueda: ${[q && `texto "${q}"`, genre && `genero "${genre}"`]
          .filter(Boolean)
          .join(', ')}`
      : 'Se listo el catalogo completo',
    payload: { q: q || null, genre: genre || null, results: movies.length },
  });
  res.json(movies);
});

// Consultar una -> QUERY
router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, ['id debe ser un entero positivo']);

  const movie = selectById.get(id);
  if (!movie) return notFound(res, id);

  await notifyHub(res, {
    action: 'QUERY',
    title: 'Pelicula consultada',
    description: `Se consulto "${movie.title}"`,
    payload: { id: movie.id, title: movie.title },
  });
  res.json(movie);
});

// Crear -> CREATE
router.post('/', async (req, res) => {
  const { errors, value } = validateMovie(req.body);
  if (errors.length) return badRequest(res, errors);

  const info = db
    .prepare(
      `INSERT INTO movies (title, director, genre, year, rating, synopsis)
       VALUES (@title, @director, @genre, @year, @rating, @synopsis)`,
    )
    .run(value);
  const movie = selectById.get(info.lastInsertRowid);

  await notifyHub(res, {
    action: 'CREATE',
    title: 'Pelicula creada',
    description: `Se agrego "${movie.title}" al catalogo`,
    payload: { id: movie.id, title: movie.title, year: movie.year },
  });
  res.status(201).json(movie);
});

// Actualizar -> UPDATE
router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, ['id debe ser un entero positivo']);

  const current = selectById.get(id);
  if (!current) return notFound(res, id);

  const { errors, value } = validateMovie(req.body);
  if (errors.length) return badRequest(res, errors);

  db.prepare(
    `UPDATE movies
        SET title=@title, director=@director, genre=@genre, year=@year,
            rating=@rating, synopsis=@synopsis,
            updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id=@id`,
  ).run({ ...value, id });
  const movie = selectById.get(id);

  await notifyHub(res, {
    action: 'UPDATE',
    title: 'Pelicula actualizada',
    description: `Se modifico "${current.title}"`,
    payload: { id: movie.id, before: current.title, after: movie.title },
  });
  res.json(movie);
});

// Eliminar -> DELETE
router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(res, ['id debe ser un entero positivo']);

  const movie = selectById.get(id);
  if (!movie) return notFound(res, id);

  db.prepare('DELETE FROM movies WHERE id = ?').run(id);

  await notifyHub(res, {
    action: 'DELETE',
    title: 'Pelicula eliminada',
    description: `Se elimino "${movie.title}" del catalogo`,
    payload: { id: movie.id, title: movie.title },
  });
  res.json({ deleted: true, id });
});

module.exports = router;
