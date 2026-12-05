import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAvisosDelMovil } from '../../hooks/useAvisosDelMovil';
import {
  aplazaLaTarjeta,
  laTarjetaEstaAplazada,
} from '../../utils/preferenciaDeAvisos';
import customToast from '../../utils/toast';

/**
 * La pregunta de los avisos, en Actividad (web ADR-018). Nunca al abrir la
 * app: aquí, cuando uno mira lo que pasa, y con «Ahora no», que la esconde 30
 * días a esta cuenta en este móvil. Solo dentro de la app con el plugin, y
 * solo a la cuenta que aún no ha elegido aquí. Con el permiso denegado en el
 * sistema no sale; con él ya concedido (por otra cuenta) sí: activar es un
 * toque, sin la pregunta del sistema (5 dic 2026).
 *
 * Si al pulsar «Activar» el sistema lo deniega, la tarjeta se queda diciendo
 * que se activan en Ajustes, con el botón que los abre.
 */
const TarjetaDeAvisos = () => {
  const { t } = useTranslation('feed');
  const {
    disponible,
    cuenta,
    permiso,
    eleccion,
    ocupado,
    activa,
    abreAjustes,
  } = useAvisosDelMovil();
  const [aplazadaPara, setAplazadaPara] = useState(null);
  const aplazada = aplazadaPara === cuenta || laTarjetaEstaAplazada(cuenta);
  // Si se pulsó «Activar» en esta visita. Lo que dice el sistema lo dice
  // `permiso` (que el hook relee al volver a la app): si se permite en Ajustes
  // y se vuelve, la pregunta vuelve y activa (revisión, 5 dic 2026)
  const [pulsado, setPulsado] = useState(false);

  if (!disponible || aplazada) return null;
  const denegadaAhora = pulsado && permiso === 'denegado' && eleccion === null;
  const sinElegir =
    eleccion === null &&
    (permiso === 'sin_preguntar' || permiso === 'concedido');
  if (!denegadaAhora && !sinElegir) return null;

  const alActivar = async () => {
    setPulsado(true);
    const resultado = await activa();
    if (resultado === 'activados') customToast.success(t('avisos.activados'));
    else if (resultado === 'fallo') customToast.error(t('avisos.fallo'));
  };

  const alAplazar = () => {
    aplazaLaTarjeta(cuenta);
    setAplazadaPara(cuenta);
  };

  return (
    <section
      data-testid="tarjeta-de-avisos"
      className="mb-4 rounded-tarjeta border border-linea bg-tarjeta p-4"
    >
      <div className="flex items-start gap-3">
        <Bell
          className="mt-0.5 h-5 w-5 shrink-0 text-tinta-suave"
          aria-hidden="true"
        />
        <p className="min-w-0 text-sm font-medium text-tinta">
          {denegadaAhora ? t('avisos.denegados') : t('avisos.pregunta')}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {denegadaAhora ? (
          <button
            type="button"
            onClick={abreAjustes}
            className="rounded-boton bg-contraste px-4 py-2 text-sm font-semibold text-sobre-contraste transition-opacity hover:opacity-90"
          >
            {t('avisos.abrirAjustes')}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={alAplazar}
              disabled={ocupado}
              className="rounded-boton border border-borde px-4 py-2 text-sm font-medium text-tinta disabled:opacity-60"
            >
              {t('avisos.ahoraNo')}
            </button>
            <button
              type="button"
              onClick={alActivar}
              disabled={ocupado}
              className="rounded-boton bg-contraste px-4 py-2 text-sm font-semibold text-sobre-contraste transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {t('avisos.activar')}
            </button>
          </>
        )}
      </div>
    </section>
  );
};

export default TarjetaDeAvisos;
