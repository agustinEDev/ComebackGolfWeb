import { Component, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import { BOTON_SECUNDARIO_DE_WHATSAPP } from '../ui/clasesDeComportamiento';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { useMemoriaDeLoCompartido } from './memoriaDeLoCompartido';
import { useSinConexion } from '../../hooks/useSinConexion';
import { registraElFallo } from '../../utils/registraElFallo';
import { esElEcoDeLaRecarga } from '../../utils/recargaPorTrozoViejo';

// La hoja, aparte: solo se descarga al pulsar «Compartir» (#374). Otra carga
// tras un fallo: React guarda la que falló, y la hoja ya no abriría hasta
// recargar la página (como el mapa de hoyos)
const cargaLaHoja = () => lazyWithRetry(() => import('./HojaDeCompartir'));

/**
 * Si la hoja no llega (sin red y sin service worker, C28 del Kind) o falla al
 * pintarse, el fallo se queda en el botón: sin esto sube al límite de la
 * aplicación y tapa la pantalla entera.
 */
class SiNoAbre extends Component {
  constructor(props) {
    super(props);
    this.state = { fallo: false };
  }

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidCatch(error) {
    // Recargando por un trozo viejo no falló nada: llega el build nuevo
    if (!esElEcoDeLaRecarga(error)) {
      registraElFallo('BotonDeCompartir', 'La hoja no se pudo abrir:', error);
    }
    this.props.alFallar();
  }

  render() {
    return this.state.fallo ? null : this.props.children;
  }
}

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
  className = '',
}) => {
  const { t } = useTranslation('common');
  const [abierta, setAbierta] = useState(false);
  const [HojaDeCompartir, setHoja] = useState(cargaLaHoja);
  const [sinAbrir, setSinAbrir] = useState(false);
  const sinConexion = useSinConexion();
  // Lo creado para compartir esto, mientras la pantalla siga montada: la de la
  // pantalla (sobrevive a cambiar de pestaña) o, fuera de un proveedor, la del botón
  const deLaPantalla = useMemoriaDeLoCompartido();
  const [propia] = useState(() => ({}));
  const memoria = deLaPantalla ?? propia;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (sinAbrir) {
            setHoja(cargaLaHoja());
            setSinAbrir(false);
          }
          setAbierta(true);
        }}
        aria-label={etiqueta}
        aria-haspopup="dialog"
        className={`${BOTON_SECUNDARIO_DE_WHATSAPP} ${className}`.trim()}
      >
        <Share2 aria-hidden="true" className="size-4" />
        {texto ?? t('share.button')}
      </button>
      {sinAbrir && (
        <span role="alert" className="ml-2 text-sm font-semibold text-error">
          {t(sinConexion ? 'share.openOffline' : 'share.openFailed')}
        </span>
      )}
      {abierta && (
        <SiNoAbre
          alFallar={() => {
            setAbierta(false);
            setSinAbrir(true);
          }}
        >
          <Suspense
            fallback={
              // Mientras llega el trozo de la hoja: que se note el toque
              <span role="status" className="ml-2 text-sm text-tinta-suave">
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
        </SiNoAbre>
      )}
    </>
  );
};

export default BotonDeCompartir;
