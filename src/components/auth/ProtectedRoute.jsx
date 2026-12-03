import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { respaldoDeCarga } from '../ui/textoDeEspera';
import { useAuth } from '../../hooks/useAuth';
import {
  anotaLaCuentaDeEstaPestana,
  estadoParaElLogin,
} from '../../utils/vueltaTrasEntrar';
import { debeAceptarLosTerminos } from '../../domain/services/aceptacionDeTerminos';
import { faltaElNombre } from '../../domain/services/nombreDeLaCuenta';
import { sePuedeEstarConTerminosPendientes } from '../../utils/rutasPublicas';

/**
 * Protected Route Component
 * Wraps routes that require authentication
 * Redirects to login if user is not authenticated (via httpOnly cookie validation)
 */
const ProtectedRoute = ({ children }) => {
  const { t, i18n } = useTranslation('common');
  const location = useLocation();
  const { user, loading, sinConfirmar } = useAuth();
  // La cuenta que confirma el backend es la de esta pestaña, aunque falte el usuario
  // guardado (otra pestaña lo borró): un cierre forzado sabrá de quién es la página que
  // guarda y avisará de que la sesión terminó (revisión de FE #1064). Solo confirmada: la
  // guardada que aún se está preguntando no cuenta (CodeRabbit en #1070)
  const idDeLaSesion = sinConfirmar ? null : user?.id;
  useEffect(() => {
    if (idDeLaSesion != null) anotaLaCuentaDeEstaPestana(idDeLaSesion);
  }, [idDeLaSesion]);

  // Una espera sobria y no la pantalla de marca, aunque esta sea la que asoma
  // si la cortina del arranque agota su plazo (FE #485). `ProtectedRoute` se
  // remonta en CADA navegacion protegida y su `useAuth` vuelve a preguntar por
  // la sesion, asi que poner aqui el arranque verde convertia cada salto
  // —Panel, Perfil, Amigos— en un relampago de pantalla de bienvenida, como si
  // la aplicacion se reiniciara. Se prefiere que la imagen cambie en el caso
  // raro —vencer el plazo con mala red— a meter un parpadeo en el corriente.
  // Deja de hacer falta cuando la sesion se resuelva una sola vez: FE #489.
  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          fontFamily: 'system-ui, sans-serif',
          color: 'var(--cbg-tinta-suave, #6b7280)',
        }}
      >
        {/* Con `common` aún sin bajar, el respaldo en su idioma y no la clave */}
        {t('loading', { defaultValue: respaldoDeCarga(i18n) })}
      </div>
    );
  }

  // If no user, redirect to login
  if (!user) {
    // Con la última cuenta de la pestaña: si entra otra, irá a su panel (FE #1064, R1)
    return <Navigate to="/login" state={estadoParaElLogin(location)} replace />;
  }

  // Términos sin aceptar (solo con `false` estricto: un backend antiguo no
  // manda el campo). Hasta aceptarlos el backend responde 403 a casi todo, así
  // que la pantalla de destino ni se monta. Las rutas donde se puede estar sin
  // aceptar son las de `RUTAS_CON_TERMINOS_PENDIENTES`, la misma lista que usa
  // la redirección tras un 403
  if (
    debeAceptarLosTerminos(user) &&
    !sePuedeEstarConTerminosPendientes(location.pathname)
  ) {
    return <Navigate to="/accept-terms" state={{ from: location }} replace />;
  }

  // Sin nombre (Apple no lo dio, ADR-016): a completar el perfil, recordando a
  // dónde iba, y sin dejar saltárselo volviendo atrás o escribiendo otra
  // dirección. Se puede estar donde se puede con los Términos pendientes
  if (
    faltaElNombre(user) &&
    !sePuedeEstarConTerminosPendientes(location.pathname)
  ) {
    return (
      <Navigate
        to="/auth/complete-profile"
        state={{ from: location }}
        replace
      />
    );
  }

  return children;
};

export default ProtectedRoute;
