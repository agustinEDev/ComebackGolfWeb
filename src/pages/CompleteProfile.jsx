import { AL_PASAR } from '../components/ui/clasesDeComportamiento';
import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import { useLogout } from '../hooks/useLogout';
import {
  updateUserProfileUseCase,
  updateManualHandicapUseCase,
  fetchCountriesUseCase,
  acceptTermsUseCase,
} from '../composition';
import customToast from '../utils/toast';
import CountryAutocomplete from '../components/ui/CountryAutocomplete';
import AceptacionDeTerminos from '../components/auth/AceptacionDeTerminos';
import {
  anotaLaSesion,
  corrigeElNombreEnLaSesion,
} from '../services/sesionCompartida';
import { debeAceptarLosTerminos } from '../domain/services/aceptacionDeTerminos';
import CampoDeHandicap from '../components/ui/CampoDeHandicap';
import { olvidaLaMarcaDeTerminos } from '../utils/terminosPendientes';
import { mensajeDelError } from '../utils/mensajeDelError';
import { registraElFallo } from '../utils/registraElFallo';
import { Gender } from '../domain/value_objects/Gender';
import { validateName } from '../utils/validation';
import { rutaDeVuelta } from '../utils/auth';
import { rutaDeLaEntradaPorEnlace } from '../utils/entradaPorEnlace';
import { faltaElNombre as faltaElNombreDeLaCuenta } from '../domain/services/nombreDeLaCuenta';
import {
  BOTON_PRINCIPAL,
  TARJETA_DE_ACCESO,
} from '../components/auth/clasesDeAcceso';

const CompleteProfile = () => {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refetch: refetchUser } = useAuth();
  const { logout } = useLogout();

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    countryCode: '',
    gender: '',
    handicap: '',
  });
  const [nameErrors, setNameErrors] = useState({});

  // Lo que ya tenga la cuenta, en los campos (Apple pudo dar solo uno de los
  // dos): una vez por cuenta, en cuanto llega la sesión, sin pisar lo escrito.
  // Al pintar y no en un efecto: es como React pide ajustar un estado a otro
  const [rellenadoPara, setRellenadoPara] = useState(null);
  if (user?.id != null && rellenadoPara !== user.id) {
    setRellenadoPara(user.id);
    setFormData((prev) => ({
      ...prev,
      firstName: prev.firstName || (user.first_name ?? '').trim(),
      lastName: prev.lastName || (user.last_name ?? '').trim(),
    }));
  }

  // Apple solo da el nombre la primera vez, y a veces ni eso (ADR-016): sin él,
  // aquí se pide antes que nada, y es obligatorio. Lo dice la vuelta de Apple
  // (`faltaElNombre`) o la propia cuenta, que lo recuerda al recargar
  const vieneDeApple = location.state?.faltaElNombre === true;
  const faltaElNombre = vieneDeApple || faltaElNombreDeLaCuenta(user);
  // Tras entrar con Apple la sesión aún se está confirmando: sin la cuenta no se
  // puede guardar el nombre, y sin guardarlo no se sale de aquí
  const esperandoLaSesion = faltaElNombre && !user;
  // A dónde seguir al acabar: la página de la que venía (la guardia de la cuenta
  // sin nombre, o la vuelta de Apple), el enlace de invitación que se abrió sin
  // sesión antes de darse de alta (W7, ADR-066) o el panel
  const destino = location.state?.from
    ? rutaDeVuelta(location.state.from)
    : (rutaDeLaEntradaPorEnlace() ?? '/dashboard');
  const [countries, setCountries] = useState([]);
  const [isLoadingCountries, setIsLoadingCountries] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  // Los usuarios nuevos de Google que entran desde /login o /start no han
  // pasado por el registro: aquí aceptan los Términos y declaran la edad
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState('');
  const [acceptError, setAcceptError] = useState('');

  // Load countries on mount
  useEffect(() => {
    const loadCountries = async () => {
      try {
        setIsLoadingCountries(true);
        const countriesData = await fetchCountriesUseCase.execute();
        setCountries(countriesData || []);
      } catch (error) {
        registraElFallo(
          'CompleteProfile.error-loading-countries',
          'Error loading countries:',
          error,
        );
        setCountries([]);
      } finally {
        setIsLoadingCountries(false);
      }
    };
    loadCountries();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  /**
   * El nombre y los apellidos, con las mismas reglas que el registro. Sin nombre
   * que pedir, vale siempre.
   * @returns {boolean}
   */
  const exigirElNombre = () => {
    if (!faltaElNombre) return true;
    const errores = {};
    for (const [campo, etiqueta] of [
      ['firstName', 'First name'],
      ['lastName', 'Last name'],
    ]) {
      const resultado = validateName(formData[campo], etiqueta);
      if (!resultado.isValid)
        errores[campo] = t(resultado.messageKey, resultado.messageOptions);
    }
    setNameErrors(errores);
    return Object.keys(errores).length === 0;
  };

  const cambiaElNombre = (e) => {
    handleChange(e);
    setNameErrors((prev) => ({ ...prev, [e.target.name]: '' }));
  };

  /**
   * Ya guardado el nombre, la sesión compartida lo sabe aunque recargarla falle:
   * si no, la guardia de la cuenta sin nombre devolvería aquí con la sesión vieja.
   */
  const apuntaElNombre = (guardado, delServidor) => {
    if (!faltaElNombre || !user) return;
    // Lo que devolvió el servidor, si es su registro (el DTO): es la sesión
    // confirmada. Si no (la entidad, u otra cosa), solo el nombre en memoria,
    // sin copia del dispositivo ni marcas ni un `display_name` inventado
    if (delServidor && Object.hasOwn(delServidor, 'first_name')) {
      anotaLaSesion(delServidor);
      return;
    }
    corrigeElNombreEnLaSesion(guardado);
  };

  /** Recarga la sesión; si falla, lo guardado ya está y se sigue igual. */
  const recargaLaSesion = async () => {
    try {
      await refetchUser();
    } catch (error) {
      console.warn('[CompleteProfile] Session refresh failed:', error);
    }
  };

  /** El nombre que se guarda, si había que pedirlo. */
  const nombreQueGuardar = () =>
    faltaElNombre
      ? {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
        }
      : {};

  const handleAcceptTermsChange = (marcada) => {
    setAcceptedTerms(marcada);
    if (marcada) setTermsError('');
  };

  // Ya aceptados (quien se registró con el formulario y llega aquí, o un
  // backend que no lo dice): ni se pinta la casilla ni se exige
  const terminosPendientes = debeAceptarLosTerminos(user);

  // Sin la casilla no se entra, ni guardando ni omitiendo el resto
  const exigirTerminos = () => {
    if (!terminosPendientes || acceptedTerms) return true;
    setTermsError(t('google.completeProfile.acceptTermsRequired'));
    return false;
  };

  /**
   * Acepta los Términos en el backend (F2). Va ANTES de todo lo demás: hasta
   * aceptarlos, guardar el perfil responde 403. Si falla, se dice y no se sigue.
   * @returns {Promise<boolean>} si se aceptaron
   */
  const aceptaLosTerminos = async () => {
    setAcceptError('');
    // Ya aceptados (o un backend que no lo dice): no hay nada que aceptar
    if (!debeAceptarLosTerminos(user)) return true;
    try {
      const datosDelBackend = await acceptTermsUseCase.execute();
      // La sesión queda aceptada YA, con lo que responde el backend: aunque
      // luego falle guardar el perfil o el hándicap, el guardia no devolverá
      // a la pantalla de aceptar
      anotaLaSesion(datosDelBackend);
      olvidaLaMarcaDeTerminos();
      return true;
    } catch {
      // Un solo aviso, junto a la casilla
      setAcceptError(t('acceptTermsPage.error'));
      return false;
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();

    if (esperandoLaSesion) return;
    const nombreValido = exigirElNombre();
    if (!exigirTerminos() || !nombreValido) return;
    if (!user) return;

    setIsSaving(true);
    if (!(await aceptaLosTerminos())) {
      setIsSaving(false);
      return;
    }
    try {
      const updateData = nombreQueGuardar();

      if (formData.countryCode) {
        updateData.countryCode = formData.countryCode;
      }
      if (formData.gender) {
        updateData.gender = formData.gender;
      }

      // Update profile if there are changes
      if (Object.keys(updateData).length > 0) {
        const delServidor = await updateUserProfileUseCase.execute(
          user.id,
          updateData,
        );
        apuntaElNombre(updateData, delServidor);
      }

      // Update handicap if provided
      if (formData.handicap !== '') {
        await updateManualHandicapUseCase.execute({
          userId: user.id,
          handicap: formData.handicap,
        });
      }

      await recargaLaSesion();
      customToast.success(t('google.completeProfile.success'));
      navigate(destino, { replace: true });
    } catch (error) {
      registraElFallo(
        'CompleteProfile.error-completing-profile',
        'Error completing profile:',
        error,
      );
      customToast.error(mensajeDelError(error, t('google.genericError')));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSkip = async () => {
    if (esperandoLaSesion) return;
    // Lo demás se puede dejar para luego; el nombre, no
    const nombreValido = exigirElNombre();
    if (!exigirTerminos() || !nombreValido) return;

    setIsSaving(true);
    if (!(await aceptaLosTerminos())) {
      setIsSaving(false);
      return;
    }
    if (faltaElNombre) {
      try {
        const nombre = nombreQueGuardar();
        const delServidor = await updateUserProfileUseCase.execute(
          user.id,
          nombre,
        );
        apuntaElNombre(nombre, delServidor);
      } catch (error) {
        registraElFallo(
          'CompleteProfile.error-saving-name',
          'Error saving name:',
          error,
        );
        customToast.error(mensajeDelError(error, t('google.genericError')));
        setIsSaving(false);
        return;
      }
    }
    if (faltaElNombre) await recargaLaSesion();
    // La sesión ya está sembrada con la aceptación: se entra sin más consultas
    navigate(destino, { replace: true });
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-fondo px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        <div className={TARJETA_DE_ACCESO}>
          {/* Header */}
          <div className="mb-8 text-center">
            <div className="w-16 h-16 bg-realce rounded-full flex items-center justify-center mx-auto mb-4">
              <svg
                aria-hidden="true"
                className="w-8 h-8 text-tinta"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 font-poppins">
              {t('google.completeProfile.title')}
            </h2>
            <p className="text-gray-600 mt-2">
              {t('google.completeProfile.subtitle')}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSave} className="space-y-5">
            {/* El nombre, solo si falta (Apple no lo dio): primero y obligatorio */}
            {faltaElNombre && (
              <fieldset className="space-y-3">
                <legend className="text-base font-semibold text-tinta">
                  {t('google.completeProfile.nameTitle')}
                </legend>
                <p className="text-xs text-gray-500">
                  {t(
                    vieneDeApple
                      ? 'google.completeProfile.nameHint'
                      : 'google.completeProfile.nameHintNeutral',
                  )}
                </p>
                <div>
                  <label
                    htmlFor="firstName"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    {t('register.firstNameLabel')}
                  </label>
                  <input
                    id="firstName"
                    name="firstName"
                    type="text"
                    autoComplete="given-name"
                    maxLength={100}
                    placeholder={t('register.firstNamePlaceholder')}
                    value={formData.firstName}
                    onChange={cambiaElNombre}
                    aria-invalid={nameErrors.firstName ? 'true' : 'false'}
                    aria-describedby={
                      nameErrors.firstName ? 'firstName-error' : undefined
                    }
                    disabled={isSaving}
                    className="w-full px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-gray-900 placeholder:text-tinta-suave"
                  />
                  {nameErrors.firstName && (
                    <p
                      id="firstName-error"
                      role="alert"
                      className="text-red-600 text-xs mt-2"
                    >
                      {nameErrors.firstName}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="lastName"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    {t('register.lastNameLabel')}
                  </label>
                  <input
                    id="lastName"
                    name="lastName"
                    type="text"
                    autoComplete="family-name"
                    maxLength={100}
                    placeholder={t('register.lastNamePlaceholder')}
                    value={formData.lastName}
                    onChange={cambiaElNombre}
                    aria-invalid={nameErrors.lastName ? 'true' : 'false'}
                    aria-describedby={
                      nameErrors.lastName ? 'lastName-error' : undefined
                    }
                    disabled={isSaving}
                    className="w-full px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-gray-900 placeholder:text-tinta-suave"
                  />
                  {nameErrors.lastName && (
                    <p
                      id="lastName-error"
                      role="alert"
                      className="text-red-600 text-xs mt-2"
                    >
                      {nameErrors.lastName}
                    </p>
                  )}
                </div>
              </fieldset>
            )}

            {/* Country */}
            <div>
              {/* Evento sintético para no saltarse handleChange, que es quien
                  además limpia el error del campo */}
              <CountryAutocomplete
                id="countryCode"
                countries={countries}
                /* Dentro del componente y no como <label htmlFor> externo: sobre
                   un <button> el <label> nativo gana a name-from-content y
                   tapaba el país elegido */
                label={t('google.completeProfile.countryLabel')}
                labelClassName="block text-sm font-semibold text-gray-700 mb-2"
                value={formData.countryCode}
                placeholder={t('google.completeProfile.countryPlaceholder')}
                disabled={isSaving || isLoadingCountries}
                onChange={(code) =>
                  handleChange({ target: { name: 'countryCode', value: code } })
                }
              />
              <p className="text-xs text-gray-500 mt-2">
                {t('google.completeProfile.countryHint')}
              </p>
            </div>

            {/* Gender */}
            <div>
              <label
                htmlFor="gender"
                className="block text-sm font-semibold text-gray-700 mb-2"
              >
                {t('google.completeProfile.genderLabel')}
              </label>
              <div className="relative">
                <select
                  id="gender"
                  name="gender"
                  value={formData.gender}
                  onChange={handleChange}
                  className="w-full py-3 px-4 rounded-lg border-2 border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-gray-900 bg-white disabled:bg-gray-50 disabled:cursor-not-allowed appearance-none pr-10"
                  disabled={isSaving}
                >
                  <option value="">
                    {t('google.completeProfile.genderPlaceholder')}
                  </option>
                  <option value={Gender.MALE}>
                    {t('google.completeProfile.genderOptions.MALE')}
                  </option>
                  <option value={Gender.FEMALE}>
                    {t('google.completeProfile.genderOptions.FEMALE')}
                  </option>
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                  <svg
                    className="w-5 h-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </div>
              </div>
            </div>

            {/* Handicap */}
            <div>
              <label
                htmlFor="handicap"
                className="block text-sm font-semibold text-gray-700 mb-2"
              >
                {t('google.completeProfile.handicapLabel')}
              </label>
              <CampoDeHandicap
                id="handicap"
                name="handicap"
                value={formData.handicap}
                onChange={(valor) =>
                  handleChange({ target: { name: 'handicap', value: valor } })
                }
                placeholder={t('google.completeProfile.handicapPlaceholder')}
                className="w-full px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none text-gray-900 placeholder:text-gray-400"
                disabled={isSaving}
              />
              <p className="text-xs text-gray-500 mt-2">
                {t('google.completeProfile.handicapHint')}
              </p>
            </div>

            {/* Términos y edad mínima; la privacidad, solo informada */}
            {terminosPendientes && (
              <AceptacionDeTerminos
                id="acceptTerms"
                checked={acceptedTerms}
                onChange={handleAcceptTermsChange}
                error={termsError}
                disabled={isSaving}
              />
            )}

            {acceptError && (
              <p role="alert" className="text-red-600 text-sm">
                {acceptError}
              </p>
            )}

            {/* Save Button */}
            <motion.button
              type="submit"
              disabled={isSaving || esperandoLaSesion}
              whileHover={{ scale: isSaving ? 1 : 1.02 }}
              whileTap={{ scale: isSaving ? 1 : 0.98 }}
              className={BOTON_PRINCIPAL}
            >
              {isSaving
                ? t('google.completeProfile.saving')
                : t('google.completeProfile.saveButton')}
            </motion.button>

            {/* Skip Button */}
            <button
              type="button"
              onClick={handleSkip}
              disabled={isSaving || esperandoLaSesion}
              className={`w-full py-3 rounded-lg font-semibold text-gray-600 disabled:opacity-50 ${AL_PASAR}`}
            >
              {t('google.completeProfile.skipButton')}
            </button>

            {/* Sin nombre no se sigue, pero sí se puede salir: cerrar la sesión
                o eliminar la cuenta (decisión de Agustín, 3 dic 2026). La de
                eliminar es pública: ninguna guardia la cierra */}
            {faltaElNombre && (
              <div className="pt-2 border-t border-linea space-y-1">
                <button
                  type="button"
                  onClick={() => logout()}
                  disabled={isSaving}
                  className={`w-full py-3 rounded-lg font-semibold text-gray-600 disabled:opacity-50 ${AL_PASAR}`}
                >
                  {t('acceptTermsPage.logout')}
                </button>
                {/* Mientras se guarda, no: se iría a mitad del guardado */}
                <Link
                  to="/delete-account"
                  aria-disabled={isSaving || undefined}
                  tabIndex={isSaving ? -1 : undefined}
                  onClick={(e) => {
                    if (isSaving) e.preventDefault();
                  }}
                  className={`block w-full py-2 text-center text-sm text-tinta-suave underline underline-offset-4 ${isSaving ? 'opacity-50 pointer-events-none cursor-not-allowed' : ''}`}
                >
                  {t('google.completeProfile.deleteAccount')}
                </Link>
              </div>
            )}
          </form>
        </div>
      </motion.div>
    </div>
  );
};

export default CompleteProfile;
