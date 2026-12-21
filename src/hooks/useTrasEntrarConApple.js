import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuthContext } from './useAuthContext';
import {
  olvidaLaVueltaTrasEntrar,
  vueltaTrasEntrar,
} from '../utils/vueltaTrasEntrar';
import { vuelvenLosAvisosDeCierre } from '../utils/avisoDeCierreForzado';
import customToast from '../utils/toast';
import { apuntaElRefrescoAlEntrar } from '../services/refrescoDeHandicap';

/**
 * Lo que pasa al entrar con Apple, por la vuelta de la web o por la hoja nativa
 * de la app de iOS (ADR-016): como con Google, más `nameMissing`, que lleva a
 * completar el perfil pidiendo el nombre (Apple solo lo da la primera vez, y a
 * veces ni eso).
 *
 *   #  resultado                      | se va a
 *   ---|------------------------------|-------------------------------------------------
 *   1  isNewUser (alta)               | /auth/complete-profile; la vuelta guardada se
 *      |                              | olvida y se da la bienvenida (es otra cuenta)
 *   2  cuenta que ya existía, sin     | /auth/complete-profile pidiendo el nombre, con
 *      nombre (nameMissing)           | la página de la que venía para seguir allí después
 *   3  cuenta que ya existía          | la página de la que venía, o el panel
 *
 * `soloLaSesion`: pone el usuario y el token CSRF y nada más, sin navegar ni
 * avisar (la pantalla que lo pidió ya no está).
 *
 * @returns {(resultado: {user: any, csrfToken: string, isNewUser: boolean, nameMissing: boolean}, vuelta?: {ruta: string, cuenta: string|null}|null, opciones?: {soloLaSesion?: boolean}) => void}
 */
export function useTrasEntrarConApple() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const { setUser, updateCsrfToken } = useAuthContext();

  return (
    { user, csrfToken, isNewUser, nameMissing },
    vuelta = null,
    { soloLaSesion = false } = {},
  ) => {
    setUser(user);
    updateCsrfToken(csrfToken);
    // Entrar refresca el hándicap con la RFEG, también aquí (21 dic 2026)
    apuntaElRefrescoAlEntrar();
    if (soloLaSesion) return;
    // Se entró: acaba el silencio de un cierre de sesión anterior (C5)
    vuelvenLosAvisosDeCierre();

    if (isNewUser) {
      // Un alta es otra cuenta y no vuelve a ninguna página: la guardada se olvida
      olvidaLaVueltaTrasEntrar();
      // Con el id de la bienvenida: el enlace de invitación la cierra al entrar
      customToast.info(t('google.welcomeNewUser'), { id: 'aviso-bienvenida' });
      navigate('/auth/complete-profile', {
        replace: true,
        state: nameMissing ? { faltaElNombre: true } : undefined,
      });
      return;
    }

    // A la página de la que se vino, con la cuenta que la apuntó: si es otra la
    // que entra, a su panel (FE #1064)
    const url = vuelta
      ? new globalThis.URL(vuelta.ruta, globalThis.location.origin)
      : null;
    const desde = url
      ? {
          pathname: url.pathname,
          search: url.search,
          hash: url.hash,
          cuenta: vuelta.cuenta,
        }
      : undefined;
    const destino = vueltaTrasEntrar(desde, { cuenta: user?.id });

    if (nameMissing) {
      // La cuenta ya existía pero sin nombre: primero el nombre, y después a
      // donde iba (completar el perfil sigue allí al guardar)
      const siguiente = new globalThis.URL(destino, globalThis.location.origin);
      navigate('/auth/complete-profile', {
        replace: true,
        state: {
          faltaElNombre: true,
          from: {
            pathname: siguiente.pathname,
            search: siguiente.search,
            hash: siguiente.hash,
          },
        },
      });
      return;
    }

    customToast.success(t('login.welcomeMessage', { name: user?.firstName }), {
      id: 'aviso-bienvenida',
    });
    navigate(destino, { replace: true });
  };
}
