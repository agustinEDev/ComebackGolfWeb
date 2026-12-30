import {
  CLASE_DE_LA_LISTA_DE_PESTANAS,
  claseDePestana,
} from '../ui/clasesDeComportamiento';
import LeaderboardView from './LeaderboardView';
import ScorecardTable from './ScorecardTable';
import TuVueltaDeLaTarjeta from './TuVueltaDeLaTarjeta';
import { tarjetasDelPartido } from '../../domain/services/cuandoSeComparte';
import {
  GrupoDePestanas,
  ListaDePestanas,
  PanelDePestana,
} from '../ui/Pestanas';

/**
 * Las tres pestañas de la anotación de competición (`ScoringPage`): «Anotar»
 * —lo que llega en `children`—, la tarjeta y la clasificación. Sin estado ni
 * efectos: la pestaña abierta y la clasificación las lleva la página.
 */
const PestanasDelPartido = ({
  t,
  tabs,
  activeTab,
  onElegir,
  scoringView,
  scoresVisibles,
  currentUserId,
  retirados,
  leaderboard,
  alAbrirUnPartido = null,
  children,
}) => (
  <GrupoDePestanas actual={activeTab} onElegir={onElegir}>
    <ListaDePestanas
      etiqueta={t('tabsLabel')}
      className={`${CLASE_DE_LA_LISTA_DE_PESTANAS} mb-4`}
      data-testid="scoring-tabs"
      pestanas={tabs.map((tab) => ({
        id: tab,
        contenido: t(`tabs.${tab}`),
        testId: `tab-${tab}`,
      }))}
      claseDePestana={(abierta) => `flex-1 py-2 ${claseDePestana(abierta)}`}
    />

    {/* Tab: Input */}
    <PanelDePestana id="input" className="space-y-4">
      {children}
    </PanelDePestana>

    {/* Tab: Scorecard */}
    <PanelDePestana
      id="scorecard"
      enfocable
      className="rounded-xl py-2 space-y-4"
    >
      {/* «Tu vuelta» de esta ronda, con los golpes que se ven (8 dic 2026) */}
      <TuVueltaDeLaTarjeta
        scoringView={scoringView}
        scores={scoresVisibles}
        userId={currentUserId}
      />
      <ScorecardTable
        holes={scoringView?.holes}
        scores={scoresVisibles}
        players={scoringView?.players}
        currentUserId={currentUserId}
        teamAName={scoringView?.teamAName}
        teamBName={scoringView?.teamBName}
        matchFormat={scoringView?.matchFormat}
        retirados={retirados}
        // Compartir la tarjeta de cada uno con algún hoyo validado, en su
        // cabecera; en foursomes, una por pareja (ADR-069)
        compartir={{
          scope: 'RYDER_MATCH',
          targetId: scoringView?.matchId,
          jugadores: tarjetasDelPartido(
            scoringView?.players,
            scoringView?.scores,
            scoringView?.matchFormat,
          ),
        }}
      />
    </PanelDePestana>

    {/* Tab: Leaderboard (abrirla la pide: el efecto de la página) */}
    <PanelDePestana id="leaderboard" enfocable className="rounded-xl py-2">
      {/* Los demás partidos abren su tarjeta; el que se anota ya la tiene al lado */}
      <LeaderboardView
        leaderboard={leaderboard}
        conCompartir
        competitionId={scoringView?.competitionId ?? null}
        estePartido={scoringView?.matchId ?? null}
        alAbrir={alAbrirUnPartido}
      />
    </PanelDePestana>
  </GrupoDePestanas>
);

export default PestanasDelPartido;
