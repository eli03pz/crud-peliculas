const LIMITS = {
  title: 150,
  director: 100,
  genre: 50,
  synopsis: 500,
  minYear: 1888,
};

function optionalText(value, field, max, errors) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    errors.push(`${field} debe ser texto`);
    return null;
  }
  const text = value.trim();
  if (text.length > max) {
    errors.push(`${field} no puede superar ${max} caracteres`);
  }
  return text || null;
}

/**
 * Valida y normaliza el cuerpo de una pelicula.
 * Devuelve { errors, value }; si hay errores, value no debe usarse.
 */
function validateMovie(body) {
  const errors = [];
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['El cuerpo debe ser un objeto JSON'], value: null };
  }

  let title = null;
  if (typeof body.title !== 'string' || body.title.trim() === '') {
    errors.push('title es obligatorio y debe ser texto');
  } else {
    title = body.title.trim();
    if (title.length > LIMITS.title) {
      errors.push(`title no puede superar ${LIMITS.title} caracteres`);
    }
  }

  const director = optionalText(body.director, 'director', LIMITS.director, errors);
  const genre = optionalText(body.genre, 'genre', LIMITS.genre, errors);
  const synopsis = optionalText(body.synopsis, 'synopsis', LIMITS.synopsis, errors);

  let year = null;
  if (body.year !== undefined && body.year !== null && body.year !== '') {
    const maxYear = new Date().getFullYear() + 5;
    year = Number(body.year);
    if (!Number.isInteger(year) || year < LIMITS.minYear || year > maxYear) {
      errors.push(`year debe ser un entero entre ${LIMITS.minYear} y ${maxYear}`);
    }
  }

  let rating = null;
  if (body.rating !== undefined && body.rating !== null && body.rating !== '') {
    rating = Number(body.rating);
    if (!Number.isFinite(rating) || rating < 0 || rating > 10) {
      errors.push('rating debe ser un numero entre 0 y 10');
    }
  }

  return { errors, value: { title, director, genre, year, rating, synopsis } };
}

/** Convierte :id a entero positivo o devuelve null. */
function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

module.exports = { validateMovie, parseId, LIMITS };
