import {
  CLASE_DE_LA_LISTA_DE_PESTANAS,
  claseDePestana,
} from '../ui/clasesDeComportamiento';
import { useState } from 'react';
import ModalShell, { CAJA_PROPIA } from '../ui/ModalShell';
import { motion } from 'framer-motion';
import { X, TrendingUp, AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import customToast from '../../utils/toast';
import FuenteRfeg from '../golf_course/FuenteRfeg';
import {
  GrupoDePestanas,
  ListaDePestanas,
  PanelDePestana,
} from '../ui/Pestanas';
import {
  updateRfegHandicapUseCase,
  updateManualHandicapUseCase,
} from '../../composition';
import CampoDeHandicap from '../ui/CampoDeHandicap';
import { formatoDeIndice } from '../../utils/formatoDeHandicap';
import FichasFederativas from './FichasFederativas';
import { esQueNoLeEncuentra } from '../../utils/rfegNoLeEncuentra';

/**
 * @param {number|null} [handicapActual] - El hándicap guardado cuando se abre.
 *   Con uno, el modal no dice que falta: dice cuál es y que hoy no se ha podido
 *   actualizar (FE #677). Antes decía «no tienes hándicap» en los dos casos.
 * @param {(() => void)|null} [onNoEncontrado] - La RFEG no le encuentra por su
 *   nombre: el servidor acaba de encender su aviso y quien abre relee el usuario.
 * @param {(() => void)|null} [alRevisarElNombre] - Sin fichas, a corregir el nombre.
 */
const HandicapRequestModal = ({
  isOpen,
  user,
  handicapActual = null,
  onClose,
  onSaved,
  onNoEncontrado = null,
  alRevisarElNombre = null,
}) => {
  if (!isOpen) return null;
  return (
    <HandicapRequestModalContent
      user={user}
      handicapActual={handicapActual}
      onClose={onClose}
      onSaved={onSaved}
      onNoEncontrado={onNoEncontrado}
      alRevisarElNombre={alRevisarElNombre}
    />
  );
};

const HandicapRequestModalContent = ({
  user,
  handicapActual,
  onClose,
  onSaved,
  onNoEncontrado,
  alRevisarElNombre,
}) => {
  const { t } = useTranslation('profile');

  const isSpanish = user?.country_code === 'ES';
  const [activeTab, setActiveTab] = useState(isSpanish ? 'rfeg' : 'manual');
  const [manualValue, setManualValue] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // La RFEG no le encuentra por su nombre: en vez del botón, las fichas que
  // pueden ser la suya, sin cerrar el modal (caso 16, 23 dic 2026)
  const [verFichas, setVerFichas] = useState(false);

  const handleDismiss = () => {
    onClose();
  };

  const handleRfegFetch = async () => {
    setIsSubmitting(true);
    try {
      await updateRfegHandicapUseCase.execute({ userId: user.id });
      customToast.success(t('toasts.handicapUpdatedRFEG'));
      onSaved();
    } catch (error) {
      if (esQueNoLeEncuentra(error) && !user?.rfeg_licence) {
        setVerFichas(true);
        onNoEncontrado?.();
      } else {
        customToast.error(t('toasts.failedToUpdateHandicapRFEG'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSave = async (e) => {
    e.preventDefault();
    const parsed = parseFloat(manualValue);
    if (isNaN(parsed) || parsed < -10 || parsed > 54) {
      customToast.error(t('edit.handicap.manualHelp'));
      return;
    }
    setIsSubmitting(true);
    try {
      await updateManualHandicapUseCase.execute({
        userId: user.id,
        handicap: parsed,
      });
      customToast.success(t('toasts.handicapUpdated'));
      onSaved();
    } catch {
      customToast.error(t('toasts.failedToUpdateHandicap'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen
      onClose={handleDismiss}
      labelledBy="pedir-handicap-titulo"
      closeOnEscape={!isSubmitting}
      busy={isSubmitting}
      // Con las fichas dentro puede no caber en un móvil pequeño: el fondo se
      // desplaza, o las de abajo no se alcanzarían (CodeRabbit)
      scrollableBackdrop={verFichas}
      boxClassName={CAJA_PROPIA}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-fondo rounded-tarjeta max-w-md w-full"
      >
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-linea">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-aviso" />
            <h2
              id="pedir-handicap-titulo"
              className="text-xl font-bold text-tinta"
            >
              {t('handicapModal.title')}
            </h2>
          </div>
          <button
            onClick={handleDismiss}
            className="p-2 text-tinta-suave rounded-lg transition-colors"
            aria-label={t('handicapModal.dismiss')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3 p-3 bg-aviso-suave rounded-lg border border-aviso">
            <AlertCircle className="w-5 h-5 text-aviso mt-0.5 shrink-0" />
            <p className="text-sm text-aviso">
              {handicapActual == null
                ? t('handicapModal.subtitle')
                : t('handicapModal.subtitleStale', {
                    handicap: formatoDeIndice(handicapActual),
                  })}
            </p>
          </div>

          {/* Tabs — solo si el usuario es español; si no, el manual sin más */}
          <GrupoDePestanas
            actual={isSpanish ? activeTab : 'manual'}
            onElegir={setActiveTab}
            sinPestanas={!isSpanish}
          >
            {isSpanish && (
              <ListaDePestanas
                etiqueta={t('handicapModal.tabsLabel')}
                className={CLASE_DE_LA_LISTA_DE_PESTANAS}
                pestanas={[
                  { id: 'rfeg', contenido: t('handicapModal.rfegTab') },
                  { id: 'manual', contenido: t('handicapModal.manualTab') },
                ]}
                claseDePestana={(abierta) =>
                  `px-4 py-2 ${claseDePestana(abierta)}`
                }
              />
            )}

            {/* RFEG tab */}
            {/* Con las fichas a la vista sigue montado al pasar a «Manual»: volver
                no repite la consulta a la RFEG, que tiene tope por hora */}
            <PanelDePestana
              id="rfeg"
              className="space-y-4"
              montadoSiempre={verFichas}
            >
              {verFichas ? (
                <FichasFederativas
                  onConfirmada={onSaved}
                  alRevisarElNombre={alRevisarElNombre}
                />
              ) : (
                <>
                  <p className="text-sm text-tinta-suave">
                    {t('edit.handicap.rfegHelp')}
                  </p>
                  <button
                    onClick={handleRfegFetch}
                    disabled={isSubmitting}
                    className="w-full py-2.5 bg-contraste text-sobre-contraste rounded-boton font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {isSubmitting
                      ? t('edit.handicap.updatingFromRFEG')
                      : t('handicapModal.fetchRfeg')}
                  </button>
                  {/* De dónde sale el hándicap que se trae (auditoría legal, F4) */}
                  <FuenteRfeg variante="handicap" />
                </>
              )}
            </PanelDePestana>

            {/* Manual tab */}
            <PanelDePestana
              id="manual"
              como="form"
              onSubmit={handleManualSave}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="handicap-a-mano"
                  className="block text-sm font-medium text-tinta mb-1"
                >
                  {t('edit.handicap.manual')}
                </label>
                <CampoDeHandicap
                  id="handicap-a-mano"
                  value={manualValue}
                  onChange={setManualValue}
                  placeholder={t('edit.handicap.manualPlaceholder')}
                  className="bg-fondo w-full px-3 py-2 border border-borde rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-tinta focus:border-tinta"
                  required
                />
                <p className="text-xs text-tinta-suave mt-1">
                  {t('edit.handicap.manualHelp')}
                </p>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 bg-contraste text-sobre-contraste rounded-boton font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting
                  ? t('edit.handicap.updating')
                  : t('edit.handicap.updateManually')}
              </button>
            </PanelDePestana>
          </GrupoDePestanas>
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 pb-6">
          <button
            onClick={handleDismiss}
            className="text-sm text-tinta-suave hover:text-tinta transition-colors"
          >
            {t('handicapModal.dismiss')}
          </button>
        </div>
      </motion.div>
    </ModalShell>
  );
};

export default HandicapRequestModal;
