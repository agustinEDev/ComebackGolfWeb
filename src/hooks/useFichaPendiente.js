import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import customToast from '../utils/toast';
import { registraElFallo } from '../utils/registraElFallo';
import { declareNotFederatedUseCase } from '../composition';
import { corrigeLaFichaEnLaSesion } from '../services/sesionCompartida';

/**
 * El aviso «Confirma tu ficha federativa» de Inicio (23 dic 2026): si está
 * pendiente, el diálogo de «¿Eres tú?», que lleva dentro «No estoy federado».
 *
 * Lo pendiente lo dice el usuario que confirma el servidor. Sin confirmar (sin
 * red) no se sabe: `null`, y la tarjeta enseña lo último que recordaba.
 *
 * @param {Object} opciones
 * @param {Object|null} opciones.user - El usuario de la sesión (DTO)
 * @param {boolean} opciones.sinConfirmar
 * @param {() => Promise<unknown>} opciones.refetchUser
 */
export const useFichaPendiente = ({ user, sinConfirmar, refetchUser }) => {
  const { t } = useTranslation('dashboard');
  const [abierta, setAbierta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
    };
  }, []);

  /** @type {boolean|null} */
  // Sin el campo tampoco se sabe: la copia del dispositivo no lo guarda, y sin
  // red la sesión pasa por confirmada al segundo reintento fallido. Darlo por
  // «no» quitaba la fila a los pocos segundos de abrir sin cobertura y lo
  // dejaba guardado así (prueba en el navegador, 23 dic 2026)
  const pendiente =
    !user || sinConfirmar || typeof user.rfeg_record_pending !== 'boolean'
      ? null
      : user.rfeg_record_pending;

  const abre = useCallback(() => setAbierta(true), []);
  const cierra = useCallback(() => setAbierta(false), []);

  const alConfirmar = useCallback(async () => {
    setAbierta(false);
    await refetchUser();
  }, [refetchUser]);

  const noEstoyFederado = useCallback(async () => {
    if (enviando) return;
    setEnviando(true);
    try {
      // Ya en la sesión: si la relectura falla, la fila no se queda en Inicio
      corrigeLaFichaEnLaSesion(await declareNotFederatedUseCase.execute());
      // Se dice dentro del diálogo de «¿Eres tú?»: dicho, se cierra
      if (montada.current) setAbierta(false);
      await refetchUser();
    } catch (error) {
      registraElFallo(
        'useFichaPendiente.declaring-not-federated',
        'Error declaring not federated:',
        error,
      );
      customToast.error(t('pendingActions.notFederatedFailed'));
    } finally {
      if (montada.current) setEnviando(false);
    }
  }, [enviando, refetchUser, t]);

  return {
    pendiente,
    abierta,
    abre,
    cierra,
    alConfirmar,
    noEstoyFederado,
    enviando,
  };
};
