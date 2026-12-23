import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import customToast from '../utils/toast';
import { registraElFallo } from '../utils/registraElFallo';
import { unlinkRfegRecordUseCase } from '../composition';
import { corrigeLaFichaEnLaSesion } from '../services/sesionCompartida';
import { quitaRecordatorioDeHandicap } from '../services/refrescoDeHandicapApuntes';

/**
 * La ficha de la RFEG en el perfil (23 dic 2026): abrir y cerrar «¿Eres tú?» y
 * «No soy yo». Tras cada cambio se relee el usuario, que es quien dice si hay ficha.
 *
 * @param {Object} opciones
 * @param {() => Promise<unknown>} opciones.refetchUser
 */
export const useFichaFederativa = ({ refetchUser }) => {
  const { t } = useTranslation('profile');
  const [abierta, setAbierta] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
    };
  }, []);

  const abre = useCallback(() => setAbierta(true), []);
  const cierra = useCallback(() => setAbierta(false), []);

  const alConfirmar = useCallback(async () => {
    setAbierta(false);
    // Con la ficha llega su hándicap: el «Ahora no» de Inicio ya no pinta nada
    quitaRecordatorioDeHandicap();
    await refetchUser();
  }, [refetchUser]);

  const noSoyYo = useCallback(async () => {
    setQuitando(true);
    try {
      // Ya en la sesión: si la relectura falla, la licencia no sigue a la vista
      corrigeLaFichaEnLaSesion(await unlinkRfegRecordUseCase.execute());
      await refetchUser();
      customToast.success(t('rfegRecord.removed'));
    } catch (error) {
      registraElFallo(
        'useFichaFederativa.unlinking-the-rfeg-record',
        'Error unlinking the RFEG record:',
        error,
      );
      customToast.error(t('rfegRecord.removeFailed'));
    } finally {
      if (montada.current) setQuitando(false);
    }
  }, [refetchUser, t]);

  return { abierta, abre, cierra, alConfirmar, noSoyYo, quitando };
};
