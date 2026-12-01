require('dotenv').config();
const path = require('node:path');
const cors = require('cors');
const express = require('express');
const moviesRouter = require('./routes/movies');

function createApp() {
  const app = express();
  app.use(cors({ exposedHeaders: ['X-Hub-Event'] }));
  app.use(express.json({ limit: '50kb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/movies', moviesRouter);

  // JSON mal formado, cuerpo demasiado grande, etc.
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON invalido' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'El cuerpo es demasiado grande' });
    }
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'El poster supera los 2 MB' });
    }
    if (err.code === 'INVALID_IMAGE' || err.name === 'MulterError') {
      return res.status(400).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const port = process.env.PORT || 3001;
  const seeded = require('./seed').seedIfEmpty();
  if (seeded) console.log(`Se cargaron ${seeded} peliculas de ejemplo`);
  createApp().listen(port, () => {
    console.log(`CRUD de peliculas en http://localhost:${port}`);
    console.log(
      `Event Manager: ${process.env.EVENT_MANAGER_URL || 'http://localhost:3000'}`,
    );
  });
}
