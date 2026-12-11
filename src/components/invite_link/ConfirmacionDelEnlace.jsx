import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import ModalShell from '../ui/ModalShell';

/**
 * La confirmación de algo del enlace que no tiene vuelta: sacar otro,
 * anularlo o liberar un hueco. De ella se sale siempre (Cancelar, Escape y
 * tocar fuera), también con la petición en vuelo: entonces la salida dice
 * «Cerrar» y que se terminará igual (decisión del 4 oct 2026).
 */
const ConfirmacionDelEnlace = ({
  abierto,
  titulo,
  cuerpo,
  confirmar,
  enviando,
  fallo,
  onConfirmar,
  onCerrar,
  testId,
}) => {
  const { t } = useTranslation('invitations');
  const idTitulo = useId();
  const idCuerpo = useId();

  return (
    <ModalShell
      isOpen={abierto}
      onClose={onCerrar}
      labelledBy={idTitulo}
      describedBy={idCuerpo}
      busy={enviando}
      maxWidthClass="max-w-sm"
      testId={testId}
    >
      <h2 id={idTitulo} className="text-lg font-semibold text-tinta mb-1">
        {titulo}
      </h2>
      <p id={idCuerpo} className="text-sm text-tinta-suave mb-4">
        {cuerpo}
      </p>
      {fallo && (
        <p role="alert" className="text-sm text-error mb-4">
          {fallo}
        </p>
      )}
      {enviando && (
        <p className="text-xs text-tinta-suave mb-4">
          {t('organiser.confirm.stillGoes')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={onCerrar}
          className={`min-h-11 px-4 py-2 text-sm font-medium text-tinta border border-borde rounded-md ${AL_PASAR}`}
        >
          {t(enviando ? 'organiser.confirm.close' : 'organiser.confirm.cancel')}
        </button>
        <button
          type="button"
          onClick={onConfirmar}
          disabled={enviando}
          className="min-h-11 px-4 py-2 text-sm font-medium text-sobre-contraste bg-error rounded-boton hover:opacity-90 disabled:opacity-50"
        >
          {confirmar}
        </button>
      </div>
    </ModalShell>
  );
};

export default ConfirmacionDelEnlace;
