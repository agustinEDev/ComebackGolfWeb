import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ModalShell, { CAJA_CENTRADA_SI_CABE } from '../ui/ModalShell';
import {
  ReportReason,
  MAX_DETALLES_DE_LA_DENUNCIA,
} from '../../domain/value_objects/ReportReason';
import { claveDelErrorAlDenunciar } from '../../utils/erroresDeBorrarYDenunciar';

const MOTIVOS = Object.values(ReportReason);

/**
 * «Denunciar a {nombre}» desde el perfil de otro jugador (1 dic 2026): un
 * motivo y, si se quiere, un texto. Lo revisa el titular; al denunciado no se
 * le dice nada.
 *
 * Los errores, dentro de la ventana y bajo el campo, como en las demás (un aviso
 * abajo lo tapaba a 360 px). De un modal se sale siempre, también enviando.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {string} props.nombre El nombre que se ve del jugador
 * @param {Function} props.onClose
 * @param {(denuncia: {reason: string, details: string|null}) => Promise<void>} props.alEnviar
 * @param {Function} props.alEnviarse Salió bien: quien llama cierra y da las gracias
 */
const ReportPlayerModal = ({
  isOpen,
  nombre,
  onClose,
  alEnviar,
  alEnviarse,
}) => {
  const { t } = useTranslation('playerProfile');
  const [motivo, setMotivo] = useState(null);
  const [detalles, setDetalles] = useState('');
  const [errorDelMotivo, setErrorDelMotivo] = useState(null);
  const [errorDelEnvio, setErrorDelEnvio] = useState(null);
  const [enviando, setEnviando] = useState(false);
  // Cada apertura es un envío nuevo: lo que conteste tarde una anterior no cuenta
  const envio = useRef(0);
  const titulo = useId();
  const explicacion = useId();
  const campoDelTexto = useId();
  const avisoDelMotivo = useId();
  const avisoDelEnvio = useId();

  // Al cerrarse, empieza de cero la próxima vez
  const [estabaAbierta, setEstabaAbierta] = useState(isOpen);
  if (estabaAbierta !== isOpen) {
    setEstabaAbierta(isOpen);
    if (!isOpen) {
      setMotivo(null);
      setDetalles('');
      setErrorDelMotivo(null);
      setErrorDelEnvio(null);
      setEnviando(false);
    }
  }
  // Y lo que conteste tarde un envío de antes de cerrarla no cuenta
  useEffect(() => {
    if (!isOpen) envio.current += 1;
  }, [isOpen]);
  // Ni el de un envío que termina con la ventana ya fuera (se salió del perfil): el
  // «Gracias» saldría en otra pantalla (CodeRabbit)
  useEffect(
    () => () => {
      envio.current += 1;
    },
    [],
  );

  const envia = async (e) => {
    e.preventDefault();
    if (enviando) return;
    if (!motivo) {
      setErrorDelMotivo('report.errors.reasonRequired');
      return;
    }
    const este = ++envio.current;
    setEnviando(true);
    setErrorDelEnvio(null);
    try {
      await alEnviar({ reason: motivo, details: detalles.trim() || null });
    } catch (error) {
      if (este !== envio.current) return;
      setErrorDelEnvio(claveDelErrorAlDenunciar(error));
      setEnviando(false);
      return;
    }
    if (este !== envio.current) return;
    setEnviando(false);
    alEnviarse();
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      labelledBy={titulo}
      describedBy={explicacion}
      busy={enviando}
      scrollableBackdrop
      // Cinco motivos y un texto: en un móvil apaisado no cabe, y el fondo se desplaza
      boxClassName={CAJA_CENTRADA_SI_CABE}
      testId="denunciar-jugador"
    >
      <form onSubmit={envia} noValidate>
        <h2
          id={titulo}
          className="text-lg font-bold text-tinta mb-2 break-words"
        >
          {t('report.title', { name: nombre })}
        </h2>
        <p id={explicacion} className="text-sm text-tinta-suave mb-4">
          {t('report.explanation')}
        </p>

        <fieldset
          role="radiogroup"
          aria-invalid={errorDelMotivo ? true : undefined}
          aria-describedby={errorDelMotivo ? avisoDelMotivo : undefined}
          className="mb-4"
        >
          <legend className="block text-sm font-medium text-tinta mb-2">
            {t('report.reasonLegend')}
          </legend>
          <div className="space-y-1">
            {MOTIVOS.map((valor) => (
              <label
                key={valor}
                className={`flex min-h-[44px] items-center gap-3 rounded-lg px-2 text-sm text-tinta cursor-pointer ${AL_PASAR}`}
              >
                <input
                  type="radio"
                  name="motivo-de-la-denuncia"
                  value={valor}
                  checked={motivo === valor}
                  onChange={() => {
                    setMotivo(valor);
                    setErrorDelMotivo(null);
                    setErrorDelEnvio(null);
                  }}
                  className="h-4 w-4 accent-current"
                />
                {t(`report.reasons.${valor}`)}
              </label>
            ))}
          </div>
          {errorDelMotivo && (
            <p
              id={avisoDelMotivo}
              role="alert"
              className="mt-1 text-sm text-error"
            >
              {t(errorDelMotivo)}
            </p>
          )}
        </fieldset>

        <label
          htmlFor={campoDelTexto}
          className="block text-sm font-medium text-tinta mb-1"
        >
          {t('report.detailsLabel')}
        </label>
        <textarea
          id={campoDelTexto}
          value={detalles}
          onChange={(e) => {
            setDetalles(e.target.value);
            setErrorDelEnvio(null);
          }}
          maxLength={MAX_DETALLES_DE_LA_DENUNCIA}
          rows={3}
          aria-describedby={errorDelEnvio ? avisoDelEnvio : undefined}
          className="bg-fondo w-full px-3 py-2 border border-borde rounded-md text-base text-tinta focus:outline-none focus-visible:border-tinta resize-none"
        />
        {errorDelEnvio && (
          <p
            id={avisoDelEnvio}
            role="alert"
            className="mt-1 text-sm text-error"
          >
            {t(errorDelEnvio)}
          </p>
        )}
        <p className="text-xs text-tinta-suave mt-1 text-right">
          {detalles.length}/{MAX_DETALLES_DE_LA_DENUNCIA}
        </p>

        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton ${AL_PASAR}`}
          >
            {t('report.cancel')}
          </button>
          <button
            type="submit"
            disabled={enviando}
            className="px-4 py-2 text-sm font-medium text-sobre-contraste bg-contraste rounded-boton disabled:opacity-50 disabled:cursor-not-allowed transition-opacity hover:opacity-90"
          >
            {enviando ? t('report.sending') : t('report.send')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export default ReportPlayerModal;
