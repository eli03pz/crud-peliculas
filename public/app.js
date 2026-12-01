const API = '/api/movies';

const form = document.getElementById('movie-form');
const formTitle = document.getElementById('form-title');
const formError = document.getElementById('form-error');
const cancelBtn = document.getElementById('cancel-btn');
const moviesBox = document.getElementById('movies');
const saveBtn = document.getElementById('save-btn');
const emptyMsg = document.getElementById('empty-msg');
const activity = document.getElementById('activity');
const searchInput = document.getElementById('search');
const genreInput = document.getElementById('genre-filter');
const posterInput = document.getElementById('poster-input');
const posterPreview = document.getElementById('poster-preview');
const removePosterBox = document.getElementById('remove-poster-box');

let editingId = null;

/** Registra en pantalla el evento que el servidor envio (o no) al Hub. */
function logHubEvent(response, label) {
  const header = response.headers.get('X-Hub-Event');
  const [action, state] = header ? header.split(':') : [label, 'none'];

  if (activity.querySelector('.empty')) activity.innerHTML = '';
  const li = document.createElement('li');
  const tag = document.createElement('span');
  tag.className = `tag ${state}`;
  tag.textContent = action;
  const text = document.createElement('span');
  text.textContent =
    state === 'sent'
      ? `Evento ${action} enviado al Hub`
      : state === 'failed'
        ? `No se pudo enviar ${action} al Hub (¿está encendido en :3000?)`
        : `${label}: sin evento`;
  li.append(tag, text);
  activity.prepend(li);
}

async function request(url, options, label) {
  const response = await fetch(url, options);
  logHubEvent(response, label);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = body.details ? body.details.join('. ') : body.error;
    throw new Error(detail || `Error ${response.status}`);
  }
  return body;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function stat(label, value) {
  const box = el('div');
  box.append(el('dt', '', label), el('dd', '', value ?? '-'));
  return box;
}

function posterNode(movie) {
  if (!movie.poster) return el('div', 'poster none', 'Sin póster');
  const img = el('img', 'poster');
  img.src = movie.poster;
  img.alt = `Póster de ${movie.title}`;
  img.loading = 'lazy';
  return img;
}

function renderMovies(movies) {
  moviesBox.innerHTML = '';
  emptyMsg.hidden = movies.length > 0;
  for (const movie of movies) {
    const card = el('article', 'movie');
    const body = el('div', 'body');
    body.append(
      el('h3', '', movie.title),
      el('p', 'by', movie.director ? `Dir. ${movie.director}` : ''),
      el('span', movie.genre ? 'genre' : 'genre none', movie.genre || '-'),
    );

    const stats = el('dl', 'stats');
    stats.append(stat('Año', movie.year), stat('Puntaje', movie.rating));

    const buttons = el('div', 'buttons');
    const edit = el('button', 'btn small', 'Editar');
    edit.type = 'button';
    edit.addEventListener('click', () => startEdit(movie));
    const del = el('button', 'btn small danger', 'Eliminar');
    del.type = 'button';
    del.addEventListener('click', () => removeMovie(movie));
    buttons.append(edit, del);

    body.append(stats, buttons);
    card.append(el('span', 'no', movie.id), posterNode(movie), body);
    moviesBox.append(card);
  }
}

async function loadMovies() {
  const params = new URLSearchParams();
  if (searchInput.value.trim()) params.set('q', searchInput.value.trim());
  if (genreInput.value.trim()) params.set('genre', genreInput.value.trim());
  const query = params.toString();
  try {
    const movies = await request(
      query ? `${API}?${query}` : API,
      undefined,
      'QUERY',
    );
    renderMovies(movies);
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
}

function showPreview(src) {
  if (src) {
    posterPreview.src = src;
    posterPreview.hidden = false;
  } else {
    posterPreview.removeAttribute('src');
    posterPreview.hidden = true;
  }
}

posterInput.addEventListener('change', () => {
  const file = posterInput.files[0];
  if (!file) return showPreview(null);
  showPreview(URL.createObjectURL(file));
});

function startEdit(movie) {
  editingId = movie.id;
  formTitle.textContent = `Editar película #${movie.id}`;
  for (const name of ['title', 'director', 'genre', 'year', 'rating', 'synopsis']) {
    form.elements[name].value = movie[name] ?? '';
  }
  saveBtn.textContent = 'Guardar cambios';
  posterInput.value = '';
  form.elements.remove_poster.checked = false;
  showPreview(movie.poster ? movie.poster : null);
  removePosterBox.hidden = !movie.poster;
  cancelBtn.hidden = false;
  form.elements.title.focus();
}

function resetForm() {
  editingId = null;
  form.reset();
  showPreview(null);
  removePosterBox.hidden = true;
  formTitle.textContent = 'Nueva película';
  saveBtn.textContent = 'Guardar película';
  cancelBtn.hidden = true;
  formError.hidden = true;
}

async function removeMovie(movie) {
  if (!confirm(`¿Eliminar "${movie.title}"?`)) return;
  try {
    await request(`${API}/${movie.id}`, { method: 'DELETE' }, 'DELETE');
    if (editingId === movie.id) resetForm();
    await loadMovies();
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.hidden = true;
  const data = new FormData(form);
  const isEdit = editingId !== null;
  try {
    await request(
      isEdit ? `${API}/${editingId}` : API,
      {
        method: isEdit ? 'PUT' : 'POST',
        body: data,
      },
      isEdit ? 'UPDATE' : 'CREATE',
    );
    resetForm();
    await loadMovies();
  } catch (error) {
    formError.textContent = error.message;
    formError.hidden = false;
  }
});

cancelBtn.addEventListener('click', resetForm);
document.getElementById('search-btn').addEventListener('click', loadMovies);
for (const input of [searchInput, genreInput]) {
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') loadMovies();
  });
}

loadMovies();
