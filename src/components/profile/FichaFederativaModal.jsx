import { useState } from 'react';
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
 * @param {(() => void)|null} [props.alNoEstarFederado] - Desde el aviso de
 *   Inicio: quien no tiene licencia lo dice aquí y deja de recibir el aviso
 *   (Agustín, 23 dic 2026: el botón suelto bajo la fila de Inicio no quedaba bien)
 * @param {boolean} [props.enviandoNoFederado]
 */
const FichaFederativaModal = ({
  isOpen,
  onClose,
  onConfirmada,
  alRevisarElNombre = null,
  alNoEstarFederado = null,
  enviandoNoFederado = false,
}) => {
  const { t } = useTranslation('profile');
  // «Soy yo» y «No estoy federado» conviven aquí: mientras se manda uno, el
  // otro no se puede pulsar, o ganaría el que contestara el último (/code-review)
  const [confirmando, setConfirmando] = useState(false);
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
        bloqueada={enviandoNoFederado}
        alCambiarElEnvio={setConfirmando}
      />
      {alNoEstarFederado && (
        // Fuera de la lista: vale salga lo que salga (fichas, ninguna o la
        // RFEG caída)
        <div
          data-testid="ficha-no-federado"
          className="mt-4 space-y-2 border-t border-linea pt-3"
        >
          <p className="text-sm text-tinta-suave">
            {t('rfegRecord.notFederatedHelp')}
          </p>
          <button
            type="button"
            onClick={alNoEstarFederado}
            disabled={enviandoNoFederado || confirmando}
            className="w-full min-h-11 rounded-boton border border-linea px-4 py-2 text-sm font-semibold text-tinta disabled:opacity-50"
          >
            {t('rfegRecord.notFederated')}
          </button>
        </div>
      )}
    </ModalShell>
  );
};

export default FichaFederativaModal;
