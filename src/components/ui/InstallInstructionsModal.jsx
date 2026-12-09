import { AL_PASAR } from './clasesDeComportamiento';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { alTocarElFondo } from './alTocarElFondo';
import { AL_PULSAR_BOTON, PRINCIPAL } from './clasesDeBoton';

/**
 * Los pasos para instalar desde Safari en el Mac, que no ofrece instalacion
 * programatica (FE #335). El orden es el orden en pantalla.
 *
 * En iPhone y iPad ya no hay guia: el aviso lleva a la App Store (9 dic 2026).
 */
const PASOS = ['openFileMenu', 'chooseDock'];

/**
 * @param {boolean} isOpen
 * @param {Function} onClose
 */
const InstallInstructionsModal = ({ isOpen, onClose }) => {
  const { t } = useTranslation('common');
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const prevOverflowRef = useRef(null);

  // Bloquear el scroll del fondo mientras el modal esta abierto
  useEffect(() => {
    if (!isOpen) return;

    prevOverflowRef.current = document.body.style.overflow || '';
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = prevOverflowRef.current || '';
    };
  }, [isOpen]);

  // Devolver el foco a quien abrio el modal: sin esto el teclado vuelve al
  // principio del documento al cerrar
  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedRef.current = document.activeElement;
    closeButtonRef.current?.focus();

    return () => {
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen]);

  // Escape para cerrar y tabulador atrapado dentro del dialogo
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusables = dialogRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables || focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      {...alTocarElFondo(onClose)}
      data-testid="install-instructions-backdrop"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-modal-title"
        // En una ventana baja, con el fondo bloqueado, se perderian el ultimo
        // paso y el boton: el dialogo se desplaza por dentro
        className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl bg-fondo shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <h2
            id="install-modal-title"
            className="text-lg font-bold text-tinta font-poppins"
          >
            {t('installModal.title')}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={t('installModal.close')}
            className={`-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-tinta-suave ${AL_PASAR}`}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <ol className="space-y-3 px-5 py-5">
          {PASOS.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-contraste text-xs font-bold text-sobre-contraste">
                {index + 1}
              </span>
              <span className="text-sm leading-snug text-tinta">
                {t(`installModal.steps.${step}`)}
              </span>
            </li>
          ))}
        </ol>

        <div className="px-5 pb-5">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] w-full px-4 py-2.5 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
          >
            {t('installModal.gotIt')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default InstallInstructionsModal;
