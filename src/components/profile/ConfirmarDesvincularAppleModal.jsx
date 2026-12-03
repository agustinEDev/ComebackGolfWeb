import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import ModalShell from '../ui/ModalShell';

/**
 * El «¿seguro?» antes de desvincular Apple sin contraseña (queda Google para
 * entrar, ADR-016). Sobre `ModalShell`: el foco entra en la ventana, no sale de
 * ella con el tabulador y vuelve al botón de «Desvincular» al cerrar.
 *
 * El foco entra en «Cancelar»: es la salida que no destruye nada.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {Function} props.onConfirm
 * @param {Function} props.onCancel Cancelar, Escape y tocar el fondo
 * @param {boolean} [props.isLoading]
 */
const ConfirmarDesvincularAppleModal = ({
  isOpen,
  onConfirm,
  onCancel,
  isLoading = false,
}) => {
  const { t } = useTranslation('profile');
  const titulo = useId();
  const explicacion = useId();
  const cancelar = useRef(null);

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onCancel}
      labelledBy={titulo}
      describedBy={explicacion}
      busy={isLoading}
      closeOnEscape={!isLoading}
      inicialRef={cancelar}
      testId="confirmar-desvincular-apple"
    >
      <div className="p-6">
        <h2 id={titulo} className="text-lg font-bold text-tinta mb-2">
          {t('edit.linkedAccounts.confirmUnlinkAppleTitle')}
        </h2>
        <p id={explicacion} className="text-sm text-tinta-suave">
          {t('edit.linkedAccounts.confirmUnlinkAppleMessage')}
        </p>
        <div className="mt-6 flex gap-3 justify-end">
          <button
            ref={cancelar}
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className={`px-4 py-2 rounded-boton text-sm font-semibold text-tinta border-[1.5px] border-tinta bg-fondo ${AL_PASAR}`}
          >
            {t('edit.linkedAccounts.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className="min-h-11 px-4 py-2 border border-error bg-fondo text-error text-sm font-semibold rounded-boton hover:brightness-95 transition-[filter] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading
              ? t('edit.linkedAccounts.unlinking')
              : t('edit.linkedAccounts.confirmUnlinkAppleAction')}
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export default ConfirmarDesvincularAppleModal;
