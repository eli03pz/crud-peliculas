const SOURCE = 'crud-peliculas';
const ENTITY = 'movie';

/**
 * Envia un evento al EPN Event Manager (POST /events).
 * Nunca lanza: si el Hub esta apagado o responde con error, el CRUD sigue
 * funcionando y el resultado se informa como `false`.
 * Solo se envian los campos del contrato del Hub.
 */
async function sendEvent({ action, title, description, payload }) {
  const baseUrl = process.env.EVENT_MANAGER_URL || 'http://localhost:3000';
  try {
    const response = await fetch(`${baseUrl}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: SOURCE,
        entity: ENTITY,
        action,
        title,
        description,
        payload,
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      console.error(
        `[EventManager] Error ${response.status}:`,
        await response.text(),
      );
      return false;
    }
    console.log(`[EventManager] Evento ${action} enviado: ${title}`);
    return true;
  } catch (error) {
    console.error('[EventManager] No se pudo conectar al Hub:', error.message);
    return false;
  }
}

module.exports = { sendEvent, SOURCE, ENTITY };
