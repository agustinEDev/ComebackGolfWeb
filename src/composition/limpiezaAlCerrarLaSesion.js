/**
 * Lo que se borra de la cuenta al cerrar la sesión: en un cierre duro
 * (revocación, sesión caducada, CSRF) y en `clearAuth`.
 * `infrastructure/http/deviceRevocationLogout` hace el cierre pero no conoce los
 * servicios que guardan cosas de la cuenta (infrastructure/http no importa
 * services): aquí, en la composition root, se le dicen.
 *
 * Lo importa main.jsx el primero, para que esté puesto antes de que nada pueda
 * cerrar la sesión, y AuthContext, cuyo `clearAuth` usa el mismo registro.
 * El orden es el de siempre. Lo vigila
 * `limpiezaAlCerrarLaSesion.test.js`.
 */
import { alCerrarLaSesion } from '../infrastructure/http/deviceRevocationLogout';
import { olvidaLoDeEstaCuenta } from '../services/loUltimoConocido';
import { olvidaElRefrescoDeHandicap } from '../services/refrescoDeHandicapApuntes';
import { olvidaLasNovedades } from '../services/novedadesDeActividad';
import { olvidaLosMarcadores } from '../services/marcadoresVistos';
import { olvidaLasPreferencias } from '../services/preferenciasConocidas';
import { olvidaLosRegistrosDeAvisos } from '../services/registrosDeAvisos';
import { ponElNumeroEnElIcono } from '../utils/avisosDelMovil';
import { olvidaLaCopiaParaArrancarSinCobertura } from '../services/sesionCompartida';
import { olvidaLaAnotacionEnCurso } from '../utils/anotacionEnCurso';

alCerrarLaSesion(olvidaLoDeEstaCuenta);
alCerrarLaSesion(olvidaElRefrescoDeHandicap);
// En todos los cierres, también en clearAuth: con la sesión muerta o revocada el
// número de Actividad y el del icono de la app se borran ya, no en la siguiente
// comprobación de la sesión (decidido el 9 nov 2026)
alCerrarLaSesion(olvidaLasNovedades);
// La copia del usuario para arrancar sin cobertura: un cierre forzado no pasa por
// `olvidaLaSesion`, y sin esto el móvil sin red seguía entrando con el nombre y el
// correo de la cuenta revocada (batería del Kind, 9 nov 2026)
alCerrarLaSesion(olvidaLaCopiaParaArrancarSinCobertura);
// La anotación en curso, para volver a ella si iOS cierra la app: sin sesión no queda
// nada de la cuenta en el móvil, tampoco esto (C1; manda sobre volver tras entrar,
// Agustín, 11 nov 2026)
alCerrarLaSesion(olvidaLaAnotacionEnCurso);
// El marcador por equipos que Inicio recuerda de cada competición: es de la
// cuenta que lo vio (revisión de seguridad, 24 nov 2026)
alCerrarLaSesion(olvidaLosMarcadores);
// El idioma y la zona que esta carga sabía de la cuenta: quien entre después,
// aunque sea la misma, vuelve a pasar por las reglas (web ADR-018)
alCerrarLaSesion(olvidaLasPreferencias);
// Si el token de avisos se guardó bien en esta carga: la API lo quita al cerrar
// sesión, así que al volver a entrar no puede salir encendido (web ADR-018)
alCerrarLaSesion(olvidaLosRegistrosDeAvisos);
// El icono de la app de las tiendas, que lleva el número de la API (web
// ADR-018): sin sesión no hay nada que contar en este móvil. La API ya quitó el
// token, así que ningún aviso lo volverá a poner. Aquí y no en las novedades:
// los servicios no conocen el puente con la app
alCerrarLaSesion(() => ponElNumeroEnElIcono(0));
