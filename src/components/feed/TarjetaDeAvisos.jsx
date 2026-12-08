import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAvisosDelMovil } from '../../hooks/useAvisosDelMovil';
import customToast from '../../utils/toast';

/**
 * La pregunta de los avisos, en Actividad (web ADR-018), con «Ahora no», que
 * la esconde 30 días a esta cuenta en este móvil. Solo dentro de la app con el
 * plugin. Ese «Ahora no» es el mismo que el de la pantalla que pregunta al
 * abrir la app (ADR-019): uno esconde los dos.
 *
 * Los avisos están encendidos por defecto en cuanto el sistema los permite
 * (Agustín, 5 dic 2026): la tarjeta solo pregunta mientras el sistema no tiene
 * respuesta, y no a la cuenta que los apagó en el perfil.
 *
 * Si al pulsar «Activar» el sistema lo deniega, la tarjeta se queda diciendo
 * que se activan en Ajustes, con el botón que los abre; solo para la cuenta
 * que lo pulsó (CodeRabbit #4).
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
    aplazada: aplazadaEnElMovil,
    aplaza,
  } = useAvisosDelMovil();
  // El «Ahora no» del hook, el mismo de la pantalla al abrir: la avisa (revisión
  // del 8 dic 2026). Y en esta visita, aunque no se pueda guardar
  const [aplazadaPara, setAplazadaPara] = useState(null);
  const aplazada = aplazadaPara === cuenta || aplazadaEnElMovil;
  // Qué cuenta pulsó «Activar» en esta visita. Lo que dice el sistema lo dice
  // `permiso` (que el hook relee al volver a la app): si se permite en Ajustes
  // y se vuelve, la tarjeta se va (encendidos por defecto)
  const [pulsadoPor, setPulsadoPor] = useState(null);

  if (!disponible || aplazada || eleccion === 'apagados') return null;
  const denegadaAhora = pulsadoPor === cuenta && permiso === 'denegado';
  if (!denegadaAhora && permiso !== 'sin_preguntar') return null;

  const alActivar = async () => {
    setPulsadoPor(cuenta);
    const resultado = await activa();
    if (resultado === 'activados') customToast.success(t('avisos.activados'));
    else if (resultado === 'fallo') customToast.error(t('avisos.fallo'));
  };

  const alAplazar = () => {
    aplaza();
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
