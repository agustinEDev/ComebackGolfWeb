import { useState } from 'react';
import { Camera, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Avatar from '../ui/Avatar';
import ModalShell from '../ui/ModalShell';
import AvatarPicker from './AvatarPicker';
import { formatoDeIndice } from '../../utils/formatoDeHandicap';

/**
 * La cabecera de «Editar perfil» (Agustín, 23 dic 2026): la foto, con la
 * cámara para cambiarla, y de quién es la cuenta de un vistazo: nombre, correo,
 * hándicap y si su ficha de la RFEG está confirmada.
 *
 * Tocar la foto abre la galería y la subida en un diálogo. Lo demás
 * (`presets`, `uploads`, los manejadores…) pasa tal cual al selector.
 *
 * El hándicap y la ficha no se guardan en el dispositivo: sin red no salen.
 *
 * @param {Object} props
 * @param {Object|null} props.user - El usuario de la sesión (DTO)
 */
const CabeceraDelPerfil = ({ user, ...delSelector }) => {
  const { t, i18n } = useTranslation('profile');
  const [abierto, setAbierto] = useState(false);
  const cierra = () => setAbierto(false);
  const nombre = [user?.first_name, user?.last_name].filter(Boolean).join(' ');
  const conHandicap = typeof user?.handicap === 'number';
  const conFicha = Boolean(user?.rfeg_licence);

  return (
    <>
      <div
        data-testid="cabecera-del-perfil"
        className="flex items-center gap-4 rounded-tarjeta border border-contorno bg-tarjeta p-4"
      >
        <button
          type="button"
          onClick={() => setAbierto(true)}
          aria-label={t('edit.avatar.change')}
          className="relative shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta"
        >
          <Avatar userId={user?.id} size="perfil" version={user?.updated_at} />
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-tarjeta bg-contraste text-sobre-contraste"
          >
            <Camera className="h-4 w-4" />
          </span>
        </button>
        <div className="min-w-0">
          {nombre && (
            <p className="break-words text-lg font-bold leading-tight text-tinta">
              {nombre}
            </p>
          )}
          {user?.email && (
            <p className="truncate text-sm text-tinta-suave">{user.email}</p>
          )}
          {(conHandicap || conFicha) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {conHandicap && (
                <span
                  data-testid="cabecera-handicap"
                  className="rounded-full bg-lime px-2.5 py-1 text-xs font-semibold text-forest"
                >
                  {t('rfegRecord.handicap', {
                    handicap: formatoDeIndice(user.handicap, i18n.language),
                  })}
                </span>
              )}
              {conFicha && (
                <span
                  data-testid="cabecera-ficha"
                  className="rounded-full border border-linea px-2.5 py-1 text-xs font-semibold text-tinta"
                >
                  {t('edit.avatar.federated')}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {abierto && (
        <ModalShell
          isOpen
          onClose={cierra}
          labelledBy="foto-del-perfil-titulo"
          testId="foto-del-perfil-modal"
          // La galería y la subida no caben en un móvil apaisado
          scrollableBackdrop
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2
              id="foto-del-perfil-titulo"
              className="text-xl font-bold text-tinta"
            >
              {t('edit.avatar.title')}
            </h2>
            <button
              type="button"
              onClick={cierra}
              className="rounded-lg p-2 text-tinta-suave"
              aria-label={t('edit.avatar.close')}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <AvatarPicker user={user} {...delSelector} enDialogo />
        </ModalShell>
      )}
    </>
  );
};

export default CabeceraDelPerfil;
