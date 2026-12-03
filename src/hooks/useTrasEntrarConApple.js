import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuthContext } from './useAuthContext';
import {
  olvidaLaVueltaTrasEntrar,
  vueltaTrasEntrar,
} from '../utils/vueltaTrasEntrar';
import { vuelvenLosAvisosDeCierre } from '../utils/avisoDeCierreForzado';
import customToast from '../utils/toast';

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
 * `esVigente`: si el intento que trae este resultado sigue siendo el último. Si
 * ya no (otro intento empezó después), el resultado se descarta: ni sesión ni
 * navegación.
 *
 * @returns {(resultado: {user: any, csrfToken: string, isNewUser: boolean, nameMissing: boolean}, vuelta?: {ruta: string, cuenta: string|null}|null, opciones?: {esVigente?: () => boolean}) => void}
 */
export function useTrasEntrarConApple() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const { setUser, updateCsrfToken } = useAuthContext();

  return (
    { user, csrfToken, isNewUser, nameMissing },
    vuelta = null,
    { esVigente } = {},
  ) => {
    if (esVigente && !esVigente()) return;
    setUser(user);
    updateCsrfToken(csrfToken);
    // Se entró: acaba el silencio de un cierre de sesión anterior (C5)
    vuelvenLosAvisosDeCierre();

    if (isNewUser) {
      // Un alta es otra cuenta y no vuelve a ninguna página: la guardada se olvida
      olvidaLaVueltaTrasEntrar();
      customToast.info(t('google.welcomeNewUser'));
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

    customToast.success(t('login.welcomeMessage', { name: user?.firstName }));
    navigate(destino, { replace: true });
  };
}
