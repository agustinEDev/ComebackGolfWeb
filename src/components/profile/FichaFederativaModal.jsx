import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ModalShell from '../ui/ModalShell';
import FichasFederativas from './FichasFederativas';

/**
 * El diálogo de «¿Eres tú?» (23 dic 2026), para Inicio y el perfil. Cerrado no
 * monta la lista: abrirlo es lo que pregunta a la RFEG.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {() => void} props.onConfirmada
 * @param {(() => void)|null} [props.alRevisarElNombre]
 */
const FichaFederativaModal = ({
  isOpen,
  onClose,
  onConfirmada,
  alRevisarElNombre = null,
}) => {
  const { t } = useTranslation('profile');
  if (!isOpen) return null;
  return (
    <ModalShell
      isOpen
      onClose={onClose}
      labelledBy="ficha-federativa-titulo"
      testId="ficha-federativa-modal"
      scrollableBackdrop
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          id="ficha-federativa-titulo"
          className="text-xl font-bold text-tinta"
        >
          {t('rfegRecord.modalTitle')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="p-2 text-tinta-suave rounded-lg"
          aria-label={t('rfegRecord.close')}
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <FichasFederativas
        onConfirmada={onConfirmada}
        alRevisarElNombre={alRevisarElNombre}
      />
    </ModalShell>
  );
};

export default FichaFederativaModal;
