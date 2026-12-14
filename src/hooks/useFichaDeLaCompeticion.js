import {
  useState,
  useEffect,
  useEffectEvent,
  useCallback,
  useRef,
} from 'react';
import customToast from '../utils/toast';
import { seEstaCerrandoLaSesion } from '../utils/cierreDeEstaCarga';
import {
  getCompetitionDetailUseCase,
  listEnrollmentsUseCase,
} from '../composition';
import { useLaMasNueva } from './useLaMasNueva';
import { mensajeDelError } from '../utils/mensajeDelError';
import { esNoEncontrada } from '../utils/noEncontrada';
import { registraElFallo } from '../utils/registraElFallo';

/**
 * La ficha de una competición y sus inscripciones, tal como las lee
 * `pages/CompetitionDetail`: la carga con la espera de pantalla completa y los
 * guardas de las relecturas (el id vigente y la lectura más nueva).
 */
export const useFichaDeLaCompeticion = ({ id, userId, t, navigate }) => {
  const [competition, setCompetition] = useState(null);
  const [enrollments, setEnrollments] = useState([]);
  const [isLoadingCompetition, setIsLoadingCompetition] = useState(true);
  // Si la lista de inscripciones no llegó, el modal no puede decir cuántos pierden
  // su plaza: «no hay nadie más» sería afirmar lo que no se ha comprobado
  const [inscripcionesSinCargar, setInscripcionesSinCargar] = useState(false);
  // Para releer los hándicaps sin pisar otra competición (FE #824, PR 5)
  const idActual = useRef(id);
  // Lecturas que pueden cruzarse (el sondeo, los botones de la tarjeta y la
  // ficha tras un cambio de estado): una vieja no pisa a otra más nueva
  const lecturasDeLaFicha = useLaMasNueva();
  const lecturasDeInscripciones = useLaMasNueva();
  useEffect(() => {
    idActual.current = id;
  }, [id]);
  // El traductor de ahora: una carga que empezó en un idioma y falla ya en
  // otro avisa en el de ahora (CodeRabbit, FE #1117). Por ref y no como
  // dependencia: cambiar de idioma no vuelve a pedir la ficha
  const traductor = useRef(t);
  useEffect(() => {
    traductor.current = t;
  }, [t]);

  // Por el id y no por el objeto: refrescar la sesión crea un `user` nuevo con el
  // mismo id, y la ficha se recargaba entera tras apuntarse (CodeRabbit, #720).
  // `sinEspera`: se relee sin tapar la ficha con la espera de pantalla completa.
  // Con ella, tras apuntarse o aceptar la página se quedaba en ~800 px de alto
  // mientras leía y, al volver, el iPhone la dejaba al final, en los campos
  // (pasada del iPhone, 22 nov)
  const loadCompetition = useCallback(
    async (opciones) => {
      const sinEspera = opciones?.sinEspera === true;
      if (!userId) return;

      // Con atrás y adelante entre dos fichas la página no se desmonta: la carga de
      // la anterior puede llegar después. Si ya no es la de la pantalla, ni pinta, ni
      // quita la espera de la nueva, ni manda a la lista (CodeRabbit, FE #1106)
      const deEsta = id;
      const sigueEnPantalla = () => deEsta === idActual.current;
      const turnoDeLaFicha = lecturasDeLaFicha.turno();
      const turnoDeLaLista = lecturasDeInscripciones.turno();

      if (!sinEspera) setIsLoadingCompetition(true);
      try {
        const data = await getCompetitionDetailUseCase.execute(deEsta);
        if (!sigueEnPantalla()) return;
        if (lecturasDeLaFicha.aplicar(turnoDeLaFicha)) setCompetition(data);

        // Load enrollments for all authenticated users (approved players visible to everyone)
        try {
          const enrollmentsData = await listEnrollmentsUseCase.execute(deEsta);
          if (
            sigueEnPantalla() &&
            lecturasDeInscripciones.aplicar(turnoDeLaLista)
          ) {
            setEnrollments(enrollmentsData);
            setInscripcionesSinCargar(false);
          }
        } catch {
          if (
            sigueEnPantalla() &&
            lecturasDeInscripciones.aplicar(turnoDeLaLista)
          ) {
            setEnrollments([]);
            setInscripcionesSinCargar(true);
          }
        }
      } catch (error) {
        if (!sigueEnPantalla()) return;
        registraElFallo(
          'useFichaDeLaCompeticion.error-loading-competition',
          'Error loading competition:',
          error,
        );
        // Falló porque se está cerrando la sesión: la redirección al login llega ya; ir a la
        // lista solo enseñaba otro fallo (A2, 8 nov 2026)
        if (seEstaCerrandoLaSesion()) return;
        // Un 404: no existe, o es un privado que ya no se puede ver (API 12
        // dic 2026). Dicho así, y no con el «not found» del servidor
        if (esNoEncontrada(error)) {
          customToast.error(traductor.current('detail.notFoundOrNoAccess'));
          // Sin dejarla en el historial: volver atrás daría otro 404
          navigate('/competitions', { replace: true });
          return;
        }
        customToast.error(
          mensajeDelError(
            error,
            traductor.current('detail.failedToLoadCompetition'),
          ),
        );
        navigate('/competitions');
      } finally {
        // La sin espera no la toca: quitarla aquí quitaría la de otra carga
        // que sigue en vuelo (revisión de la pasada del iPhone)
        if (sigueEnPantalla() && !sinEspera) setIsLoadingCompetition(false);
      }
    },
    [id, userId, navigate, lecturasDeLaFicha, lecturasDeInscripciones],
  );

  // Se pide al entrar y al cambiar de ficha o de usuario, no al cambiar de
  // idioma (el aviso de fallo lee el traductor de ahora por su ref)
  const cargarAlEntrar = useEffectEvent(() => {
    loadCompetition();
  });
  useEffect(() => {
    if (!userId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la carga enseña la espera de pantalla completa en cuanto empieza (también la llaman las acciones, que la necesitan al momento) y se relee al cambiar de ficha o de usuario; sacarla del efecto es reescribir la ficha (P4, tanda T4)
    cargarAlEntrar();
  }, [id, userId]);

  return {
    competition,
    setCompetition,
    enrollments,
    setEnrollments,
    isLoadingCompetition,
    inscripcionesSinCargar,
    loadCompetition,
    idActual,
    lecturasDeLaFicha,
    lecturasDeInscripciones,
  };
};
