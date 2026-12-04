(() => {
  const $ = (id) => document.getElementById(id);
  const SESSION_KEY = 'mibdg.usuario';
  const PRIORIDADES = { alta: 'Alta', media: 'Media', baja: 'Baja' };

  let usuario = null;
  let juegos = [];
  let plataformas = [];
  let generos = [];
  let tabActual = 'biblioteca';

  // ======================= Utilidades =======================
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    });
    children.flat().forEach((c) => { if (c !== null && c !== undefined && c !== '') node.append(c); });
    return node;
  }

  function toast(msg, isError = false) {
    const t = $('toast');
    t.textContent = msg;
    t.className = 'toast' + (isError ? ' error' : '');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.add('hidden'), 3500);
  }

  async function guard(fn) {
    try { return await fn(); } catch (e) { toast(e.message, true); }
  }

  const pad = (n) => String(n).padStart(2, '0');

  // El BackEnd envía fechas como "2026-09-12" o "2026-09-12T20:00:00" (sin zona horaria).
  function toDate(v) {
    if (Array.isArray(v)) return new Date(v[0], v[1] - 1, v[2], v[3] || 0, v[4] || 0, v[5] || 0);
    return new Date(v);
  }
  function fmtFecha(v) {
    if (!v) return '-';
    if (Array.isArray(v)) return `${pad(v[2])}/${pad(v[1])}/${v[0]}`;
    const [y, m, d] = String(v).slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  function fmtFechaHora(v) {
    if (!v) return '-';
    const d = toDate(v);
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const fmtHoras = (h) => `${Number(h || 0).toFixed(1)} h`;
  function fmtDuracion(min) {
    const m = Number(min || 0);
    return m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)} min` : `${m} min`;
  }
  function nombreMes(etiqueta) {
    const [y, m] = etiqueta.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('es-CR', { month: 'short', year: 'numeric' });
  }
  function toLocalInput(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const conSegundos = (v) => (v.length === 16 ? v + ':00' : v);

  function llenarSelect(sel, items, textoVacio) {
    const actual = sel.value;
    sel.textContent = '';
    if (textoVacio !== undefined) sel.append(el('option', { value: '' }, textoVacio));
    items.forEach((i) => sel.append(el('option', { value: String(i.id) }, i.nombre)));
    if ([...sel.options].some((o) => o.value === actual)) sel.value = actual;
  }

  function barraProgreso(porcentaje) {
    const p = Math.max(0, Math.min(100, Number(porcentaje || 0)));
    return el('div', { class: 'progress', title: `${p}%` },
      el('div', { class: 'progress-fill' + (p >= 100 ? ' done' : ''), style: `width:${p}%` }),
      el('span', {}, `${p.toFixed(0)}%`));
  }

  function filaVacia(tbody, columnas, texto) {
    tbody.append(el('tr', {}, el('td', { colspan: String(columnas), class: 'empty' }, texto)));
  }

  const juegosOpciones = () => juegos.map((j) => ({ id: j.id, nombre: j.titulo }));

  // ======================= Consola API =======================
  Api.onLog((e) => {
    const estado = e.error ? el('span', { class: 'err' }, 'ERROR ' + e.error)
      : el('span', { class: e.status < 400 ? 'ok' : 'err' }, String(e.status));
    const lineas = [`${e.method} ${e.url}`];
    if (e.body !== undefined) lineas.push('→ ' + JSON.stringify(e.body));
    if (e.response !== undefined && e.response !== null) lineas.push('← ' + JSON.stringify(e.response));
    $('log').prepend(el('div', { class: 'log-entry' }, new Date().toLocaleTimeString() + ' ', estado, '\n' + lineas.join('\n')));
  });
  $('log-clear').onclick = () => { $('log').textContent = ''; };

  // ======================= Sesión =======================
  $('login-form').onsubmit = (e) => {
    e.preventDefault();
    guard(async () => {
      const correo = $('login-correo').value.trim();
      let encontrado;
      try {
        encontrado = await Api.usuarios.porCorreo(correo);
      } catch (err) {
        if (err.status === 404) throw new Error('No existe un usuario con ese correo');
        throw err;
      }
      await iniciarSesion(encontrado);
    });
  };

  $('show-registro').onclick = (e) => {
    e.preventDefault();
    $('form-registro').reset();
    $('dlg-registro').showModal();
  };

  $('form-registro').onsubmit = (e) => {
    e.preventDefault();
    guard(async () => {
      let nuevo;
      try {
        nuevo = await Api.usuarios.registrar({ nombre: $('dr-nombre').value.trim(), correo: $('dr-correo').value.trim() });
      } catch (err) {
        if (err.status === 409) throw new Error('Ya existe un usuario con ese correo');
        throw err;
      }
      $('dlg-registro').close();
      toast('Cuenta creada');
      await iniciarSesion(nuevo);
    });
  };

  async function iniciarSesion(u) {
    usuario = u;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(u));
    $('toast').classList.add('hidden');
    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');
    $('session-label').textContent = `${u.nombre} · ${u.correo}`;
    await guard(cargarCatalogoBase);
    mostrarTab('biblioteca');
  }

  $('logout').onclick = () => {
    sessionStorage.removeItem(SESSION_KEY);
    usuario = null;
    $('app-view').classList.add('hidden');
    $('login-view').classList.remove('hidden');
    $('login-correo').value = '';
  };

  async function cargarCatalogoBase() {
    [generos, plataformas, juegos] = await Promise.all([
      Api.catalogo.generos(), Api.catalogo.plataformas(), Api.catalogo.juegos(),
    ]);
    llenarSelect($('cat-genero'), generos, 'Todos los géneros');
    llenarSelect($('cat-plataforma'), plataformas, 'Todas las plataformas');
    llenarSelect($('ses-filtro'), juegosOpciones(), 'Todos los juegos');
    llenarSelect($('log-juego'), juegosOpciones(), 'Mis juegos');
    ['ds-juego', 'dp-juego', 'dv-juego', 'dw-juego'].forEach((id) => llenarSelect($(id), juegosOpciones()));
  }

  // ======================= Pestañas =======================
  const cargadores = {
    biblioteca: cargarBiblioteca,
    catalogo: buscarCatalogo,
    sesiones: cargarSesiones,
    progreso: cargarProgreso,
    logros: cargarLogros,
    wishlist: cargarWishlist,
    valoraciones: cargarValoraciones,
  };

  function mostrarTab(nombre) {
    tabActual = nombre;
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === nombre));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-' + nombre));
    if (cargadores[nombre]) guard(cargadores[nombre]);
  }
  document.querySelectorAll('.tab').forEach((b) => (b.onclick = () => mostrarTab(b.dataset.tab)));

  const recargarActual = () => (cargadores[tabActual] ? cargadores[tabActual]() : null);

  // ======================= Biblioteca =======================
  async function cargarBiblioteca() {
    const uid = usuario.id;
    const [filas, porMes, porGenero] = await Promise.all([
      Api.biblioteca(uid, $('bib-completados').checked),
      Api.estadisticas.porMes(uid),
      Api.estadisticas.porGenero(uid),
    ]);

    const horas = filas.reduce((a, f) => a + Number(f.horasJugadas || 0), 0);
    const sesiones = filas.reduce((a, f) => a + Number(f.sesiones || 0), 0);
    const jugados = new Set(filas.map((f) => f.juegoId)).size;
    const terminados = new Set(filas.filter((f) => f.completado).map((f) => f.juegoId)).size;
    const tarjeta = (titulo, valor) => el('div', { class: 'card stat' }, el('div', { class: 'stat-valor' }, String(valor)), el('div', { class: 'stat-titulo' }, titulo));
    $('bib-resumen').replaceChildren(
      tarjeta('Horas jugadas', horas.toFixed(1)),
      tarjeta('Juegos', jugados),
      tarjeta('Terminados', terminados),
      tarjeta('Sesiones', sesiones));

    const tbody = $('bib-rows');
    tbody.textContent = '';
    if (!filas.length) filaVacia(tbody, 6, 'Todavía no hay sesiones registradas');
    filas.forEach((f) => tbody.append(el('tr', {},
      el('td', {}, el('strong', {}, f.titulo)),
      el('td', {}, f.plataforma),
      el('td', {}, String(f.sesiones)),
      el('td', {}, fmtHoras(f.horasJugadas)),
      el('td', {}, fmtFechaHora(f.ultimaSesion)),
      el('td', {}, barraProgreso(f.porcentaje)))));

    dibujarBarras($('stat-mes'), porMes.map((m) => ({ etiqueta: nombreMes(m.etiqueta), valor: Number(m.horas) })));
    dibujarBarras($('stat-genero'), porGenero.map((g) => ({ etiqueta: g.etiqueta, valor: Number(g.horas) })));
  }

  function dibujarBarras(contenedor, datos) {
    contenedor.textContent = '';
    if (!datos.length) { contenedor.append(el('p', { class: 'muted' }, 'Sin sesiones registradas')); return; }
    const max = Math.max(...datos.map((d) => d.valor), 1);
    datos.forEach((d) => contenedor.append(el('div', { class: 'bar-row' },
      el('span', { class: 'bar-label' }, d.etiqueta),
      el('div', { class: 'bar-track' }, el('div', { class: 'bar-fill', style: `width:${(d.valor / max) * 100}%` })),
      el('span', { class: 'bar-valor' }, fmtHoras(d.valor)))));
  }

  $('bib-completados').onchange = () => guard(cargarBiblioteca);
  $('bib-refresh').onclick = () => guard(cargarBiblioteca);

  // ======================= Catálogo =======================
  async function buscarCatalogo() {
    const lista = await Api.catalogo.juegos({
      titulo: $('cat-titulo').value.trim(),
      generoId: $('cat-genero').value,
      plataformaId: $('cat-plataforma').value,
    });
    const cont = $('cat-list');
    cont.textContent = '';
    if (!lista.length) { cont.append(el('div', { class: 'empty' }, 'No hay juegos con esos filtros')); return; }
    lista.forEach((j) => cont.append(el('article', { class: 'card game' },
      el('h3', {}, j.titulo),
      el('div', { class: 'meta' }, [j.fechaLanzamiento ? String(j.fechaLanzamiento).slice(0, 4) : null, j.desarrolladores.join(', ')].filter(Boolean).join(' · ')),
      el('div', { class: 'chips' }, j.generos.map((g) => el('span', { class: 'chip' }, g))),
      el('div', { class: 'meta' }, 'Plataformas: ' + (j.plataformas.join(', ') || '-')),
      el('div', { class: 'row' },
        el('button', { class: 'btn primary small', onclick: () => abrirSesion(j.id) }, 'Registrar sesión'),
        el('button', { class: 'btn ghost small', onclick: () => abrirWishlist(j.id) }, 'Wishlist'),
        el('button', { class: 'btn ghost small', onclick: () => abrirValoracion(null, j.id) }, 'Valorar'),
        el('button', { class: 'btn ghost small', onclick: () => verLogrosDe(j.id) }, 'Logros')))));
  }

  $('cat-buscar').onclick = () => guard(buscarCatalogo);
  $('cat-titulo').onkeydown = (e) => { if (e.key === 'Enter') guard(buscarCatalogo); };
  $('cat-genero').onchange = () => guard(buscarCatalogo);
  $('cat-plataforma').onchange = () => guard(buscarCatalogo);

  function verLogrosDe(juegoId) {
    $('log-juego').value = String(juegoId);
    $('log-estado').value = 'todos';
    mostrarTab('logros');
  }

  // ======================= Sesiones =======================
  async function cargarSesiones() {
    const lista = await Api.sesiones.listar(usuario.id, $('ses-filtro').value || null);
    const tbody = $('ses-rows');
    tbody.textContent = '';
    if (!lista.length) filaVacia(tbody, 6, 'No hay sesiones registradas');
    lista.forEach((s) => tbody.append(el('tr', {},
      el('td', {}, el('strong', {}, s.juego)),
      el('td', {}, s.plataforma),
      el('td', {}, fmtFechaHora(s.inicio)),
      el('td', {}, fmtFechaHora(s.fin)),
      el('td', {}, fmtDuracion(s.duracionMinutos)),
      el('td', { class: 'actions-cell' },
        el('button', { class: 'btn danger small', onclick: () => eliminarSesion(s) }, 'Eliminar')))));
  }

  function actualizarPlataformasSesion() {
    const juego = juegos.find((j) => String(j.id) === $('ds-juego').value);
    const disponibles = plataformas.filter((p) => juego && juego.plataformas.includes(p.nombre));
    llenarSelect($('ds-plataforma'), disponibles);
  }

  function abrirSesion(juegoId) {
    $('form-sesion').reset();
    $('ds-error').classList.add('hidden');
    if (juegoId) $('ds-juego').value = String(juegoId);
    actualizarPlataformasSesion();
    const fin = new Date();
    fin.setSeconds(0, 0);
    const inicio = new Date(fin.getTime() - 2 * 60 * 60 * 1000);
    $('ds-inicio').value = toLocalInput(inicio);
    $('ds-fin').value = toLocalInput(fin);
    $('dlg-sesion').showModal();
  }

  $('ds-juego').onchange = actualizarPlataformasSesion;
  $('ses-nueva').onclick = () => abrirSesion($('ses-filtro').value || null);
  $('ses-filtro').onchange = () => guard(cargarSesiones);

  $('form-sesion').onsubmit = (e) => {
    e.preventDefault();
    const inicio = $('ds-inicio').value;
    const fin = $('ds-fin').value;
    if (!$('ds-plataforma').value) return mostrarErrorSesion('El juego no tiene plataformas disponibles');
    if (fin <= inicio) return mostrarErrorSesion('La hora de fin debe ser posterior a la de inicio');
    guard(async () => {
      await Api.sesiones.crear(usuario.id, {
        juegoId: Number($('ds-juego').value),
        plataformaId: Number($('ds-plataforma').value),
        inicio: conSegundos(inicio),
        fin: conSegundos(fin),
      });
      $('dlg-sesion').close();
      toast('Sesión registrada');
      await recargarActual();
    });
  };

  function mostrarErrorSesion(msg) {
    $('ds-error').textContent = msg;
    $('ds-error').classList.remove('hidden');
  }
  ['ds-inicio', 'ds-fin', 'ds-juego', 'ds-plataforma'].forEach((id) =>
    $(id).addEventListener('input', () => $('ds-error').classList.add('hidden')));

  async function eliminarSesion(s) {
    if (!confirm(`¿Eliminar la sesión de ${s.juego} del ${fmtFechaHora(s.inicio)}?`)) return;
    await guard(async () => {
      await Api.sesiones.eliminar(usuario.id, s.id);
      toast('Sesión eliminada');
      await cargarSesiones();
    });
  }

  // ======================= Progreso =======================
  async function cargarProgreso() {
    const lista = await Api.progreso.listar(usuario.id);
    const tbody = $('pro-rows');
    tbody.textContent = '';
    if (!lista.length) filaVacia(tbody, 5, 'No hay progreso registrado');
    lista.forEach((p) => tbody.append(el('tr', {},
      el('td', {}, el('strong', {}, p.juego)),
      el('td', {}, barraProgreso(p.porcentaje)),
      el('td', {}, el('span', { class: 'badge ' + (p.completado ? 'ok' : 'curso') }, p.completado ? 'Terminado' : 'En curso')),
      el('td', {}, fmtFecha(p.fechaCompletado)),
      el('td', { class: 'actions-cell' },
        el('button', { class: 'btn ghost small', onclick: () => abrirProgreso(p) }, 'Actualizar')))));
  }

  function abrirProgreso(p) {
    $('form-progreso').reset();
    if (p) $('dp-juego').value = String(p.juegoId);
    $('dp-juego').disabled = !!p;
    $('dp-porcentaje').value = p ? Number(p.porcentaje) : 0;
    $('dp-completado').checked = !!(p && p.completado);
    $('dlg-progreso').showModal();
  }

  $('dp-completado').onchange = () => { if ($('dp-completado').checked) $('dp-porcentaje').value = 100; };
  $('pro-nuevo').onclick = () => abrirProgreso(null);

  $('form-progreso').onsubmit = (e) => {
    e.preventDefault();
    guard(async () => {
      const completado = $('dp-completado').checked;
      await Api.progreso.guardar(usuario.id, Number($('dp-juego').value), {
        porcentaje: completado ? 100 : Number($('dp-porcentaje').value),
        completado,
      });
      $('dlg-progreso').close();
      toast('Progreso guardado');
      await recargarActual();
    });
  };

  // ======================= Logros =======================
  async function cargarLogros() {
    const lista = await Api.logros.listar(usuario.id, {
      estado: $('log-estado').value,
      juegoId: $('log-juego').value,
    });
    const cont = $('log-list');
    cont.textContent = '';
    if (!lista.length) {
      cont.append(el('div', { class: 'empty' }, 'No hay logros para mostrar. Registre una sesión o elija un juego en el filtro.'));
      return;
    }
    const porJuego = new Map();
    lista.forEach((l) => {
      if (!porJuego.has(l.juegoId)) porJuego.set(l.juegoId, { titulo: l.juego, logros: [] });
      porJuego.get(l.juegoId).logros.push(l);
    });
    porJuego.forEach((grupo) => {
      const hechos = grupo.logros.filter((l) => l.fechaDesbloqueo).length;
      cont.append(el('article', { class: 'card logros' },
        el('div', { class: 'row space' }, el('h3', {}, grupo.titulo), el('span', { class: 'meta' }, `${hechos}/${grupo.logros.length}`)),
        grupo.logros.map((l) => el('div', { class: 'logro' + (l.fechaDesbloqueo ? ' hecho' : '') },
          el('div', {},
            el('div', { class: 'logro-nombre' }, l.nombre),
            el('div', { class: 'meta' }, l.descripcion || ''),
            el('div', { class: 'meta' }, l.fechaDesbloqueo ? 'Desbloqueado el ' + fmtFechaHora(l.fechaDesbloqueo) : 'Pendiente')),
          l.fechaDesbloqueo
            ? el('button', { class: 'btn ghost small', onclick: () => revertirLogro(l) }, 'Revertir')
            : el('button', { class: 'btn primary small', onclick: () => desbloquearLogro(l) }, 'Desbloquear')))));
    });
  }

  async function desbloquearLogro(l) {
    await guard(async () => {
      await Api.logros.desbloquear(usuario.id, l.logroId);
      toast(`Logro desbloqueado: ${l.nombre}`);
      await cargarLogros();
    });
  }

  async function revertirLogro(l) {
    if (!confirm(`¿Marcar "${l.nombre}" como pendiente?`)) return;
    await guard(async () => {
      await Api.logros.revertir(usuario.id, l.logroId);
      await cargarLogros();
    });
  }

  $('log-estado').onchange = () => guard(cargarLogros);
  $('log-juego').onchange = () => guard(cargarLogros);

  // ======================= Wishlist =======================
  async function cargarWishlist() {
    const lista = await Api.wishlist.listar(usuario.id);
    const tbody = $('wish-rows');
    tbody.textContent = '';
    if (!lista.length) filaVacia(tbody, 4, 'Su lista de deseos está vacía');
    lista.forEach((w) => {
      const sel = el('select', { 'aria-label': 'Prioridad' },
        Object.entries(PRIORIDADES).map(([v, t]) => el('option', { value: v }, t)));
      sel.value = w.prioridad;
      sel.onchange = () => guard(async () => {
        await Api.wishlist.cambiarPrioridad(usuario.id, w.juegoId, sel.value);
        toast('Prioridad actualizada');
        await cargarWishlist();
      });
      tbody.append(el('tr', {},
        el('td', {}, el('strong', {}, w.juego)),
        el('td', {}, fmtFecha(w.fechaAgregado)),
        el('td', {}, sel),
        el('td', { class: 'actions-cell' },
          el('button', { class: 'btn danger small', onclick: () => quitarWishlist(w) }, 'Quitar'))));
    });
  }

  function abrirWishlist(juegoId) {
    $('form-wishlist').reset();
    if (juegoId) $('dw-juego').value = String(juegoId);
    $('dlg-wishlist').showModal();
  }

  $('wish-nuevo').onclick = () => abrirWishlist(null);

  $('form-wishlist').onsubmit = (e) => {
    e.preventDefault();
    guard(async () => {
      try {
        await Api.wishlist.agregar(usuario.id, { juegoId: Number($('dw-juego').value), prioridad: $('dw-prioridad').value });
      } catch (err) {
        if (err.status === 409) throw new Error('Ese juego ya está en su lista de deseos');
        throw err;
      }
      $('dlg-wishlist').close();
      toast('Agregado a la lista de deseos');
      await recargarActual();
    });
  };

  async function quitarWishlist(w) {
    if (!confirm(`¿Quitar ${w.juego} de la lista de deseos?`)) return;
    await guard(async () => {
      await Api.wishlist.quitar(usuario.id, w.juegoId);
      toast('Quitado de la lista de deseos');
      await cargarWishlist();
    });
  }

  // ======================= Valoraciones =======================
  async function cargarValoraciones() {
    const lista = await Api.valoraciones.listar(usuario.id);
    const cont = $('val-list');
    cont.textContent = '';
    if (!lista.length) { cont.append(el('div', { class: 'empty' }, 'Todavía no ha valorado ningún juego')); return; }
    lista.forEach((v) => cont.append(el('article', { class: 'card valoracion' },
      el('div', { class: 'row space' }, el('h3', {}, v.juego), el('span', { class: 'score' }, `${v.puntuacion}/10`)),
      el('p', {}, v.comentario || el('span', { class: 'muted' }, 'Sin comentario')),
      el('div', { class: 'meta' }, fmtFechaHora(v.fecha)),
      el('div', { class: 'row' },
        el('button', { class: 'btn ghost small', onclick: () => abrirValoracion(v) }, 'Editar'),
        el('button', { class: 'btn danger small', onclick: () => eliminarValoracion(v) }, 'Eliminar')))));
  }

  function abrirValoracion(v, juegoId) {
    $('form-valoracion').reset();
    const id = v ? v.juegoId : juegoId;
    if (id) $('dv-juego').value = String(id);
    $('dv-juego').disabled = !!v;
    $('dv-puntuacion').value = v ? v.puntuacion : 8;
    $('dv-comentario').value = v ? (v.comentario || '') : '';
    $('dlg-valoracion').showModal();
  }

  $('val-nueva').onclick = () => abrirValoracion(null);

  $('form-valoracion').onsubmit = (e) => {
    e.preventDefault();
    guard(async () => {
      await Api.valoraciones.guardar(usuario.id, Number($('dv-juego').value), {
        puntuacion: Number($('dv-puntuacion').value),
        comentario: $('dv-comentario').value.trim() || null,
      });
      $('dlg-valoracion').close();
      toast('Valoración guardada');
      await recargarActual();
    });
  };

  async function eliminarValoracion(v) {
    if (!confirm(`¿Eliminar su valoración de ${v.juego}?`)) return;
    await guard(async () => {
      await Api.valoraciones.eliminar(usuario.id, v.juegoId);
      toast('Valoración eliminada');
      await cargarValoraciones();
    });
  }

  // ======================= General =======================
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));

  // Restaurar la sesión al recargar la página
  const guardada = sessionStorage.getItem(SESSION_KEY);
  if (guardada) {
    try { iniciarSesion(JSON.parse(guardada)); } catch { sessionStorage.removeItem(SESSION_KEY); }
  }
})();
