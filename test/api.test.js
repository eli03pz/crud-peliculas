const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.DB_FILE = ':memory:';

const { createApp } = require('../src/server');

let hub;
let hubUrl;
let received = [];
let app;
let base;

before(async () => {
  // Hub simulado: guarda los eventos que recibe en POST /events.
  hub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received.push(JSON.parse(body));
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise((resolve) => hub.listen(0, resolve));
  hubUrl = `http://localhost:${hub.address().port}`;
  process.env.EVENT_MANAGER_URL = hubUrl;

  app = createApp().listen(0);
  await new Promise((resolve) => app.once('listening', resolve));
  base = `http://localhost:${app.address().port}/api/movies`;
});

after(() => {
  app.close();
  hub.close();
});

beforeEach(() => {
  received = [];
  process.env.EVENT_MANAGER_URL = hubUrl;
});

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const sample = {
  title: 'Parasite',
  director: 'Bong Joon-ho',
  genre: 'Thriller',
  year: 2019,
  rating: 8.5,
};

test('POST crea la pelicula y envia CREATE al Hub', async () => {
  const res = await fetch(base, json('POST', sample));
  const movie = await res.json();

  assert.equal(res.status, 201);
  assert.equal(movie.title, 'Parasite');
  assert.equal(res.headers.get('x-hub-event'), 'CREATE:sent');
  assert.equal(received.length, 1);
  assert.equal(received[0].action, 'CREATE');
  assert.equal(received[0].source, 'crud-peliculas');
  assert.equal(received[0].entity, 'movie');
  assert.equal(received[0].payload.id, movie.id);
});

test('POST con datos invalidos responde 400 y no envia evento', async () => {
  const res = await fetch(
    base,
    json('POST', { title: '', year: 1500, rating: 11, genre: 'x'.repeat(80) }),
  );
  const body = await res.json();

  assert.equal(res.status, 400);
  assert.ok(body.details.length >= 3);
  assert.equal(received.length, 0);
});

test('GET lista y busca enviando QUERY al Hub', async () => {
  await fetch(base, json('POST', { title: 'Alien', genre: 'Terror' }));
  received = [];

  const res = await fetch(`${base}?q=alien`);
  const list = await res.json();

  assert.equal(res.status, 200);
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Alien');
  assert.equal(received.length, 1);
  assert.equal(received[0].action, 'QUERY');
  assert.equal(received[0].payload.results, 1);
});

test('GET /:id devuelve la pelicula o 404', async () => {
  const created = await (
    await fetch(base, json('POST', { title: 'Heat' }))
  ).json();
  received = [];

  const ok = await fetch(`${base}/${created.id}`);
  assert.equal(ok.status, 200);
  assert.equal(received[0].action, 'QUERY');

  received = [];
  const missing = await fetch(`${base}/99999`);
  assert.equal(missing.status, 404);
  assert.equal(received.length, 0);

  const bad = await fetch(`${base}/abc`);
  assert.equal(bad.status, 400);
});

test('PUT actualiza y envia UPDATE; 404 si no existe', async () => {
  const created = await (
    await fetch(base, json('POST', { title: 'Matrix' }))
  ).json();
  received = [];

  const res = await fetch(
    `${base}/${created.id}`,
    json('PUT', { title: 'The Matrix', year: 1999 }),
  );
  const updated = await res.json();

  assert.equal(res.status, 200);
  assert.equal(updated.title, 'The Matrix');
  assert.equal(received[0].action, 'UPDATE');
  assert.equal(received[0].payload.before, 'Matrix');
  assert.equal(received[0].payload.after, 'The Matrix');

  const missing = await fetch(`${base}/99999`, json('PUT', { title: 'x' }));
  assert.equal(missing.status, 404);
});

test('DELETE elimina y envia DELETE al Hub', async () => {
  const created = await (
    await fetch(base, json('POST', { title: 'Borrame' }))
  ).json();
  received = [];

  const res = await fetch(`${base}/${created.id}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  assert.equal(received[0].action, 'DELETE');

  const again = await fetch(`${base}/${created.id}`);
  assert.equal(again.status, 404);
});

test('si el Hub esta apagado el CRUD sigue funcionando', async () => {
  process.env.EVENT_MANAGER_URL = 'http://localhost:1';

  const res = await fetch(base, json('POST', { title: 'Sin hub' }));

  assert.equal(res.status, 201);
  assert.equal(res.headers.get('x-hub-event'), 'CREATE:failed');
});

test('JSON mal formado responde 400', async () => {
  const res = await fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{mal',
  });
  assert.equal(res.status, 400);
});

// ---------------------------------------------------------------- posters

const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const uploaded = [];

function form(fields, file) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  if (file) {
    body.append('poster', new Blob([file.data], { type: file.type }), file.name);
  }
  return body;
}

const uploadedPath = (poster) => path.join(PUBLIC_DIR, poster);

after(() => {
  for (const poster of uploaded) fs.rmSync(uploadedPath(poster), { force: true });
});

test('POST con poster guarda la imagen y la expone en poster', async () => {
  const res = await fetch(base, {
    method: 'POST',
    body: form(
      { title: 'Con poster' },
      { data: PNG_1X1, type: 'image/png', name: 'p.png' },
    ),
  });
  const movie = await res.json();
  uploaded.push(movie.poster);

  assert.equal(res.status, 201);
  assert.match(movie.poster, /^uploads\/[\w-]+\.png$/);
  assert.ok(fs.existsSync(uploadedPath(movie.poster)));
  assert.equal(received[0].action, 'CREATE');
});

test('POST sin poster deja poster en null', async () => {
  const res = await fetch(base, json('POST', { title: 'Sin poster' }));
  assert.equal((await res.json()).poster, null);
});

test('un archivo que no es imagen responde 400 y no se guarda', async () => {
  const res = await fetch(base, {
    method: 'POST',
    body: form(
      { title: 'Archivo malo' },
      { data: Buffer.from('hola'), type: 'text/plain', name: 'a.txt' },
    ),
  });
  assert.equal(res.status, 400);
  assert.equal(received.length, 0);
});

test('una imagen de mas de 2 MB responde 413', async () => {
  const res = await fetch(base, {
    method: 'POST',
    body: form(
      { title: 'Muy grande' },
      { data: Buffer.alloc(2 * 1024 * 1024 + 1), type: 'image/png', name: 'g.png' },
    ),
  });
  assert.equal(res.status, 413);
});

test('datos invalidos con poster no dejan el archivo en disco', async () => {
  const before = fs.readdirSync(path.join(PUBLIC_DIR, 'uploads')).length;
  const res = await fetch(base, {
    method: 'POST',
    body: form(
      { title: '' },
      { data: PNG_1X1, type: 'image/png', name: 'p.png' },
    ),
  });
  await new Promise((resolve) => setTimeout(resolve, 100));

  assert.equal(res.status, 400);
  assert.equal(fs.readdirSync(path.join(PUBLIC_DIR, 'uploads')).length, before);
});

test('PUT reemplaza el poster y borra el anterior; remove_poster lo quita', async () => {
  const created = await (
    await fetch(base, {
      method: 'POST',
      body: form(
        { title: 'Cambia poster' },
        { data: PNG_1X1, type: 'image/png', name: 'a.png' },
      ),
    })
  ).json();
  const first = created.poster;

  const replaced = await (
    await fetch(`${base}/${created.id}`, {
      method: 'PUT',
      body: form(
        { title: 'Cambia poster' },
        { data: PNG_1X1, type: 'image/png', name: 'b.png' },
      ),
    })
  ).json();
  uploaded.push(replaced.poster);
  await new Promise((resolve) => setTimeout(resolve, 100));

  assert.notEqual(replaced.poster, first);
  assert.equal(fs.existsSync(uploadedPath(first)), false);

  const kept = await (
    await fetch(`${base}/${created.id}`, json('PUT', { title: 'Cambia poster' }))
  ).json();
  assert.equal(kept.poster, replaced.poster);

  const removed = await (
    await fetch(`${base}/${created.id}`, {
      method: 'PUT',
      body: form({ title: 'Cambia poster', remove_poster: '1' }),
    })
  ).json();
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(removed.poster, null);
  assert.equal(fs.existsSync(uploadedPath(replaced.poster)), false);
});

test('DELETE borra el archivo del poster subido', async () => {
  const created = await (
    await fetch(base, {
      method: 'POST',
      body: form(
        { title: 'Borrar poster' },
        { data: PNG_1X1, type: 'image/png', name: 'a.png' },
      ),
    })
  ).json();

  await fetch(`${base}/${created.id}`, { method: 'DELETE' });
  await new Promise((resolve) => setTimeout(resolve, 100));

  assert.equal(fs.existsSync(uploadedPath(created.poster)), false);
});
