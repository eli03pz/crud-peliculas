const express = require('express');
const db = require('../db');
const { sendEvent } = require('../eventClient');
const { upload, posterPath, removePoster } = require('../upload');
const { validateMovie, parseId } = require('../validation');

const router = express.Router();

const selectById = db.prepare('SELECT * FROM movies WHERE id = ?');

/** Envia el evento al Hub y deja el resultado en una cabecera de la respuesta. */
async function notifyHub(res, event) {
  const sent = await sendEvent(event);
  res.set('X-Hub-Event', `${event.action}:${sent ? 'sent' : 'failed'}`);
}

/** Responde 400 y descarta el poster que ya se haya subido en esta peticion. */
function badRequest(req, res, errors) {
  if (req.file) removePoster(posterPath(req.file));
  return res.status(400).json({ error: 'Datos invalidos', details: errors });
}

function notFound(req, res, id) {
  if (req.file) removePoster(posterPath(req.file));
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
    description:
      q || genre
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
  if (!id) return badRequest(req, res, ['id debe ser un entero positivo']);

  const movie = selectById.get(id);
  if (!movie) return notFound(req, res, id);

  await notifyHub(res, {
    action: 'QUERY',
    title: 'Pelicula consultada',
    description: `Se consulto "${movie.title}"`,
    payload: { id: movie.id, title: movie.title },
  });
  res.json(movie);
});

// Crear -> CREATE (JSON o multipart con el campo "poster")
router.post('/', upload.single('poster'), async (req, res) => {
  const { errors, value } = validateMovie(req.body);
  if (errors.length) return badRequest(req, res, errors);

  const poster = req.file ? posterPath(req.file) : null;
  const info = db
    .prepare(
      `INSERT INTO movies (title, director, genre, year, rating, synopsis, poster)
       VALUES (@title, @director, @genre, @year, @rating, @synopsis, @poster)`,
    )
    .run({ ...value, poster });
  const movie = selectById.get(info.lastInsertRowid);

  await notifyHub(res, {
    action: 'CREATE',
    title: 'Pelicula creada',
    description: `Se agrego "${movie.title}" al catalogo`,
    payload: { id: movie.id, title: movie.title, year: movie.year },
  });
  res.status(201).json(movie);
});

// Actualizar -> UPDATE. Con "poster" reemplaza la imagen; con
// remove_poster=1 la quita; sin ninguno la conserva.
router.put('/:id', upload.single('poster'), async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return badRequest(req, res, ['id debe ser un entero positivo']);

  const current = selectById.get(id);
  if (!current) return notFound(req, res, id);

  const { errors, value } = validateMovie(req.body);
  if (errors.length) return badRequest(req, res, errors);

  let poster = current.poster;
  if (req.file) {
    poster = posterPath(req.file);
  } else if (['1', 'true'].includes(String(req.body.remove_poster))) {
    poster = null;
  }

  db.prepare(
    `UPDATE movies
        SET title=@title, director=@director, genre=@genre, year=@year,
            rating=@rating, synopsis=@synopsis, poster=@poster,
            updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id=@id`,
  ).run({ ...value, poster, id });
  if (poster !== current.poster) removePoster(current.poster);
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
  if (!id) return badRequest(req, res, ['id debe ser un entero positivo']);

  const movie = selectById.get(id);
  if (!movie) return notFound(req, res, id);

  db.prepare('DELETE FROM movies WHERE id = ?').run(id);
  removePoster(movie.poster);

  await notifyHub(res, {
    action: 'DELETE',
    title: 'Pelicula eliminada',
    description: `Se elimino "${movie.title}" del catalogo`,
    payload: { id: movie.id, title: movie.title },
  });
  res.json({ deleted: true, id });
});

module.exports = router;
