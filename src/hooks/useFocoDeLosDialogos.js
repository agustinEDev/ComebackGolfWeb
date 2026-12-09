import { useEffect, useRef } from 'react';

/**
 * El foco y la tecla Escape de los tres avisos de la anotación de partida
 * rápida (`QuickMatchScoringPage`): terminar, cancelar y el desacuerdo. Da las
 * referencias de los tres y la de las pestañas, adonde vuelve el foco si el
 * botón que abrió el aviso ya no existe.
 *
 * Dos efectos, en este orden: el foco y la tecla.
 */
export const useFocoDeLosDialogos = ({
  showFinishConfirm,
  showCancelConfirm,
  hayDiscrepancia,
  isSubmitting,
  setFinishFailedKey,
  setCancelFailedKey,
  setShowFinishConfirm,
  setShowCancelConfirm,
  reabrirVisible = false,
  reabrirAbierto = false,
}) => {
  const cancelDialogRef = useRef(null);
  const finishDialogRef = useRef(null);
  const discrepanciaDialogRef = useRef(null);
  const focoPrevioRef = useRef(null);
  // Si hay un aviso abierto, aparte de qué foco se guardó: en Safari tocar un
  // botón no lo enfoca, no se guarda nada, y al cerrar hay que ir igualmente
  // a las pestañas (CodeRabbit, FE #1108)
  const habiaAvisoRef = useRef(false);
  const tabsRef = useRef(null);

  useEffect(() => {
    // El foco entra en el aviso al abrirse. Sin esto se queda en el boton de
    // debajo del velo: el tabulador pasea por la pagina de detras y un lector
    // de pantalla no llega a leer ni la advertencia ni el fallo. El
    // atrapamiento completo del foco es otra cosa, y va en #389.
    if (showCancelConfirm || showFinishConfirm || hayDiscrepancia) {
      // `body` no cuenta como foco previo: en Safari tocar un boton no lo
      // enfoca, y guardarlo hacia que al cerrar se «restaurara» a body —que no
      // hace nada— y el respaldo de las pestanas no se usara jamas.
      // Solo al abrirse el primero: si se reescribiera al abrirse otro, lo
      // guardado seria el contenedor del aviso anterior, que al cerrarse ya no
      // esta en la pagina, y el foco caeria en las pestanas
      if (!habiaAvisoRef.current) {
        habiaAvisoRef.current = true;
        const activo = document.activeElement;
        focoPrevioRef.current =
          activo && activo !== document.body ? activo : null;
      }
      const cual = showCancelConfirm
        ? cancelDialogRef
        : showFinishConfirm
          ? finishDialogRef
          : discrepanciaDialogRef;
      cual.current?.focus();
      return;
    }
    // Y al cerrarse vuelve donde estaba: el contenedor enfocado se desmonta y
    // el foco caeria al principio de la pagina, dejando tirado a quien navega
    // con teclado o lector de pantalla. Si el boton que lo abrio ya no existe
    // —al cancelar de verdad, desaparece— el foco va a la pestana abierta,
    // que sigue ahi (a ella y no a la barra: la barra no es enfocable en el
    // patron de pestanas, y desde ella las flechas no hacian nada).
    // Si no ha habido ningun aviso abierto —esto corre tambien al montar la
    // pagina— aqui no hay nada que devolver: tocarlo movia el foco a las
    // pestanas en cada carga.
    if (!habiaAvisoRef.current) return;
    habiaAvisoRef.current = false;
    const previo = focoPrevioRef.current;
    focoPrevioRef.current = null;
    if (previo?.isConnected) {
      previo.focus?.();
      return;
    }
    tabsRef.current
      ?.querySelector('[role="tab"][aria-selected="true"]')
      ?.focus();
  }, [showFinishConfirm, showCancelConfirm, hayDiscrepancia]);

  // Reabrir (web #146): su botón se va cuando la partida pasa a en juego, que
  // puede ser al cerrarse el aviso, después (se cerró con la petición en
  // vuelo) o con la recarga de un doble toque. Si con él se fue el foco —cae
  // al cuerpo—, va a la pestaña abierta, como al cerrar terminar o cancelar.
  // Si el foco está en otra cosa, no se toca. Corre detrás de la limpieza del
  // aviso, que es hijo de la página
  const reabrirAntesRef = useRef({
    visible: reabrirVisible,
    abierto: reabrirAbierto,
  });
  useEffect(() => {
    const antes = reabrirAntesRef.current;
    reabrirAntesRef.current = {
      visible: reabrirVisible,
      abierto: reabrirAbierto,
    };
    if (!(antes.visible || antes.abierto) || reabrirVisible || reabrirAbierto)
      return;
    const activo = document.activeElement;
    if (activo && activo !== document.body) return;
    tabsRef.current
      ?.querySelector('[role="tab"][aria-selected="true"]')
      ?.focus();
  }, [reabrirVisible, reabrirAbierto]);

  useEffect(() => {
    if (!showFinishConfirm && !showCancelConfirm) return;
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape' || isSubmitting) return;
      // Tambien el aviso de fallo: si no, el dialogo se volvia a abrir la
      // proxima vez con el error de la vez anterior ya puesto.
      setFinishFailedKey(null);
      setCancelFailedKey(null);
      setShowFinishConfirm(false);
      setShowCancelConfirm(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
    // Los `set` son de la página y no cambian nunca
  }, [
    showFinishConfirm,
    showCancelConfirm,
    isSubmitting,
    setFinishFailedKey,
    setCancelFailedKey,
    setShowFinishConfirm,
    setShowCancelConfirm,
  ]);

  return { cancelDialogRef, finishDialogRef, discrepanciaDialogRef, tabsRef };
};
