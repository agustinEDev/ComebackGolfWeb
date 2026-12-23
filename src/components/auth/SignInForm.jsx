import { olvidaElAvisoDelCierre } from '../../utils/avisoTrasElCierre';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import customToast from '../../utils/toast';
import {
  validateEmail,
  checkRateLimit,
  resetRateLimit,
} from '../../utils/validation';
import { safeLog } from '../../utils/auth';
import { vueltaTrasEntrar } from '../../utils/vueltaTrasEntrar';
import { vuelvenLosAvisosDeCierre } from '../../utils/avisoDeCierreForzado';
import PasswordInput from '../ui/PasswordInput';
import GoogleSignInButton from '../ui/GoogleSignInButton';
import AppleSignInButton from '../ui/AppleSignInButton';
import { loginUseCase } from '../../composition';
import { useAuthContext } from '../../hooks/useAuthContext';
import {
  lanzaElRefrescoDeHandicap,
  apuntaElRefrescoAlEntrar,
} from '../../services/refrescoDeHandicap';
import { mensajeDelError } from '../../utils/mensajeDelError';
import { registraElFallo } from '../../utils/registraElFallo';
import { BOTON_PRINCIPAL } from './clasesDeAcceso';

// Ids de los avisos de registrarse y de entrar, con literales a propósito en
// las tres pantallas (SignInForm, Register e InviteLinkPage): un módulo
// compartido creaba un trozo más y su entrada en el arranque. Los tests de
// las tres fijan los mismos textos
const AVISO_BIENVENIDA = 'aviso-bienvenida';
const AVISO_VERIFICA_EL_CORREO = 'aviso-verifica-el-correo';

/**
 * El acceso con correo y contraseña, con Google debajo: el formulario entero y
 * lo que lleva detrás —validación, límite de intentos, sesión y a dónde se va
 * después—, para que lo compartan las pantallas que dan entrada.
 *
 * Vivía dentro de `Login.jsx` cuando esa era la única, y sale de ahí porque la
 * pantalla de arranque de la aplicación instalada pide lo mismo (FE #465). Un
 * segundo formulario copiado habría duplicado el límite de intentos y el
 * borrado de la contraseña al fallar, que son reglas de seguridad, y esas
 * divergen en silencio. Hoy solo lo usa `Login`: la portada de las apps lleva a
 * `/login` con «Entrar con correo», así que sigue habiendo un único formulario.
 *
 * No decide su marco: quien lo use pone alrededor la marca, el titular y la
 * salida que corresponda a su pantalla.
 */
const SignInForm = () => {
  const { t } = useTranslation(['auth', 'common']);
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser, updateCsrfToken } = useAuthContext();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  // Un intento con Apple en marcha (la hoja nativa de iOS): mientras, no se entra
  // por el formulario, o las dos sesiones se pisarían
  const [appleEnCurso, setAppleEnCurso] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = (datos) => {
    const newErrors = {};

    const emailValidation = validateEmail(datos.email);
    if (!emailValidation.isValid) {
      newErrors.email = t(
        emailValidation.messageKey,
        emailValidation.messageOptions,
      );
    }

    if (!datos.password) {
      newErrors.password = t('validation.passwordRequired');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (appleEnCurso) return;

    // Lo que hay en el formulario, no solo lo que llegó por `onChange`: el
    // gestor de contraseñas puede rellenarlo sin que React se entere, y el
    // primer envío salía con los campos vacíos (QA, FE #865-12)
    const enElFormulario = new FormData(e.currentTarget);
    const datos = {
      email: String(enElFormulario.get('email') ?? ''),
      password: String(enElFormulario.get('password') ?? ''),
    };
    setFormData(datos);

    if (!validateForm(datos)) {
      return;
    }

    const rateLimit = checkRateLimit('login', 5, 300000);
    if (!rateLimit.allowed) {
      customToast.error(
        t('errors.rateLimitSeconds', { seconds: rateLimit.remainingTime }),
        {
          duration: 5000,
        },
      );
      return;
    }

    setIsLoading(true);

    try {
      // v1.13.0: LoginUseCase now returns { user, csrfToken }
      const { user: authenticatedUser, csrfToken } = await loginUseCase.execute(
        datos.email,
        datos.password,
      );

      // Update auth context with user and CSRF token
      setUser(authenticatedUser);
      updateCsrfToken(csrfToken);

      // El hándicap ya no se refresca en el login, que esperaba a la RFEG antes
      // de contestar (BE #340). Se LANZA aquí y no se espera (FE #677):
      // aquí y no en el panel porque se vuelve a la página pedida, que no
      // siempre es el panel. El apunte queda por si no llega a contestar
      apuntaElRefrescoAlEntrar();
      lanzaElRefrescoDeHandicap({
        handicapDeAntes: authenticatedUser.handicap ?? null,
        // Si el refresco enciende o apaga el aviso de la ficha, se relee la sesión
        avisoDeAntes: authenticatedUser.rfegRecordPending === true,
      });

      resetRateLimit('login');
      customToast.success(
        t('login.welcomeMessage', { name: authenticatedUser.firstName }),
        { id: AVISO_BIENVENIDA },
      );

      if (!authenticatedUser.emailVerified) {
        safeLog('info', 'Email verification required');
        customToast.info(t('login.verifyEmailMessage'), {
          duration: 5000,
          id: AVISO_VERIFICA_EL_CORREO,
        });
      }

      // Se entró: acaba el silencio de un cierre de sesión anterior (C5), y el aviso
      // de un cierre forzado que /login no llegara a enseñar ya no vale
      vuelvenLosAvisosDeCierre();
      olvidaElAvisoDelCierre();
      navigate(
        vueltaTrasEntrar(location.state?.from, {
          cuenta: authenticatedUser.id,
        }),
        {
          replace: true,
        },
      );
    } catch (error) {
      registraElFallo('SignInForm.login-error', 'Login error:', error);

      // Limpiar el password por seguridad (OWASP A07 - Authentication Failures)
      setFormData((prev) => ({
        ...prev,
        password: '',
      }));

      // HTTP 423: bloqueada esta red para esta cuenta (BE #732). Se puede entrar desde
      // otra red o desde un dispositivo en el que ya se haya entrado
      if (error.code === 'LOGIN_LOCKED') {
        customToast.error(t('login.lockedFromThisNetwork'), {
          duration: 10000, // Longer duration for important security message
          icon: '🔒',
        });
      } else if (error.code === 'INVALID_CREDENTIALS') {
        // Correo o contraseña mal (401), en el idioma de la app
        customToast.error(t('login.error'), { duration: 5000 });
      } else if (error.errorCode === 'ACCOUNT_DEACTIVATED') {
        // Con su código, como la vuelta de Google: el texto, traducido (BE #750)
        customToast.error(t('google.accountDeactivated'), { duration: 10000 });
      } else {
        customToast.error(mensajeDelError(error, t('login.error')), {
          duration: 5000,
        });
      }
    } finally {
      // Tambien al entrar bien: el camino de exito no puede dar por hecho que
      // `navigate` desmonte el formulario. En `Login` hoy lo desmonta, pero este
      // componente esta hecho para montarse en otras pantallas, y en una que
      // siguiera en pie el boton se quedaria desactivado girando para siempre
      setIsLoading(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Email */}
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-semibold text-gray-700 mb-2"
          >
            {t('login.emailLabel')}
          </label>
          <input
            id="email"
            autoComplete="username"
            type="email"
            name="email"
            placeholder={t('login.emailPlaceholder')}
            value={formData.email}
            onChange={handleChange}
            className={`w-full px-4 py-3 rounded-lg border-2 transition-all duration-200 ${
              errors.email
                ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-200'
                : 'border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20'
            } outline-none text-gray-900 placeholder:text-gray-400`}
            disabled={isLoading}
          />
          {errors.email && (
            <motion.p
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-red-500 text-xs mt-2 flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              {errors.email}
            </motion.p>
          )}
        </div>

        {/* Password */}
        <div>
          <label
            htmlFor="password"
            className="block text-sm font-semibold text-gray-700 mb-2"
          >
            {t('login.passwordLabel')}
          </label>
          <PasswordInput
            name="password"
            value={formData.password}
            onChange={handleChange}
            placeholder={t('login.passwordPlaceholder')}
            error={!!errors.password}
            disabled={isLoading}
            label=""
            autoComplete="current-password"
            className={`w-full px-4 py-3 rounded-lg border-2 transition-all duration-200 ${
              errors.password
                ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-200'
                : 'border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20'
            } outline-none`}
          />
          {errors.password && (
            <motion.p
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-red-500 text-xs mt-2 flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              {errors.password}
            </motion.p>
          )}
          {/* Debajo del campo y en una línea: junto a la etiqueta no cabía en
              360 px, se partía en dos y se le pegaba (26 nov 2026) */}
          <div className="mt-2 flex justify-end">
            <Link
              to="/forgot-password"
              className="whitespace-nowrap text-xs font-medium text-primary hover:text-primary-600 transition-colors"
            >
              {t('login.forgotPassword')}
            </Link>
          </div>
        </div>

        {/* Submit Button */}
        <motion.button
          type="submit"
          disabled={isLoading || appleEnCurso}
          whileHover={{ scale: isLoading ? 1 : 1.02 }}
          whileTap={{ scale: isLoading ? 1 : 0.98 }}
          className={BOTON_PRINCIPAL}
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <svg
                className="animate-spin h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              {t('loading', { ns: 'common' })}
            </span>
          ) : (
            t('login.signInButton')
          )}
        </motion.button>
      </form>

      {/* Divider: dos rayas y el texto en medio, en vez de una raya tapada por
          una pastilla con el color del fondo. Aquella solo se veia bien sobre
          blanco, y este formulario esta hecho para montarse en pantallas
          distintas —era el unico punto que daba por supuesto su marco—. */}
      <div className="my-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-gray-200" />
        <span className="text-sm text-gray-500">{t('google.orDivider')}</span>
        <div className="h-px flex-1 bg-gray-200" />
      </div>

      {/* Apple encima de Google, del mismo tamaño (ADR-016). Sin Apple
          configurado, solo Google */}
      <div className="grid gap-3">
        <AppleSignInButton disabled={isLoading} onEnCurso={setAppleEnCurso} />
        <GoogleSignInButton flow="login" disabled={isLoading || appleEnCurso} />
      </div>

      {/* Register Link */}
      <div className="text-center mt-6">
        <p className="text-gray-600 text-sm">
          {t('login.noAccount')}{' '}
          <Link
            to="/register"
            className="font-semibold text-primary hover:text-primary-600 transition-colors"
          >
            {t('login.signUpLink')}
          </Link>
        </p>
      </div>
    </>
  );
};

export default SignInForm;
