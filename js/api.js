/**
 * Capa de acceso al BackEnd MiBDG (API REST).
 * Todas las llamadas pasan por request(), que registra cada petición en la Consola API.
 */
const Api = (() => {
  const BASE_URL = 'http://localhost:8080/api/v1';
  const listeners = [];
  const onLog = (fn) => listeners.push(fn);

  async function request(method, path, body) {
    const url = BASE_URL + path;
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const entry = { method, url, body };
    let res;
    try {
      res = await fetch(url, opts);
    } catch (e) {
      entry.error = e.message;
      listeners.forEach((fn) => fn(entry));
      throw new Error('No se pudo conectar con el API (¿BackEnd activo en el puerto 8080?)');
    }
    const text = await res.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }
    entry.status = res.status;
    entry.response = data;
    listeners.forEach((fn) => fn(entry));
    if (!res.ok) {
      const err = new Error((data && (data.error || data.message)) || `Error HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /** Arma "?a=1&b=2" omitiendo los valores vacíos. */
  function qs(params) {
    const partes = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
    return partes.length ? '?' + partes.join('&') : '';
  }

  const u = (uid) => `/usuarios/${uid}`;

  return {
    onLog,
    usuarios: {
      porCorreo: (correo) => request('GET', `/usuarios/porcorreo/${encodeURIComponent(correo)}`),
      registrar: (usuario) => request('POST', '/usuarios', usuario),
    },
    catalogo: {
      juegos: (filtros = {}) => request('GET', '/juegos' + qs(filtros)),
      generos: () => request('GET', '/generos'),
      plataformas: () => request('GET', '/plataformas'),
    },
    biblioteca: (uid, soloCompletados) =>
      request('GET', `${u(uid)}/biblioteca` + qs({ soloCompletados: !!soloCompletados })),
    estadisticas: {
      porMes: (uid) => request('GET', `${u(uid)}/estadisticas/por-mes`),
      porGenero: (uid) => request('GET', `${u(uid)}/estadisticas/por-genero`),
    },
    sesiones: {
      listar: (uid, juegoId) => request('GET', `${u(uid)}/sesiones` + qs({ juegoId })),
      crear: (uid, sesion) => request('POST', `${u(uid)}/sesiones`, sesion),
      eliminar: (uid, id) => request('DELETE', `${u(uid)}/sesiones/${id}`),
    },
    progreso: {
      listar: (uid) => request('GET', `${u(uid)}/progreso`),
      guardar: (uid, juegoId, datos) => request('PUT', `${u(uid)}/progreso/${juegoId}`, datos),
    },
    logros: {
      listar: (uid, filtros = {}) => request('GET', `${u(uid)}/logros` + qs(filtros)),
      desbloquear: (uid, logroId) => request('POST', `${u(uid)}/logros/${logroId}`),
      revertir: (uid, logroId) => request('DELETE', `${u(uid)}/logros/${logroId}`),
    },
    wishlist: {
      listar: (uid) => request('GET', `${u(uid)}/wishlist`),
      agregar: (uid, item) => request('POST', `${u(uid)}/wishlist`, item),
      cambiarPrioridad: (uid, juegoId, prioridad) =>
        request('PATCH', `${u(uid)}/wishlist/${juegoId}`, { prioridad }),
      quitar: (uid, juegoId) => request('DELETE', `${u(uid)}/wishlist/${juegoId}`),
    },
    valoraciones: {
      listar: (uid) => request('GET', `${u(uid)}/valoraciones`),
      guardar: (uid, juegoId, datos) => request('PUT', `${u(uid)}/valoraciones/${juegoId}`, datos),
      eliminar: (uid, juegoId) => request('DELETE', `${u(uid)}/valoraciones/${juegoId}`),
    },
  };
})();
