import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { loQueHayQueMandar, queLePasaAlAlias } from '../utils/alias';
import customToast from '../utils/toast';
import { passwordErrorMessage, validatePassword } from '../utils/validation';

import {
  updateUserProfileUseCase,
  updateUserSecurityUseCase,
  cancelEmailChangeUseCase,
  updateManualHandicapUseCase,
  updateRfegHandicapUseCase,
  fetchCountriesUseCase,
  unlinkGoogleAccountUseCase,
  unlinkAppleAccountUseCase,
  linkAppleAccountUseCase,
  reauthenticateUseCase,
  requestReauthenticationCodeUseCase,
} from '../composition';
import { getApiBaseUrl } from '../composition/http';
import { buildGoogleOAuthUrl } from '../utils/googleOAuth';
import {
  comoEntrarConApple,
  construyeLaIdaAApple,
  entraConAppleNativo,
  esCancelacionDeApple,
} from '../utils/appleSignIn';
import { claveDelErrorDeApple } from '../utils/erroresDeApple';
import {
  CON_CONTRASENA,
  SIN_CONTRASENA,
  claveDelErrorAlConfirmar,
  claveDelErrorAlPedirElCodigo,
} from '../utils/erroresDeConfirmarQueEresTu';
import {
  apuntaElCodigoPedido,
  haceCuantoSePidioElCodigo,
  olvidaElCodigoPedido,
} from '../utils/codigoDeConfirmacionPedido';
import { useIdaAlProveedor } from './useIdaAlProveedor';

import { useAuth } from './useAuth';
import { mensajeDelError } from '../utils/mensajeDelError';
import { esQueNoLeEncuentra } from '../utils/rfegNoLeEncuentra';
import { registraElFallo } from '../utils/registraElFallo';

// La API dice que el código pedido ya no sirve: mal, caducado o anulado, o la
// cuenta tiene contraseña (ADR-061)
const CODIGO_QUE_YA_NO_SIRVE = new Set([
  'INVALID_REAUTHENTICATION_CODE',
  'ACCOUNT_HAS_PASSWORD',
]);

// Hasta cuándo se cuenta con la marca de un código aceptado: lo que dice la API
// (5 minutos si no lo dice), con un margen para no contar con una a punto de caducar
const MARGEN_DE_LA_MARCA_MS = 15_000;
const caducidadDeLaMarca = (segundos) =>
  Date.now() + (Number(segundos) || 300) * 1000 - MARGEN_DE_LA_MARCA_MS;

// 409 Conflict: el alias pedido ya lo tiene otra persona (BE #239)
const CONFLICTO = 409;

export const useEditProfile = () => {
  const { t } = useTranslation(['profile', 'auth']);
  const { user: authUser, refetch: releeLaSesion, sinConfirmar } = useAuth();
  // Lo último que se puso en el formulario desde el servidor, para saber qué
  // campos ha tocado; y si la próxima relectura viene de guardar aquí
  const loCargado = useRef(null);
  const tomarTodo = useRef(false);
  // Tras guardar, el formulario enseña lo que quedó en el servidor
  const refetchUser = useCallback(() => {
    tomarTodo.current = true;
    return releeLaSesion();
  }, [releeLaSesion]);

  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUpdatingRFEG, setIsUpdatingRFEG] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUnlinkingGoogle, setIsUnlinkingGoogle] = useState(false);
  const [isUnlinkingApple, setIsUnlinkingApple] = useState(false);

  const [countries, setCountries] = useState([]);
  const [isLoadingCountries, setIsLoadingCountries] = useState(true);

  // El 409 del alias se pinta JUNTO AL CAMPO, no como toast: un aviso que se
  // va solo no dice cual de los datos del formulario hay que cambiar (FE #435)
  const [aliasError, setAliasError] = useState(null);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    alias: '',
    email: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    handicap: '',
    countryCode: '',
    gender: '',
  });

  // Cargar datos de usuario en el formulario
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        // Sin red el usuario sale de la copia del dispositivo, sin correo, género ni
        // hándicap (fase 3): editar espera a que el servidor confirme la sesión, porque
        // todo lo de esta pantalla necesita red y un formulario con huecos invitaba a
        // guardar datos falsos. Al confirmarse cambia `authUser` y se rellena
        if (!authUser || sinConfirmar) {
          loCargado.current = null;
          setUser(null);
          setIsLoading(false);
          return;
        }

        setUser(authUser);

        const delServidor = {
          firstName: authUser.first_name || '',
          lastName: authUser.last_name || '',
          alias: authUser.alias || '',
          email: authUser.email || '',
          currentPassword: '',
          newPassword: '',
          confirmPassword: '',
          handicap:
            authUser.handicap === null || authUser.handicap === undefined
              ? ''
              : authUser.handicap.toString(),
          countryCode: authUser.country_code || '',
          gender: authUser.gender || '',
        };
        // Una relectura que NO viene de guardar aquí (el refresco del hándicap
        // que cambia el aviso de la ficha, la RFEG que no le encuentra, volver a
        // la aplicación) no se lleva lo que tiene a medio escribir: cada campo
        // tocado se queda, y los demás reciben lo del servidor (CodeRabbit, 23
        // dic 2026). Tras guardar, o con otra cuenta, manda el servidor entero
        const antes = loCargado.current;
        const conservar =
          antes !== null && antes.id === authUser.id && !tomarTodo.current;
        tomarTodo.current = false;
        loCargado.current = { id: authUser.id, campos: delServidor };
        setFormData((escrito) =>
          conservar
            ? Object.fromEntries(
                Object.entries(delServidor).map(([campo, valor]) => [
                  campo,
                  escrito[campo] === antes.campos[campo]
                    ? valor
                    : escrito[campo],
                ]),
              )
            : delServidor,
        );
      } catch (error) {
        registraElFallo(
          'useEditProfile.fetching-user-data',
          '❌ [useEditProfile] Error fetching user data:',
          error,
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserData();
  }, [authUser, sinConfirmar]);

  // Cargar países
  useEffect(() => {
    const loadCountries = async () => {
      try {
        setIsLoadingCountries(true);
        const countriesData = await fetchCountriesUseCase.execute();
        setCountries(countriesData || []);
      } catch (error) {
        registraElFallo(
          'useEditProfile.loading-countries',
          '❌ [useEditProfile] Error loading countries:',
          error,
        );
        setCountries([]);
      } finally {
        setIsLoadingCountries(false);
      }
    };

    loadCountries();
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    // Escribir en el alias retira el aviso de «ya esta en uso»: si no, se
    // queda debajo del campo contradiciendo lo que se acaba de teclear
    if (name === 'alias' && aliasError) {
      setAliasError(null);
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleRefreshUserData = async () => {
    setIsRefreshing(true);
    try {
      await refetchUser();
      // refetchUser actualizará authUser, y por tanto el useEffect
      // recargará user + formData.
    } catch (error) {
      registraElFallo(
        'useEditProfile.error-refreshing-user-data',
        'Error refreshing user data:',
        error,
      );
      customToast.error(t('toasts.failedToRefreshData'));
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleUpdateHandicapManually = async (e) => {
    if (e?.preventDefault) e.preventDefault();

    if (!user) {
      customToast.error(t('toasts.userNotLoaded'));
      return;
    }

    // Vacío, el caso de uso lo convertía en 0 y se guardaba hándicap 0 (26 oct)
    if (formData.handicap === '') {
      customToast.error(t('edit.handicap.manualHelp'));
      return;
    }

    setIsSaving(true);
    try {
      await updateManualHandicapUseCase.execute({
        userId: user.id,
        handicap: formData.handicap,
      });

      await refetchUser();
      customToast.success(t('toasts.handicapUpdated'));
    } catch (error) {
      registraElFallo(
        'useEditProfile.error-updating-handicap',
        'Error updating handicap:',
        error,
      );
      customToast.error(
        mensajeDelError(error, t('toasts.failedToUpdateHandicap')),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateHandicapRFEG = async () => {
    if (!user) {
      customToast.error(t('toasts.userNotLoaded'));
      return;
    }

    setIsUpdatingRFEG(true);
    try {
      await updateRfegHandicapUseCase.execute({
        userId: user.id,
      });

      await refetchUser();
      // refetchUser updates authUser, which triggers useEffect to update formData

      customToast.success(t('toasts.handicapUpdatedRFEG'));
    } catch (error) {
      // La RFEG no le encuentra por su nombre (404) y no tiene ficha confirmada:
      // no es un fallo, es el momento de enseñarle las fichas que pueden ser la
      // suya (23 dic 2026). El servidor acaba de encender su aviso: se relee
      if (esQueNoLeEncuentra(error) && !user.rfeg_licence) {
        // Sin guardar nada: lo escrito en los otros bloques se queda
        await releeLaSesion().catch(() => {});
        return true;
      }
      registraElFallo(
        'useEditProfile.error-updating-handicap-from-rfeg',
        'Error updating handicap from RFEG:',
        error,
      );
      customToast.error(
        mensajeDelError(error, t('toasts.failedToUpdateHandicapRFEG')),
      );
    } finally {
      setIsUpdatingRFEG(false);
    }
    return false;
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();

    if (!user) {
      customToast.error(t('toasts.userNotLoaded'));
      return;
    }

    const trimmedFirstName = formData.firstName.trim();
    const trimmedLastName = formData.lastName.trim();
    const trimmedCountryCode = formData.countryCode.trim();

    const isNameChanged =
      trimmedFirstName !== user.first_name ||
      trimmedLastName !== user.last_name;
    const isCountryChanged = trimmedCountryCode !== (user.country_code || '');
    const isGenderChanged = formData.gender !== (user.gender || '');
    // `undefined` significa «el alias no viaja»: ni ha cambiado, ni se esta
    // pidiendo borrar uno que nunca existio. La cadena vacia SI viaja, y es
    // lo que le dice al servidor que lo quite
    const aliasAEnviar = loQueHayQueMandar(formData.alias, user.alias);
    const isAliasChanged = aliasAEnviar !== undefined;

    if (
      !isNameChanged &&
      !isCountryChanged &&
      !isGenderChanged &&
      !isAliasChanged
    ) {
      customToast.info(t('toasts.noProfileChanges'));
      return;
    }

    // Lo que ya se sabe aqui no hace falta preguntarlo al servidor. El aviso
    // va bajo el campo, que es donde esta el problema
    // Solo si va a viajar: un alias de antes que hoy no pasaría (con un enlace,
    // SB-05) no puede impedir cambiar el país o el nombre (revisión de SB-05)
    const problemaDelAlias =
      aliasAEnviar === undefined ? null : queLePasaAlAlias(formData.alias);
    if (problemaDelAlias) {
      setAliasError(problemaDelAlias);
      return;
    }
    setAliasError(null);

    if (trimmedFirstName.length < 2) {
      customToast.error(t('toasts.firstNameTooShort'));
      return;
    }

    if (trimmedLastName.length < 2) {
      customToast.error(t('toasts.lastNameTooShort'));
      return;
    }

    setIsSaving(true);
    try {
      const updateData = {
        firstName: trimmedFirstName,
        lastName: trimmedLastName,
      };

      if (isCountryChanged) {
        updateData.countryCode =
          trimmedCountryCode === '' ? null : trimmedCountryCode;
      }

      if (isGenderChanged) {
        updateData.gender = formData.gender === '' ? null : formData.gender;
      }

      if (isAliasChanged) {
        updateData.alias = aliasAEnviar;
      }

      await updateUserProfileUseCase.execute(user.id, updateData);

      await refetchUser();
      // refetchUser updates authUser, which triggers useEffect to update formData

      customToast.success(t('toasts.profileUpdated'));
    } catch (error) {
      registraElFallo(
        'useEditProfile.error-updating-profile',
        'Error updating profile:',
        error,
      );
      // 409: el alias lo tiene otra persona. Va al campo y NO como toast,
      // conservando lo tecleado para que se pueda retocar en vez de escribirlo
      // otra vez.
      //
      // Solo si el alias iba en la peticion: un 409 por cualquier otra causa
      // colgaba «ese alias ya esta en uso» de un campo que no se habia tocado,
      // y ademas se comia el aviso del error de verdad
      if (isAliasChanged && error.status === CONFLICTO) {
        setAliasError('alias.errors.taken');
        return;
      }
      customToast.error(
        mensajeDelError(error, t('toasts.failedToUpdateProfile')),
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Google OAuth - derived state (user comes from useAuth raw API response, always snake_case)
  const isGoogleLinked = user?.auth_providers?.includes('google') || false;
  const isAppleLinked = user?.auth_providers?.includes('apple') || false;
  const hasPassword = user?.has_password ?? true;
  // Cómo se vincula Apple aquí (ADR-016): por la web, por la hoja nativa de la
  // app de iOS, o no se puede (sin configurar, o iOS sin el plugin)
  const modoDeApple = comoEntrarConApple();
  // Apple o Google se pueden quitar si queda otra forma de entrar: la contraseña u
  // el otro proveedor (APPLE_ONLY_SIGN_IN_METHOD en la API; Google, desde ADR-061)
  const canUnlinkApple = hasPassword || isGoogleLinked;
  const canUnlinkGoogle = hasPassword || isAppleLinked;

  // Con qué se confirma que es el dueño: la contraseña o, sin ella, el código del
  // correo (ADR-061). Si la API dice otra cosa que la copia del usuario
  // (`ACCOUNT_HAS_PASSWORD`, `ACCOUNT_WITHOUT_PASSWORD`), manda la API
  const [confirmaCon, setConfirmaCon] = useState(null);
  // Cuando llega el usuario de verdad (cambia `has_password`), manda él otra vez
  const [contrasenaAntes, setContrasenaAntes] = useState(hasPassword);
  if (contrasenaAntes !== hasPassword) {
    setContrasenaAntes(hasPassword);
    setConfirmaCon(null);
  }
  const confirmaConCodigo = confirmaCon
    ? confirmaCon === 'codigo'
    : !hasPassword;

  // Vincular y desvincular piden confirmar que es el dueño a TODA cuenta (BE #753,
  // ADR-061): con solo la sesión, una robada podía añadir un Google (o un Apple)
  // que sobrevive al restablecimiento, o quitar el del dueño. La misma ventana
  // para los dos proveedores (ADR-016) y para la contraseña o el código; los
  // nombres con «Google» se quedan por no mover lo que ya usaban sus pruebas
  const [isGooglePasswordOpen, setIsGooglePasswordOpen] = useState(false);
  // Para qué se abrió la ventana, vincular o desvincular (las dos piden confirmar que
  // es el dueño: tabla D, 8 nov 2026; ADR-061); el estado es para pintarla
  const [accionDeGoogle, setAccionDeGoogle] = useState('vincular');
  const [proveedorDeLaVentana, setProveedorDeLaVentana] = useState('google');
  // Si hay un código pedido que sigue valiendo, hace cuánto (se mira al abrir)
  const [codigoPedidoHaceMs, setCodigoPedidoHaceMs] = useState(null);

  // La marca de 5 minutos que dejó un código aceptado (ADR-061). El código ya no
  // vuelve a valer, pero la marca sí, hasta que una llamada de vincular o
  // desvincular llega a la API: si lo de antes falla (sin configuración de
  // Google, la ida a Apple, la hoja nativa), se puede reintentar sin otro código.
  const marcaDelCodigo = useRef(null);
  // Cada cambio de la marca (una nueva, una gastada, una olvidada) sube la versión:
  // una llamada solo devuelve la suya si nadie la ha cambiado después
  const versionDeLaMarca = useRef(0);
  const ponLaMarca = (valor) => {
    marcaDelCodigo.current = valor;
    versionDeLaMarca.current += 1;
  };
  const marcaVigente = () =>
    marcaDelCodigo.current !== null && Date.now() < marcaDelCodigo.current;
  // Si lo de después de confirmar llegó a llamar a la API (y gastó la marca)
  const llamoALaApi = useRef(false);
  /**
   * Gasta la marca al llamar a la API; devuelve lo que hace falta para devolverla.
   * @returns {{marca: number|null, version: number}}
   */
  const gastaLaMarca = () => {
    const antes = marcaDelCodigo.current;
    llamoALaApi.current = true;
    ponLaMarca(null);
    return { marca: antes, version: versionDeLaMarca.current };
  };
  // Un 429 del limitador o la falta de conexión no llegan a gastarla en el
  // servidor: se devuelve la de esa llamada, y se reintenta sin otro código. Solo
  // si ninguna otra la ha puesto o gastado después
  const conservaLaMarcaSi = (error, gasto) => {
    if (error?.status !== 429 && error?.sinConexion !== true) return;
    if (!gasto || versionDeLaMarca.current !== gasto.version) return;
    llamoALaApi.current = false;
    ponLaMarca(gasto.marca);
  };
  const [yaConfirmado, setYaConfirmado] = useState(false);
  // La ventana de AHORA: cada apertura y cada cierre cambian `id`. Una comprobación solo
  // actúa si al acabar sigue siendo la de su ventana, abierta, y hace aquello para lo que
  // empezó: una de «Vincular» cancelada no desvincula si luego se abre «Desvincular», ni
  // al revés (code-review); ni la de un proveedor actúa sobre el otro
  const ventana = useRef({
    id: 0,
    abierta: false,
    para: 'vincular',
    proveedor: 'google',
  });
  const abreLaVentanaPara = (para, proveedor = 'google') => {
    ventana.current = {
      id: ventana.current.id + 1,
      abierta: true,
      para,
      proveedor,
    };
    setAccionDeGoogle(para);
    setProveedorDeLaVentana(proveedor);
    setCodigoPedidoHaceMs(haceCuantoSePidioElCodigo(user?.id));
    setYaConfirmado(marcaVigente());
    setIsGooglePasswordOpen(true);
  };

  /**
   * Se volvió sin vincular (la página no se fue, volver atrás, o la vuelta sin
   * entrar dentro de la app de las tiendas, ADR-014): «Vincular» sirve otra vez y
   * se cierra la ventana de la contraseña de ESE proveedor, que se quedó en
   * «Comprobando…» esperando una página que no se fue.
   * @param {'google'|'apple'} proveedor
   */
  function cierraLaVentanaDe(proveedor) {
    if (
      ventana.current.abierta &&
      ventana.current.para === 'vincular' &&
      ventana.current.proveedor === proveedor
    )
      cierraContrasenaParaGoogle();
  }

  // Las idas a Google y a Apple desde el perfil: una sola a la vez (un segundo
  // clic pisaría el par de PKCE, o el state y el nonce), y nunca «en marcha» para
  // siempre si la página no se va (`useIdaAlProveedor`)
  const idaAGoogle = useIdaAlProveedor({
    alVolverSinSalir: () => cierraLaVentanaDe('google'),
  });
  const isGoingToGoogle = idaAGoogle.yendo;

  // Asíncrono: el reto de PKCE se calcula con `crypto.subtle` (fase 3)
  const vaAGoogle = async () => {
    if (!idaAGoogle.empieza()) return;
    try {
      const url = await buildGoogleOAuthUrl('link');
      // La red de «la página no se fue», armada antes de navegar
      idaAGoogle.vigilaLaSalida(() => {
        globalThis.location.href = url;
      });
    } catch (error) {
      idaAGoogle.libera();
      throw error;
    }
  };

  const handleLinkGoogle = () => {
    abreLaVentanaPara('vincular');
  };

  // Apple: por la web se sale de la página, como Google; por la hoja nativa de
  // iOS la página se queda y se vincula aquí mismo (allí no hay vuelta que vigilar)
  const idaAApple = useIdaAlProveedor({
    vigilaLaVuelta: modoDeApple === 'web',
    alVolverSinSalir: () => cierraLaVentanaDe('apple'),
  });
  const isGoingToApple = idaAApple.yendo;

  /**
   * Vincula Apple con la hoja nativa de la app de iOS.
   * @returns {Promise<string|null>} La clave (espacio `auth`) del fallo que enseñar, o null
   *   (vinculado, o la persona cerró la hoja)
   */
  const vinculaConLaHojaDeApple = async () => {
    let credencial;
    try {
      credencial = await entraConAppleNativo();
    } catch (error) {
      if (esCancelacionDeApple(error)) return null;
      registraElFallo(
        'useEditProfile.apple-native-sheet-error',
        'Apple native sheet error:',
        error,
      );
      return 'apple.linkError';
    }
    let gasto;
    try {
      gasto = gastaLaMarca();
      await linkAppleAccountUseCase.execute(credencial);
    } catch (error) {
      conservaLaMarcaSi(error, gasto);
      registraElFallo(
        'useEditProfile.apple-native-link-error',
        'Apple native link error:',
        error,
      );
      return claveDelErrorDeApple(error, 'link');
    }
    try {
      await refetchUser();
    } catch (error) {
      console.warn(
        '[useEditProfile] Session refresh after linking Apple failed:',
        error,
      );
    }
    customToast.success(t('auth:apple.linkSuccess'));
    return null;
  };

  /**
   * Va a vincular Apple. Por la web la página se va; por la hoja nativa, al acabar
   * se avisa con un toast.
   * @returns {Promise<string|null>} La clave (espacio `auth`) del fallo de la hoja nativa
   */
  const vaAApple = async () => {
    if (!idaAApple.empieza()) return null;
    if (modoDeApple === 'nativo') {
      try {
        return await vinculaConLaHojaDeApple();
      } finally {
        idaAApple.libera();
      }
    }
    try {
      const url = await construyeLaIdaAApple('link', getApiBaseUrl());
      // La red de «la página no se fue», armada antes de navegar
      idaAApple.vigilaLaSalida(() => {
        globalThis.location.href = url;
      });
    } catch (error) {
      idaAApple.libera();
      throw error;
    }
    return null;
  };

  const handleLinkApple = () => {
    if (!modoDeApple) return;
    abreLaVentanaPara('vincular', 'apple');
  };

  const cierraContrasenaParaGoogle = () => {
    ventana.current = {
      ...ventana.current,
      id: ventana.current.id + 1,
      abierta: false,
    };
    setIsGooglePasswordOpen(false);
  };

  /**
   * Desvincula, ya confirmado que es el dueño (D6, D9; ADR-061).
   * @param {'google'|'apple'} proveedor
   * @returns {Promise<string|null>} La clave del error que enseñar en la ventana, o null
   */
  const desvincula = async (proveedor = 'google') => {
    const deApple = proveedor === 'apple';
    const marca = deApple ? setIsUnlinkingApple : setIsUnlinkingGoogle;
    marca(true);
    let gasto;
    try {
      gasto = gastaLaMarca();
      await (
        deApple ? unlinkAppleAccountUseCase : unlinkGoogleAccountUseCase
      ).execute();
    } catch (error) {
      marca(false);
      conservaLaMarcaSi(error, gasto);
      // La marca caducó o ya se usó: que la confirme otra vez, en la ventana (con
      // otro código, si confirma con él: el de antes ya se gastó)
      if (error?.errorCode === 'REAUTHENTICATION_REQUIRED')
        return confirmaConCodigo
          ? 'edit.linkedAccounts.reauthExpiredCode'
          : 'edit.linkedAccounts.reauthExpired';
      registraElFallo(
        deApple
          ? 'useEditProfile.error-unlinking-apple'
          : 'useEditProfile.error-unlinking-google',
        deApple ? 'Error unlinking Apple:' : 'Error unlinking Google:',
        error,
      );
      // Apple: el fallo vuelve a quien llamó, que lo enseña en la ventana de la
      // contraseña (y esta se queda abierta) o en un toast si no hay ventana
      if (deApple) return `auth:${claveDelErrorDeApple(error, 'unlink')}`;
      customToast.error(
        mensajeDelError(error, t('edit.linkedAccounts.unlinkError')),
      );
      return null;
    }
    // Ya desvinculado: si recargar la sesión falla, el aviso sigue siendo el de éxito
    // (code-review); la próxima carga lo pinta bien
    try {
      await refetchUser();
    } catch (error) {
      console.warn(
        '[useEditProfile] Session refresh after unlinking failed:',
        error,
      );
    } finally {
      marca(false);
    }
    customToast.success(
      t(
        deApple
          ? 'edit.linkedAccounts.unlinkSuccessApple'
          : 'edit.linkedAccounts.unlinkSuccess',
      ),
    );
    return null;
  };

  /**
   * La API sabe mejor que la copia del usuario si la cuenta tiene contraseña: si
   * dice otra cosa, la ventana pasa a pedir lo que toca y se recarga el usuario.
   */
  const ajustaElMetodo = (error) => {
    const metodo = {
      [CON_CONTRASENA]: 'contrasena',
      [SIN_CONTRASENA]: 'codigo',
    }[error?.errorCode];
    if (!metodo) return;
    setConfirmaCon(metodo);
    Promise.resolve()
      .then(() => refetchUser())
      .catch((fallo) =>
        console.warn('[useEditProfile] Session refresh failed:', fallo),
      );
  };

  /**
   * Pide el código del correo para confirmar que es el dueño (ADR-061).
   * @returns {Promise<string|null>} La clave del error que enseñar, o null si se mandó
   */
  const pideElCodigoDeConfirmacion = async () => {
    try {
      await requestReauthenticationCodeUseCase.execute();
      apuntaElCodigoPedido(user?.id);
      // Una marca usada y ya caducada no vale: sin olvidarla, el código nuevo no
      // llegaría a la API (se diría «caducada»). Una vigente se queda
      if (marcaDelCodigo.current !== null && !marcaVigente()) ponLaMarca(null);
      return null;
    } catch (error) {
      ajustaElMetodo(error);
      const clave = claveDelErrorAlPedirElCodigo(error);
      // Lo que no es una respuesta conocida, a Sentry (sin el código: no lo hay)
      if (clave === 'edit.linkedAccounts.codeNotSent')
        registraElFallo(
          'useEditProfile.reauth-code-request-failed',
          'Reauthentication code request failed:',
          error,
        );
      return clave;
    }
  };

  /**
   * Comprueba la contraseña o el código y, si vale, se va a Google o a Apple (con la
   * marca de 5 minutos) o desvincula, según para qué y para quién se abrió la ventana.
   * @param {string} secreto La contraseña o, sin ella, el código del correo
   * @returns {Promise<string|null|{clave: string, codigoGastado: true}>} La clave del
   *   error que enseñar, o null. Con el código, si la llamada a la API de vincular o
   *   desvincular falló (y gastó la marca), dice además que hay que pedir otro
   */
  const confirmaContrasenaParaGoogle = async (secreto) => {
    const laVentana = ventana.current;
    const conCodigo = confirmaConCodigo;
    if (!conCodigo) {
      try {
        await reauthenticateUseCase.execute({ password: secreto });
      } catch (error) {
        ajustaElMetodo(error);
        return claveDelErrorAlConfirmar(error, { conCodigo });
      }
      return continuaTrasConfirmar(laVentana);
    }
    if (!marcaVigente()) {
      // Ya se usó un código y su marca caducó: ese código no vuelve a valer
      if (marcaDelCodigo.current !== null) {
        ponLaMarca(null);
        return {
          clave: 'edit.linkedAccounts.reauthExpiredCode',
          codigoGastado: true,
        };
      }
      let confirmado;
      try {
        confirmado = await reauthenticateUseCase.execute({ code: secreto });
      } catch (error) {
        ajustaElMetodo(error);
        // Un código que no vale (o una cuenta que sí tiene contraseña): lo pedido
        // ya no sirve para abrir la ventana en su campo
        if (CODIGO_QUE_YA_NO_SIRVE.has(error?.errorCode))
          olvidaElCodigoPedido(user?.id);
        return claveDelErrorAlConfirmar(error, { conCodigo });
      }
      // La API ya lo aceptó: ese código no vuelve a valer; su marca, 5 minutos
      olvidaElCodigoPedido(user?.id);
      ponLaMarca(caducidadDeLaMarca(confirmado?.expiresIn));
    }
    llamoALaApi.current = false;
    const fallo = await continuaTrasConfirmar(laVentana);
    if (!fallo) return null;
    return llamoALaApi.current ? { clave: fallo, codigoGastado: true } : fallo;
  };

  /**
   * Lo de después de confirmar: ir a Google o a Apple, o desvincular. Solo si la
   * ventana para la que se confirmó sigue siendo la de ahora, abierta.
   * @param {{id: number, para: string, proveedor: string}} laVentana La de cuando se empezó
   * @returns {Promise<string|null>} La clave del error que enseñar, o null
   */
  const continuaTrasConfirmar = async ({ id, para, proveedor }) => {
    if (ventana.current.id !== id || !ventana.current.abierta) return null;
    if (para === 'desvincular') return desvincula(proveedor);
    if (proveedor === 'apple') {
      let fallo;
      try {
        fallo = await vaAApple();
      } catch (error) {
        registraElFallo(
          'useEditProfile.apple-url-error-after-password',
          'Apple sign-in URL error:',
          error,
        );
        return 'auth:apple.linkError';
      }
      if (fallo) return `auth:${fallo}`;
      // La hoja nativa no se va de la página: vinculado (o cancelado), se cierra
      if (modoDeApple === 'nativo' && ventana.current.id === id)
        cierraContrasenaParaGoogle();
      return null;
    }
    try {
      await vaAGoogle();
    } catch (error) {
      // Sin la configuración de Google no hay a dónde ir: que no se quede comprobando
      registraElFallo(
        'useEditProfile.google-oauth-url-error-after-password',
        'Google OAuth URL error:',
        error,
      );
      return 'auth:google.genericError';
    }
    return null;
  };

  // Desvincular pide antes confirmar que es el dueño, como vincular: con solo una
  // sesión robada se quitaba el Google del dueño (tabla D, Agustín, 8 nov 2026), y
  // desde ADR-061 también sin contraseña, con el código. Solo si queda otra forma
  // de entrar: sin ella, el botón ni sale
  const handleUnlinkGoogle = () => {
    if (!canUnlinkGoogle) return;
    abreLaVentanaPara('desvincular');
  };

  const handleUnlinkApple = () => {
    if (!canUnlinkApple) return;
    abreLaVentanaPara('desvincular', 'apple');
  };

  const handleUpdateSecurity = async (e) => {
    e.preventDefault();

    if (!user) {
      customToast.error(t('toasts.userNotLoaded'));
      return;
    }

    if (!formData.currentPassword) {
      customToast.error(t('toasts.currentPasswordRequired'));
      return;
    }

    const trimmedEmail = formData.email.trim();
    const isEmailChanged = trimmedEmail !== '' && trimmedEmail !== user.email;
    const isPasswordChanged = formData.newPassword !== '';

    if (!isEmailChanged && !isPasswordChanged) {
      customToast.info(t('toasts.noSecurityChanges'));
      return;
    }

    if (isPasswordChanged) {
      // La misma política que el registro, el reset y el backend: aquí solo se
      // miraba la longitud, y una contraseña sin símbolo acababa en un 500
      const passwordValidation = validatePassword(formData.newPassword);
      if (!passwordValidation.isValid) {
        customToast.error(
          t(
            `auth:${passwordValidation.messageKey}`,
            passwordValidation.messageOptions,
          ),
        );
        return;
      }

      if (formData.newPassword !== formData.confirmPassword) {
        customToast.error(t('toasts.passwordsDoNotMatch'));
        return;
      }
    }

    setIsSaving(true);
    try {
      const securityData = {
        current_password: formData.currentPassword,
      };

      if (isEmailChanged) {
        securityData.new_email = trimmedEmail;
      }

      if (isPasswordChanged) {
        securityData.new_password = formData.newPassword;
        securityData.confirm_password = formData.confirmPassword;
      }

      const actualizado = await updateUserSecurityUseCase.execute({
        userId: user.id,
        securityData,
      });

      await refetchUser();
      // refetchUser updates authUser, which triggers useEffect to update formData

      // Clear password fields manually (not part of user object)
      setFormData((prev) => ({
        ...prev,
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      }));

      if (isEmailChanged && actualizado?.pendingEmail) {
        // El correo nuevo queda pendiente hasta confirmarlo desde su dirección
        // (BE #749): la cuenta sigue con el de antes. Con el backend de
        // antes, sin pendiente, se cambia al momento: el aviso de siempre
        const correos = { nuevo: trimmedEmail, actual: user.email };
        customToast.success(t('toasts.emailChangePending', correos), {
          duration: 8000,
        });
      } else {
        customToast.success(t('toasts.securityUpdated'));
      }
    } catch (error) {
      registraElFallo(
        'useEditProfile.error-updating-security',
        'Error updating security:',
        error,
      );

      const contrasena = passwordErrorMessage(error, t);
      // Los errores de Seguridad con código: los límites (BE #753) y los que
      // venían en inglés del backend
      const porCodigo = {
        TOO_MANY_SECURITY_CHANGES: 'toasts.tooManySecurityChanges',
        TOO_MANY_EMAIL_CHANGE_REQUESTS: 'toasts.tooManyEmailChanges',
        // Con su código desde el backend: su texto venía en inglés (probador de la release)
        CURRENT_PASSWORD_INCORRECT: 'edit.linkedAccounts.wrongPassword',
        EMAIL_ALREADY_IN_USE: 'toasts.emailAlreadyInUse',
      }[error.errorCode];
      if (porCodigo) {
        customToast.error(t(porCodigo));
      } else if (error.errorCode === 'PASSWORD_REUSED') {
        // Por su código (BE #519), con la frase común de `auth`: la misma que dice
        // restablecer la contraseña desde el correo (antes había dos distintas)
        customToast.error(contrasena, {
          duration: 8000,
          icon: '🔑',
        });
      } else if (contrasena) {
        // El backend la rechaza con un código (BE #519): en el idioma de la app
        customToast.error(contrasena);
      } else {
        customToast.error(
          mensajeDelError(error, t('toasts.failedToUpdateSecurity')),
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const [isCancellingEmail, setIsCancellingEmail] = useState(false);
  // Uno a la vez: un doble toque no manda dos anulaciones
  const anulando = useRef(false);
  const handleCancelEmailChange = async () => {
    if (anulando.current) return;
    anulando.current = true;
    setIsCancellingEmail(true);
    try {
      await cancelEmailChangeUseCase.execute();
      await refetchUser();
      customToast.success(t('toasts.emailChangeCancelled'));
    } catch (error) {
      registraElFallo(
        'useEditProfile.error-cancelling-the-email-change',
        'Error cancelling the email change:',
        error,
      );
      customToast.error(t('toasts.failedToCancelEmailChange'));
    } finally {
      anulando.current = false;
      setIsCancellingEmail(false);
    }
  };

  return {
    handleCancelEmailChange,
    isCancellingEmail,
    // Public state
    user,
    refetchUser,
    // La misma relectura, sin llevarse lo que haya a medio escribir
    releeLaSesion,
    formData,
    isLoading,
    isSaving,
    isUpdatingRFEG,
    isRefreshing,
    isUnlinkingGoogle,
    isGoingToGoogle,
    isUnlinkingApple,
    isGoingToApple,
    sinConfirmar,
    isGoogleLinked,
    isAppleLinked,
    canUnlinkApple,
    canUnlinkGoogle,
    modoDeApple,
    confirmaConCodigo,
    codigoPedidoHaceMs,
    yaConfirmado,
    correoDeLaCuenta: user?.email,
    countries,
    isLoadingCountries,

    // Public handlers
    aliasError,
    handleInputChange,
    handleRefreshUserData,
    handleUpdateHandicapManually,
    handleUpdateHandicapRFEG,
    handleUpdateProfile,
    handleUpdateSecurity,
    handleLinkGoogle,
    isGooglePasswordOpen,
    accionDeGoogle,
    cierraContrasenaParaGoogle,
    confirmaContrasenaParaGoogle,
    pideElCodigoDeConfirmacion,
    handleUnlinkGoogle,
    proveedorDeLaVentana,
    handleLinkApple,
    handleUnlinkApple,
  };
};
