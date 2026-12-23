import { useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Avatar from '../ui/Avatar';
import ModalShell from '../ui/ModalShell';
import AvatarPicker from './AvatarPicker';

/**
 * La foto en «Editar perfil», en una franja baja (Agustín, 23 dic 2026): la
 * foto en pequeño y «Cambiar foto», que abre la galería y la subida en un
 * diálogo. La tarjeta entera ocupaba una pantalla y dejaba los bloques del
 * perfil a un scroll de distancia.
 *
 * Lo demás (`presets`, `uploads`, los manejadores…) pasa tal cual al selector.
 *
 * @param {Object} props
 * @param {{id?: string, updated_at?: string}|null} props.user
 */
const FotoDelPerfil = ({ user, ...delSelector }) => {
  const { t } = useTranslation('profile');
  const [abierto, setAbierto] = useState(false);
  const cierra = () => setAbierto(false);

  return (
    <>
      <div
        data-testid="foto-del-perfil"
        className="flex items-center justify-between gap-3 rounded-tarjeta border border-contorno bg-tarjeta px-4 py-3"
      >
        <div className="flex min-w-0 items-center gap-3">
          <Avatar userId={user?.id} size="md" version={user?.updated_at} />
          <p className="min-w-0 text-sm font-bold text-tinta">
            {t('edit.avatar.title')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="min-h-11 shrink-0 rounded-boton border-[1.5px] border-tinta bg-fondo px-4 text-sm font-bold text-tinta"
        >
          {t('edit.avatar.change')}
        </button>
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

export default FotoDelPerfil;
