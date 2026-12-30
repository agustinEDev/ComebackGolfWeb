import {
  CLASE_DE_LA_LISTA_DE_PESTANAS,
  claseDePestana,
} from '../ui/clasesDeComportamiento';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getCompetitionStandingsUseCase,
  getScratchStandingsUseCase,
} from '../../composition';
import Clasificacion from './Clasificacion';
import {
  GrupoDePestanas,
  ListaDePestanas,
  PanelDePestana,
} from '../ui/Pestanas';

// Con la competición en juego, cada cuánto se relee la pestaña abierta
const CADA = 60000;
const PESTANAS = ['overall', 'scratch'];

/**
 * La clasificación de un Stableford o un Medal, en su propia página
 * (`/competitions/:id/leaderboard`; 14 oct 2026: en la ficha, con 200
 * participantes, no cabía): pestañas General (con filtro de categoría y la
 * regla del torneo) y Scratch (corte en el 25.º; quien queda fuera ve su fila
 * debajo). La ve cualquiera con sesión. Se relee cada 60 s mientras `enJuego`
 * y la pestaña está a la vista; si no, una lectura.
 *
 * @param {Object} props
 * @param {string} props.competitionId
 * @param {string} [props.userId] - Quién mira, destacado
 * @param {boolean} props.enJuego - Si la competición está en juego
 * @param {boolean} [props.conCompartir] - «Compartir» la general por WhatsApp
 *   (ADR-069): con sesión y el torneo empezado. Solo en la pestaña General: la API
 *   guarda la general con hándicap, no la scratch (DECISIÓN)
 * @param {string} [props.pestanaInicial] - La pestaña con la que abre, si es suya:
 *   al volver de la tarjeta de un jugador, la misma de la que se fue (30 dic 2026)
 * @param {(fila: Object, pestana: string) => void} [props.alAbrir] - Justo antes de
 *   irse a la tarjeta de un jugador
 */
const ClasificacionesDeLaCompeticion = ({
  competitionId,
  userId,
  enJuego,
  conCompartir = false,
  pestanaInicial = null,
  alAbrir = null,
}) => {
  const { t } = useTranslation('scoring');
  const compartir = conCompartir
    ? { scope: 'OVERALL', targetId: competitionId }
    : null;
  const [pestana, setPestana] = useState(
    PESTANAS.includes(pestanaInicial) ? pestanaInicial : 'overall',
  );
  // Al irse a la tarjeta de un jugador, con la pestaña desde la que se va
  const alAbrirDesde = alAbrir ? (fila) => alAbrir(fila, pestana) : null;
  const pedirGeneral = useCallback(
    (categoria) =>
      getCompetitionStandingsUseCase.execute(competitionId, categoria),
    [competitionId],
  );
  const pedirScratch = useCallback(
    () => getScratchStandingsUseCase.execute(competitionId),
    [competitionId],
  );
  const cada = enJuego ? CADA : null;

  return (
    // Sin tarjeta ni título propios: es lo único de su página, que ya dice
    // «Clasificación» en su h1, y con el relleno de la tarjeta los nombres se
    // quedaban en unos 125 px a 360 (pasada del 14 oct, FE #865)
    <section data-testid="clasificaciones" className="space-y-3">
      <GrupoDePestanas actual={pestana} onElegir={setPestana}>
        <ListaDePestanas
          etiqueta={t('partida.standingsTitle')}
          className={CLASE_DE_LA_LISTA_DE_PESTANAS}
          pestanas={PESTANAS.map((p) => ({
            id: p,
            contenido: t(`partida.${p}`),
          }))}
          claseDePestana={(abierta) =>
            `min-h-11 flex-1 ${claseDePestana(abierta)}`
          }
        />
        {/* Montadas las dos: cada una se pide al abrirse y deja de releerse al cerrarse */}
        <PanelDePestana id="overall" montadoSiempre enfocable>
          <Clasificacion
            pedir={pedirGeneral}
            userId={userId}
            activa={pestana === 'overall'}
            cada={cada}
            conRegla
            centraEnMi="una"
            vacia="partida.noResultsYet"
            compartir={compartir}
            competitionId={competitionId}
            alAbrir={alAbrirDesde}
          />
        </PanelDePestana>
        <PanelDePestana id="scratch" montadoSiempre enfocable>
          <Clasificacion
            pedir={pedirScratch}
            userId={userId}
            activa={pestana === 'scratch'}
            cada={cada}
            filtrable={false}
            competitionId={competitionId}
            alAbrir={alAbrirDesde}
            conRegla
            centraEnMi="una"
            vacia="partida.noResultsYet"
          />
        </PanelDePestana>
      </GrupoDePestanas>
    </section>
  );
};

export default ClasificacionesDeLaCompeticion;
