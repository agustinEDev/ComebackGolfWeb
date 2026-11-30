# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- **El indicador de fuerza de la contraseña, en el idioma de la app** (restablecer): sus consejos
  salían siempre en inglés («Excellent!», «Need 3 more characters») y sus niveles siempre en
  español («Muy fuerte»). Ahora todo va en español o en inglés según la app.

- **Los errores al invitar, dentro de la ventana**: con la ventana de invitar abierta, por qué no
  se pudo enviar (el tope de correos de hoy, el freno por hora, ya invitado, lista de espera...)
  sale en rojo justo encima del botón de enviar (desde Amigos, arriba de la lista); un enlace en
  el mensaje, bajo el mensaje. El aviso de abajo tapaba el botón en el móvil. Lo que cierra la
  ventana (llena, equipos formados, plazo pasado), volver a invitar desde la lista y lo que
  responde con la ventana ya cerrada siguen como aviso. Se borra al corregir, cambiar de
  pestaña, volver a enviar o cerrar.
- **Una sola frase para «contraseña ya usada»**: el perfil y restablecer dicen lo mismo.
- **Restablecer con una contraseña ya usada** lo dice con su frase y en el idioma de la app (el
  backend 2.83.0 ya lo rechaza también ahí), bajo el campo de la nueva contraseña, como los demás
  errores de contraseña que devuelve el backend: el aviso flotante tapaba el campo de repetir en
  el móvil. Al tercer intento, «Enlace bloqueado» explica por qué (3 contraseñas ya usadas) y
  manda a pedir otro (`RESET_LINK_LOCKED`). Un enlace que ya no vale va a su pantalla sin el
  aviso flotante que repetía lo mismo.

## [2.96.2] - 2026-11-28

Mantenimiento: dependencias al día, dos huecos pequeños del control de acceso y limpieza tras el
renombrado. Para el usuario no cambia nada. Va con el backend 2.82.2.

### Fixed

- **Control de acceso** (#90, cierra #87): la copia del usuario que se guarda en el dispositivo
  se lee sin ningún privilegio (`is_admin`, `isAdmin` y `roles`; antes solo `is_admin`), e
  Invitaciones y la anotación en grupo deciden quién gestiona con la regla común
  (`puedeGestionarLaCompeticion`). El backend ya autorizaba cada petición: no había forma de
  saltárselo.

### Changed

- **Dependencias** (#84, #6, #1, #2, #3): i18next 27.2.5 y lucide-react 1.78.0; en desarrollo y
  CI, jest-dom 8, dependency-cruiser 18.9, TruffleHog 3.100.1 y dos acciones de GitHub.
- **ESLint**: `no-useless-assignment` activa ya en ESLint 9 (#86), con siete asignaciones
  muertas quitadas; ESLint 10 espera a que lo admita `eslint-plugin-react` (#85).
- **Limpieza tras el renombrado** (#88, #89): el contacto de la licencia pasa a
  hola@comebackgolf.com; ADR-013 (control de acceso) sustituye al ADR-009, que describía un
  store de Zustand que nunca existió; se borran la auditoría de julio de 2026, el primer
  resumen de Sentry y la presentación.

## [2.96.1] - 2026-11-28

**Primera release desde el repositorio nuevo `agustinEDev/ComebackGolfWeb`.** Sin cambios en
la aplicación: recupera los ficheros de la marca que se habían quedado fuera y renueva la
documentación. Va con el backend 2.82.1, que tampoco cambia nada.

### Fixed

- **Los seis SVG de la marca** (`public/brand/{wordmark,wordmark-linea,stamp}-{deep,acid}.svg`)
  vuelven al repositorio (#79). El `.gitignore` ignoraba `brand/` a cualquier profundidad y no
  entraron en el commit inicial del repo nuevo; la app los usa en `index.html`, `index.css` y
  `BrandMark.jsx`. Ahora solo se ignora la carpeta `brand/` de la raíz (`/brand/`).

### Changed

- **Documentación renovada** (#80): README rehecho con el logo, capturas de la app y un diagrama
  de la arquitectura; SETUP, tests de integración, despliegue en Render, protección de ramas,
  workflows, cabeceras de seguridad, Sentry, auditoría, presentación y ROADMAP al día con el
  nombre y los repos nuevos.

## [2.96.0] - 2026-11-27

**Lo básico para los buscadores y el código sin la marca vieja** (#1288-#1291). Al cargar,
una pasada única pasa a las claves nuevas la cola de golpes, los golpes perdidos y el cierre
de sesión pendiente, y borra lo demás que guardaba la versión anterior: se pierden cachés
(el último panel, las últimas listas), que se rehacen con la primera conexión. Va con el
backend 2.82.0. Probada en el Kind recreado con los nombres nuevos: la pasada única, las claves
nuevas con sesión y un barrido de pantallas sin errores.

### Added

- **Lo básico para los buscadores**: `robots.txt` y `sitemap.xml` en el build, la canónica de
  cada página pública apuntando a www.comebackgolf.com (los dos dominios sirven la misma
  aplicación) y una imagen para compartir enlaces (WhatsApp, Instagram…) con el logo. El
  título y la descripción pasan al español: «Comeback Golf: torneos de golf en formato Ryder».
  El robots.txt deja entrar a buscadores y asistentes en las páginas públicas y bloquea las
  pantallas de la aplicación y los enlaces compartidos de clasificaciones y partidas; una
  pantalla nueva queda bloqueada sola. El dominio sale de una sola constante (`utils/sitio.js`).

### Changed

- **El código ya no nombra la marca vieja** (renombrado a Comeback Golf; FE #1289, #1290 y esta
  PR). Las referencias a issues pasan a «BE #N» / «FE #N» (los números anteriores a los repos
  nuevos son de los archivados). Las claves del dispositivo pasan de `rydercup-*` a
  `comebackgolf-*`: al cargar, una pasada única rescata la cola de golpes, los golpes perdidos
  y el cierre de sesión pendiente, y borra lo demás. El dominio viejo vive en una constante
  (`DOMINIO_ANTIGUO`). La release de Sentry pasa a `comebackgolf-web@<versión>`. Un test impide
  que la marca vieja vuelva; se queda el modo de juego Ryder.

## Earlier versions

The history up to this version lives in the archived repository `agustinEDev/RyderCupWeb`.
