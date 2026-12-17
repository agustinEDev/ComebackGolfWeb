import { Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import { BOTON_SECUNDARIO_DE_WHATSAPP } from '../ui/clasesDeComportamiento';
import SiFallaNada from '../ui/SiFallaNada';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { useMemoriaDeLoCompartido } from './memoriaDeLoCompartido';
import { useSinConexion } from '../../hooks/useSinConexion';
import { captureError } from '../../utils/sentryHelpers';
import {
  apuntarLaRecarga,
  esFalloDeCargaDeTrozo,
  puedeRecargar,
  recargarTraeLaPagina,
} from '../../utils/recargaDeLaBarrera';

const cargaLaHoja = () => lazyWithRetry(() => import('./HojaDeCompartir'));
// La hoja, aparte: solo se descarga al pulsar «Compartir» (#374). Una para
// todo el módulo, así reabrir u otro botón no vuelven a pasar por «Abriendo».
// Otra solo tras un fallo: React guarda la que falló, y la hoja ya no abriría
// hasta recargar la página (como el mapa de hoyos)
let laHoja = cargaLaHoja();

// Lo que sale bajo el botón (el aviso, «Abriendo…», «Actualizando…»), fuera del
// flujo: en una cabecera no la hace crecer ni saltar (360 px)
const BAJO_EL_BOTON =
  'absolute top-full right-0 z-10 mt-1 w-max max-w-48 rounded-boton bg-fondo px-2 py-1 text-right text-xs shadow-sm';

// El aviso de que no abrió se va solo (o al volver la red)
const AVISO_MS = 6000;

/**
 * Por qué no abrió la hoja. Un trozo que no llega con red (uno viejo tras un
 * despliegue) se arregla como en la barrera de la aplicación: recargando una
 * vez por versión y página. Si no se puede (ya se hizo, sin almacenamiento, o
 * sin red ni service worker), el aviso junto al botón. Otro error es un fallo
 * de la hoja: a Sentry como error, sin datos de nadie, y también el aviso.
 *
 * @returns {'recarga'|'trozo'|'fallo'}
 */
const queHacerCon = (error, contexto) => {
  if (esFalloDeCargaDeTrozo(error)) {
    const recarga =
      puedeRecargar() === true && recargarTraeLaPagina() && apuntarLaRecarga();
    if (recarga) globalThis.location.reload();
    return recarga ? 'recarga' : 'trozo';
  }
  captureError(error, {
    level: 'error',
    tags: { modulo: 'compartir', fallo: 'hoja' },
    extra: contexto,
  });
  return 'fallo';
};

/**
 * «Compartir» por WhatsApp (ADR-068, casos F): abre la hoja de compartir, que
 * crea el compartido y prepara su imagen. Quien lo pone decide si se ofrece (no
 * antes de empezar, sin terminar o sin hoyos: lo que la API rechazaría).
 *
 * @param {Object} props
 * @param {string} props.kind - STANDINGS, SCORECARD o STATS
 * @param {string} props.scope - OVERALL, ROUND, RYDER_MATCH, STROKE_GROUP, QUICK_MATCH o PROFILE
 * @param {string|null} [props.targetId]
 * @param {string|null} [props.subjectId] - De quién es la tarjeta
 * @param {'STANDINGS'|'SCORECARD'|'MATCH'|'STATS'} props.que - Qué dice el título de la hoja
 * @param {string} [props.etiqueta] - El nombre accesible, si «Compartir» no basta
 *   (varias tarjetas en la misma pantalla)
 * @param {string} [props.texto] - Lo que se lee en el botón, si no es «Compartir»
 * @param {boolean} [props.compacto] - En una cabecera estrecha (la fila del
 *   nombre de una tarjeta): a 360 px solo el icono, con el texto para el lector
 * @param {string} [props.className]
 */
const BotonDeCompartir = ({
  kind,
  scope,
  targetId = null,
  subjectId = null,
  que,
  etiqueta,
  texto,
  compacto = false,
  className = '',
}) => {
  const { t } = useTranslation('common');
  const [abierta, setAbierta] = useState(false);
  // null; 'aviso' (no abrió); 'recarga' (recargando por un trozo viejo)
  const [estado, setEstado] = useState(null);
  const sinConexion = useSinConexion();
  // Lo creado para compartir esto, mientras la pantalla siga montada: la de la
  // pantalla (sobrevive a cambiar de pestaña) o, fuera de un proveedor, la del botón
  const deLaPantalla = useMemoriaDeLoCompartido();
  const [propia] = useState(() => ({}));
  const memoria = deLaPantalla ?? propia;

  useEffect(() => {
    if (estado !== 'aviso') return undefined;
    const quita = () => setEstado(null);
    const espera = setTimeout(quita, AVISO_MS);
    globalThis.addEventListener('online', quita);
    return () => {
      clearTimeout(espera);
      globalThis.removeEventListener('online', quita);
    };
  }, [estado]);

  const alFallar = (error) => {
    const que = queHacerCon(error, { kind, scope });
    if (que === 'recarga') {
      setEstado('recarga');
      return true;
    }
    laHoja = cargaLaHoja();
    setAbierta(false);
    setEstado('aviso');
    // El de la hoja ya fue a Sentry; el del trozo lo registra `SiFallaNada`
    return que === 'fallo';
  };

  const actualizando = (
    <span role="status" className={`${BAJO_EL_BOTON} text-tinta-suave`}>
      {t('share.updating')}
    </span>
  );
  const HojaDeCompartir = laHoja;

  return (
    // Botón y, bajo él y fuera del flujo, el aviso: no aprieta el botón (360 px)
    // ni hace crecer la cabecera donde va
    <span className={`relative inline-flex ${className}`.trim()}>
      <button
        type="button"
        onClick={() => {
          setEstado(null);
          setAbierta(true);
        }}
        aria-label={etiqueta}
        aria-haspopup="dialog"
        // 44 px de alto y de ancho: con solo el icono, sigue siendo un blanco cómodo
        className={`${BOTON_SECUNDARIO_DE_WHATSAPP} min-w-11 shrink-0`}
      >
        <Share2 aria-hidden="true" className="size-4" />
        <span className={compacto ? 'sr-only sm:not-sr-only' : undefined}>
          {texto ?? t('share.button')}
        </span>
      </button>
      {estado === 'aviso' && (
        <span
          role="alert"
          className={`${BAJO_EL_BOTON} font-semibold text-error`}
        >
          {t(sinConexion ? 'share.openOffline' : 'share.openFailed')}
        </span>
      )}
      {estado === 'recarga' && actualizando}
      {abierta && estado !== 'recarga' && (
        <SiFallaNada
          sitio="BotonDeCompartir"
          alFallar={alFallar}
          mientrasRecarga={actualizando}
        >
          <Suspense
            fallback={
              // Mientras llega el trozo de la hoja: que se note el toque
              <span
                role="status"
                className={`${BAJO_EL_BOTON} text-tinta-suave`}
              >
                {t('share.opening')}
              </span>
            }
          >
            <HojaDeCompartir
              peticion={{ kind, scope, targetId, subjectId }}
              que={que}
              memoria={memoria}
              onClose={() => setAbierta(false)}
            />
          </Suspense>
        </SiFallaNada>
      )}
    </span>
  );
};

export default BotonDeCompartir;
