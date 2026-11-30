import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { validatePasswordStrength } from '../../utils/validation';

/**
 * Indicador visual de la fortaleza de contraseña
 * Muestra una barra de progreso con 4 niveles de fortaleza
 * @param {string} password - La contraseña a evaluar
 */
const PasswordStrengthIndicator = ({ password }) => {
  const { t } = useTranslation('auth');
  if (!password) return null;

  const { score, feedback, feedbackOptions } =
    validatePasswordStrength(password);

  // Definir colores según el score
  const getColorClass = (level) => {
    if (level > score) return 'bg-linea';

    switch (score) {
      // Buena y muy fuerte, en éxito: las distinguen la etiqueta y las barras
      case 4:
      case 3:
        return 'bg-exito';
      case 2:
        return 'bg-aviso';
      default:
        return 'bg-error';
    }
  };

  const getTextColor = () => {
    switch (score) {
      case 4:
      case 3:
        return 'text-exito';
      case 2:
        return 'text-aviso';
      default:
        return 'text-error';
    }
  };

  // En el idioma de la app: antes iban en español fijo, y el consejo en inglés
  const getStrengthText = () => {
    switch (score) {
      case 4:
        return t('passwordStrength.veryStrong', { ns: 'auth' });
      case 3:
        return t('passwordStrength.strong', { ns: 'auth' });
      case 2:
        return t('passwordStrength.medium', { ns: 'auth' });
      default:
        return t('passwordStrength.weak', { ns: 'auth' });
    }
  };

  return (
    <div className="mt-2">
      {/* Barras de fortaleza */}
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((level) => (
          <motion.div
            key={level}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.3, delay: level * 0.05 }}
            className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${getColorClass(level)}`}
          />
        ))}
      </div>

      {/* Texto de fortaleza */}
      <div className="flex items-center justify-between mt-1.5">
        <p className={`text-xs font-medium ${getTextColor()}`}>
          {getStrengthText()}
        </p>

        {/* Feedback opcional */}
        {feedback && (
          <p className="text-xs text-tinta-suave">
            {t(feedback, { ns: 'auth', ...feedbackOptions })}
          </p>
        )}
      </div>
    </div>
  );
};

export default PasswordStrengthIndicator;
