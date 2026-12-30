import { PanelDePestana } from '../ui/Pestanas';
import ClasificacionDeLaFranja from './ClasificacionDeLaFranja';
import TarjetasDeLaPartida from './TarjetasDeLaPartida';
import TuVueltaDeLaTarjeta from './TuVueltaDeLaTarjeta';

/**
 * Las pestañas de consulta de la anotación de una partida de stroke play
 * (`GroupScoringPage`): la clasificación de la franja y las tarjetas, con las
 * herramientas del organizador. Van dentro de su `GrupoDePestanas`.
 */
const ConsultaDeLaPartida = ({
  scoringView,
  scoresVisibles,
  userId,
  organiza,
  activa,
  onCambio,
  competitionId = null,
  alAbrirUnaTarjeta = null,
}) => (
  <>
    {/* Montada siempre: se pide al abrir su pestaña y deja de releerse al cerrarla */}
    <PanelDePestana
      id="standings"
      montadoSiempre
      enfocable
      className="rounded-xl py-2"
    >
      <ClasificacionDeLaFranja
        roundId={scoringView.strokePlay.roundId}
        userId={userId}
        activa={activa === 'standings'}
        competitionId={competitionId}
        estaPartida={scoringView.matchId}
        alAbrir={alAbrirUnaTarjeta}
      />
    </PanelDePestana>

    <PanelDePestana id="cards" className="rounded-xl py-2">
      {/* «Tu vuelta» de esta ronda (8 dic 2026), encima de las tarjetas */}
      <TuVueltaDeLaTarjeta
        scoringView={scoringView}
        scores={scoresVisibles}
        userId={userId}
      />
      <TarjetasDeLaPartida
        scoringView={scoringView}
        userId={userId}
        organiza={organiza}
        onCambio={onCambio}
      />
    </PanelDePestana>
  </>
);

export default ConsultaDeLaPartida;
