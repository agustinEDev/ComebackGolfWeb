import { useMemo } from 'react';
import {
  cancelQuickMatchUseCase,
  completeQuickMatchUseCase,
  reopenQuickMatchUseCase,
} from '../composition';
import { conElEstadoDe } from '../utils/colaDePartidaRapida';
import { loQueSeSupo, recuerda } from '../services/loUltimoConocido';

// Terminar, cancelar y reabrir (web #146) hacen lo mismo con distinto caso de
// uso: reabrir es el gemelo de terminar en sentido contrario, y por eso va por
// aquí y no por un camino propio. Las tres piden creador, y cada acción
// devuelve tal cual la promesa de aquí: ni una espera de más entre la acción y
// quien la pidió.
//
// Del DTO que devuelve la accion se toma SOLO el estado: es el DTO base
// —sin `holeScores`, `standing` ni `participantStrokes`—, y aplicarlo
// entero borraba la tarjeta y recalculaba el neto con cero golpes, es
// decir numeros equivocados, no huecos. Se aplica igualmente y no se
// espera al refetch porque si este falla —se cae la red justo despues
// del POST— la pantalla seguiria creyendo la partida viva, editable y
// anotando contra 409 en bucle.
const cierraCon = async (
  casoDeUso,
  {
    quickMatchId,
    isCreator,
    idVigenteRef,
    marcaEscritura,
    fetchQuickMatch,
    setQuickMatch,
    setSaveError,
    setIsSubmitting,
  },
) => {
  if (!quickMatchId || !isCreator) return { ok: false };

  setIsSubmitting(true);
  try {
    const actualizada = await casoDeUso.execute(quickMatchId);
    // Si mientras tanto la pantalla pasó a otra partida —la ruta no lleva
    // `key`—, lo cerrado es la anterior y aquí no queda nada que tocar: marcar
    // haría vieja la carga en camino de la nueva, que se quedaba esperando, y
    // con su vista todavía a `null` se pintaba encima la partida anterior
    if (quickMatchId !== idVigenteRef.current) return { ok: true };
    // Invalida cualquier sondeo en vuelo: su foto es anterior al cierre
    marcaEscritura();
    if (actualizada) {
      setQuickMatch((previa) => conElEstadoDe(previa, actualizada));
      // Y la copia del móvil, que solo se reescribía con la recarga: si esta
      // no llega, un arranque en frío sin cobertura pintaba la partida como
      // antes —terminada y de solo lectura tras reabrirla, en juego tras
      // terminarla— (web #146). Con su tarjeta: de la respuesta, solo el estado
      const sabido = loQueSeSupo(quickMatchId);
      if (sabido) {
        recuerda(quickMatchId, {
          partida: conElEstadoDe(sabido.partida, actualizada),
          campo: sabido.campo ?? null,
        });
      }
    }
    setSaveError(null);
    await fetchQuickMatch();
    return { ok: true };
  } catch (err) {
    // El error NO va a `saveError`: ese banner lo traduce el mapa de errores
    // de anotar —«no se ha podido guardar el resultado»— y se queda pegado
    // hasta el siguiente guardado bueno. Se devuelve para que el dialogo
    // distinga un 409 —ya estaba cerrada— de quedarse sin cobertura.
    return { ok: false, error: err };
  } finally {
    setIsSubmitting(false);
  }
};

/**
 * Terminar, cancelar y reabrir la partida rápida, de `useQuickMatchScoring`.
 * Sin efectos ni estado propio.
 */
export const useCierreDePartidaRapida = ({
  quickMatchId,
  isCreator,
  idVigenteRef,
  marcaEscritura,
  fetchQuickMatch,
  setQuickMatch,
  setSaveError,
  setIsSubmitting,
}) =>
  // Las tres, con los mismos datos y las mismas dependencias: el backend exige
  // creador para todas (`NotQuickMatchCreatorError`), así que viven juntas.
  // Una sola memoria en vez de tres `useCallback` copiados: cambian a la vez
  useMemo(() => {
    const datos = {
      quickMatchId,
      isCreator,
      idVigenteRef,
      marcaEscritura,
      fetchQuickMatch,
      setQuickMatch,
      setSaveError,
      setIsSubmitting,
    };
    return {
      completeMatch: () => cierraCon(completeQuickMatchUseCase, datos),
      cancelMatch: () => cierraCon(cancelQuickMatchUseCase, datos),
      // Reabrir (web #146): la respuesta trae el estado en juego y
      // `canCancel` en falso, y la recarga trae la tarjeta entera
      reopenMatch: () => cierraCon(reopenQuickMatchUseCase, datos),
    };
  }, [
    quickMatchId,
    isCreator,
    idVigenteRef,
    marcaEscritura,
    fetchQuickMatch,
    setQuickMatch,
    setSaveError,
    setIsSubmitting,
  ]);
