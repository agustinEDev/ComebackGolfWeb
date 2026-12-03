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
 *   ---|------------------------------|---------------------------------------
 *   1  nameMissing                    | /auth/complete-profile, pidiendo el nombre
 *   2  isNewUser, con nombre          | /auth/complete-profile
 *   3  cuenta que ya existía          | la página de la que venía, o el panel
 *
 * @returns {(resultado: {user: any, csrfToken: string, isNewUser: boolean, nameMissing: boolean}, vuelta?: {ruta: string, cuenta: string|null}|null) => void}
 */
export function useTrasEntrarConApple() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const { setUser, updateCsrfToken } = useAuthContext();

  return ({ user, csrfToken, isNewUser, nameMissing }, vuelta = null) => {
    setUser(user);
    updateCsrfToken(csrfToken);
    // Se entró: acaba el silencio de un cierre de sesión anterior (C5)
    vuelvenLosAvisosDeCierre();

    if (nameMissing || isNewUser) {
      // Un alta es otra cuenta y no vuelve a ninguna página: la guardada se olvida
      olvidaLaVueltaTrasEntrar();
      customToast.info(t('google.welcomeNewUser'));
      navigate('/auth/complete-profile', {
        replace: true,
        state: nameMissing ? { faltaElNombre: true } : undefined,
      });
      return;
    }

    customToast.success(t('login.welcomeMessage', { name: user?.firstName }));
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
    navigate(vueltaTrasEntrar(desde, { cuenta: user?.id }), { replace: true });
  };
}
