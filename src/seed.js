const db = require('./db');

// Películas de ejemplo con sus posters (public/img/seed). Los puntajes son
// valores de muestra y se pueden editar desde la interfaz.
const SAMPLE_MOVIES = [
  {
    title: 'Rocky',
    director: 'John G. Avildsen',
    genre: 'Drama',
    year: 1976,
    rating: 8.1,
    synopsis:
      'Un boxeador de Filadelfia recibe la oportunidad de pelear por el título mundial.',
    poster: 'img/seed/rocky.png',
  },
  {
    title: 'Harry Potter y la piedra filosofal',
    director: 'Chris Columbus',
    genre: 'Fantasía',
    year: 2001,
    rating: 7.6,
    synopsis:
      'Un niño descubre que es mago y empieza sus estudios en el colegio Hogwarts.',
    poster: 'img/seed/harry-potter.png',
  },
  {
    title: 'Sinners',
    director: 'Ryan Coogler',
    genre: 'Terror',
    year: 2025,
    rating: 7.5,
    synopsis:
      'Dos hermanos gemelos vuelven a su pueblo del Misisipi y enfrentan una amenaza sobrenatural.',
    poster: 'img/seed/sinners.png',
  },
  {
    title: 'Deadpool 2',
    director: 'David Leitch',
    genre: 'Acción',
    year: 2018,
    rating: 7.6,
    synopsis:
      'Deadpool arma un equipo para proteger a un joven mutante de un soldado del futuro.',
    poster: 'img/seed/deadpool-2.webp',
  },
  {
    title: 'Shrek',
    director: 'Andrew Adamson',
    genre: 'Animación',
    year: 2001,
    rating: 7.9,
    synopsis:
      'Un ogro acepta rescatar a una princesa para recuperar la paz de su pantano.',
    poster: 'img/seed/shrek.png',
  },
];

/**
 * Carga las películas de ejemplo solo si el catalogo está vacío. Inserta
 * directo en la base: no genera eventos hacia el Hub.
 */
function seedIfEmpty() {
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM movies').get();
  if (total > 0) return 0;

  const insert = db.prepare(
    `INSERT INTO movies (title, director, genre, year, rating, synopsis, poster)
     VALUES (@title, @director, @genre, @year, @rating, @synopsis, @poster)`,
  );
  db.transaction((movies) => movies.forEach((movie) => insert.run(movie)))(
    SAMPLE_MOVIES,
  );
  return SAMPLE_MOVIES.length;
}

module.exports = { seedIfEmpty, SAMPLE_MOVIES };
