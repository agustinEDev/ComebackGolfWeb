import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BOLA_ENCENDIDA, CARRIL_ENCENDIDO } from '../ui/clasesDeComportamiento';
import { claveDelFallo } from './useEnlaceDelCreador';

/**
 * «Aprobar cada entrada» (W2): solo en el enlace de un torneo privado. Encendido,
 * quien entra con el enlace deja su solicitud. Al apagarlo, la API deja entrar a
 * las que quepan de ese enlace y dice cuántas: «Han entrado N» y, si quedan
 * solicitudes por el enlace, que siguen pendientes.
 *
 * @param {Object} props
 * @param {boolean} props.encendida
 * @param {number} props.pendientesPorEnlace - Las pedidas por el enlace, antes
 * @param {(valor: boolean) => Promise<{approvedCount: number, superada?: boolean}|null>} props.cambiar
 * @param {(n: number) => void} [props.alApagar]
 */
const AprobarCadaEntrada = ({
  encendida,
  pendientesPorEnlace,
  cambiar,
  alApagar,
}) => {
  const { t } = useTranslation('invitations');
  const etiqueta = useId();
  const pista = useId();
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(null);
  const [resultado, setResultado] = useState(null);

  const alTocar = async () => {
    const valor = !encendida;
    const antes = pendientesPorEnlace;
    setOcupado(true);
    setFallo(null);
    setResultado(null);
    try {
      const enlace = await cambiar(valor);
      // Se sacó otro en otro sitio (lo dice el panel): no cambió nada
      if (enlace === null) return;
      if (!valor) {
        const entraron = enlace.approvedCount ?? 0;
        // Superada: lo que se pinta es de otro enlace, pero si entró alguien
        // la ficha se relee igual
        if (enlace.superada) {
          if (entraron > 0) alApagar?.(entraron);
          return;
        }
        if (antes > 0 || entraron > 0)
          setResultado({ entraron, quedan: antes > entraron });
        alApagar?.(entraron);
      }
    } catch (error) {
      setFallo(claveDelFallo(error));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="border-t border-linea pt-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p id={etiqueta} className="text-sm font-medium text-tinta">
            {t('organiser.approval.label')}
          </p>
          <p id={pista} className="text-xs text-tinta-suave">
            {t('organiser.approval.hint')}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={encendida}
          aria-labelledby={etiqueta}
          aria-describedby={pista}
          disabled={ocupado}
          onClick={alTocar}
          data-testid="aprobar-cada-entrada"
          className={`relative w-11 h-6 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
            encendida ? CARRIL_ENCENDIDO : 'bg-borde'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform ${
              encendida ? `translate-x-5 ${BOLA_ENCENDIDA}` : 'bg-fondo'
            }`}
          />
        </button>
      </div>
      {fallo && (
        <p role="alert" className="mt-2 text-sm text-error">
          {t(fallo)}
        </p>
      )}
      {resultado && (
        <p role="status" className="mt-2 text-sm text-tinta">
          {resultado.entraron > 0 &&
            `${t('organiser.approval.approved', { count: resultado.entraron })} `}
          {resultado.quedan &&
            t(
              resultado.entraron > 0
                ? 'organiser.approval.restPending'
                : 'organiser.approval.allPending',
            )}
        </p>
      )}
    </div>
  );
};

export default AprobarCadaEntrada;
