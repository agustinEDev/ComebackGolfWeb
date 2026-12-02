import { useState } from 'react';
import ModalShell, { CAJA_PROPIA } from '../ui/ModalShell';
import { motion } from 'framer-motion';
import { X, Loader } from 'lucide-react';
import CampoDeHandicap from '../ui/CampoDeHandicap';
import { useTranslation } from 'react-i18next';
import { mensajeDelError } from '../../utils/mensajeDelError';
import { CUENTA_ELIMINADA } from '../../utils/erroresDeBorrarYDenunciar';
import { AL_PULSAR_BOTON, PRINCIPAL, SECUNDARIO } from '../ui/clasesDeBoton';

/**
 * EditUserModal Component
 * Form modal to edit a user's profile fields and admin flag from the admin panel.
 */
const EditUserModal = ({ user, onSubmit, onCancel }) => {
  const { t } = useTranslation('admin');
  const [formData, setFormData] = useState({
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    email: user.email || '',
    handicap: user.handicap ?? '',
    isAdmin: user.isAdmin ?? false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field) => (e) => {
    const value = field === 'isAdmin' ? e.target.checked : e.target.value;
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSaving(true);
    try {
      await onSubmit({
        ...formData,
        handicap:
          formData.handicap === '' ? undefined : Number(formData.handicap),
      });
    } catch (err) {
      // El correo de otra cuenta, en el idioma de la app: el texto del backend es inglés
      // Y una cuenta ya eliminada («Jugador eliminado») no se edita (2 dic 2026)
      setError(
        err?.errorCode === 'EMAIL_ALREADY_IN_USE'
          ? t('editModal.emailAlreadyInUse')
          : err?.errorCode === CUENTA_ELIMINADA
            ? t('users.alreadyDeleted')
            : mensajeDelError(err, t('editModal.error')),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalShell
      isOpen
      onClose={onCancel}
      labelledBy="admin-editar-usuario-titulo"
      closeOnEscape={!isSaving}
      busy={isSaving}
      boxClassName={CAJA_PROPIA}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between p-6 border-b border-gray-200">
          <div>
            <h2
              id="admin-editar-usuario-titulo"
              className="text-xl font-bold text-gray-900"
            >
              {t('editModal.title')}
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              {t('editModal.subtitle')}
            </p>
          </div>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600"
            aria-label={t('editModal.cancel')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-error-suave text-error text-sm rounded-lg p-3">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-user-first-name"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                {t('editModal.firstName')}
              </label>
              <input
                id="edit-user-first-name"
                type="text"
                value={formData.firstName}
                onChange={handleChange('firstName')}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-user-last-name"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                {t('editModal.lastName')}
              </label>
              <input
                id="edit-user-last-name"
                type="text"
                value={formData.lastName}
                onChange={handleChange('lastName')}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-user-email"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              {t('editModal.email')}
            </label>
            <input
              id="edit-user-email"
              type="email"
              value={formData.email}
              onChange={handleChange('email')}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
            />
            {/* El cambio de correo queda pendiente hasta que el usuario lo confirma
                desde esa dirección (BE #753) */}
            {user.pendingEmail && (
              <p className="mt-1 text-xs text-aviso break-all">
                {t('editModal.pendingEmail', { email: user.pendingEmail })}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="edit-user-handicap"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              {t('editModal.handicap')}
            </label>
            <CampoDeHandicap
              id="edit-user-handicap"
              value={formData.handicap}
              onChange={(valor) =>
                setFormData((prev) => ({ ...prev, handicap: valor }))
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
            />
          </div>

          <label className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isAdmin}
              onChange={handleChange('isAdmin')}
              className="mt-0.5 w-4 h-4 accent-primary-600"
            />
            <span>
              <span className="block text-sm font-medium text-gray-900">
                {t('editModal.isAdmin')}
              </span>
              <span className="block text-xs text-gray-500">
                {t('editModal.isAdminHint')}
              </span>
            </span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              className={`px-4 py-2 text-sm ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
            >
              {t('editModal.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className={`flex items-center gap-2 px-5 py-2 text-sm ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
            >
              {isSaving && <Loader className="w-4 h-4 animate-spin" />}
              {isSaving ? t('editModal.saving') : t('editModal.save')}
            </button>
          </div>
        </form>
      </motion.div>
    </ModalShell>
  );
};

export default EditUserModal;
