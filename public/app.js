const API = '/api/movies';

const form = document.getElementById('movie-form');
const formTitle = document.getElementById('form-title');
const formError = document.getElementById('form-error');
const cancelBtn = document.getElementById('cancel-btn');
const tbody = document.getElementById('movies-body');
const emptyMsg = document.getElementById('empty-msg');
const activity = document.getElementById('activity');
const searchInput = document.getElementById('search');
const genreInput = document.getElementById('genre-filter');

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

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text ?? '';
  return td;
}

function renderMovies(movies) {
  tbody.innerHTML = '';
  emptyMsg.hidden = movies.length > 0;
  for (const movie of movies) {
    const tr = document.createElement('tr');
    tr.append(
      cell(movie.id),
      cell(movie.title),
      cell(movie.director),
      cell(movie.genre),
      cell(movie.year),
      cell(movie.rating),
    );

    const actions = document.createElement('td');
    actions.className = 'btns';
    const edit = document.createElement('button');
    edit.textContent = 'Editar';
    edit.className = 'small ghost';
    edit.addEventListener('click', () => startEdit(movie));
    const del = document.createElement('button');
    del.textContent = 'Eliminar';
    del.className = 'small danger';
    del.addEventListener('click', () => removeMovie(movie));
    actions.append(edit, del);
    tr.append(actions);
    tbody.append(tr);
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

function startEdit(movie) {
  editingId = movie.id;
  formTitle.textContent = `Editar película #${movie.id}`;
  for (const name of ['title', 'director', 'genre', 'year', 'rating', 'synopsis']) {
    form.elements[name].value = movie[name] ?? '';
  }
  cancelBtn.hidden = false;
  form.elements.title.focus();
}

function resetForm() {
  editingId = null;
  form.reset();
  formTitle.textContent = 'Nueva película';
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
  const data = Object.fromEntries(new FormData(form));
  const isEdit = editingId !== null;
  try {
    await request(
      isEdit ? `${API}/${editingId}` : API,
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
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
