# MiBDG – FrontEnd (Mi Base de Datos de Videojuegos)

Interfaz web en **HTML, CSS y JavaScript** (sin frameworks) que consume la API REST del BackEnd MiBDG.
Curso Bases de Datos I, Semestre 2 – 2026, Entrega #2.

## Cómo ejecutarlo

1. Iniciar el BackEnd MiBDG (queda en `http://localhost:8080`).
2. Abrir `index.html` en Chrome o Edge (doble clic).
3. Entrar con un correo de ejemplo, por ejemplo `ana.mora@correo.com`, o crear una cuenta con **Registrarse**.

La dirección del API se configura en `js/api.js` (`BASE_URL`).

## Estructura

| Archivo | Contenido |
|---|---|
| `index.html` | Pantallas, pestañas y diálogos |
| `css/styles.css` | Estilos |
| `js/api.js` | Capa de acceso al API: una función por endpoint |
| `js/app.js` | Lógica de la interfaz |

## Funcionalidades y endpoints que usa

| Pantalla | Qué hace | Endpoints |
|---|---|---|
| Inicio de sesión | Entrar con el correo o crear una cuenta | `GET /usuarios/porcorreo/{correo}`, `POST /usuarios` |
| Biblioteca | Horas jugadas por título y plataforma con el progreso, horas por mes y por género | `GET /usuarios/{id}/biblioteca`, `GET /usuarios/{id}/estadisticas/por-mes`, `GET /usuarios/{id}/estadisticas/por-genero` |
| Catálogo | Buscar juegos por título, género y plataforma | `GET /juegos`, `GET /generos`, `GET /plataformas` |
| Sesiones | Registrar, listar y eliminar sesiones de juego | `GET`, `POST /usuarios/{id}/sesiones`, `DELETE /usuarios/{id}/sesiones/{sesionId}` |
| Progreso | Registrar el porcentaje de avance o marcar un juego como terminado | `GET /usuarios/{id}/progreso`, `PUT /usuarios/{id}/progreso/{juegoId}` |
| Logros | Ver logros desbloqueados y pendientes, desbloquear o revertir | `GET /usuarios/{id}/logros`, `POST` y `DELETE /usuarios/{id}/logros/{logroId}` |
| Wishlist | Agregar juegos, cambiar la prioridad y quitarlos | `GET`, `POST /usuarios/{id}/wishlist`, `PATCH` y `DELETE /usuarios/{id}/wishlist/{juegoId}` |
| Valoraciones | Puntuar del 1 al 10 con comentario, editar y eliminar | `GET /usuarios/{id}/valoraciones`, `PUT` y `DELETE /usuarios/{id}/valoraciones/{juegoId}` |
| Consola API | Muestra cada petición enviada al BackEnd, con su código de respuesta | — |

Todas las rutas usan el prefijo `/api/v1`. La documentación completa de los endpoints está en el README del BackEnd.
