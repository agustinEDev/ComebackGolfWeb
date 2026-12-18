/** `appendUserAgent` de capacitor.config.json en el repositorio ComebackGolfApp */
const MARCA_DE_LA_APP_NATIVA = /(^|\s)ComebackGolfApp(\/\S*)?(\s|$)/;

/**
 * La app de las tiendas (ComebackGolfApp, Capacitor), y solo ella: no la
 * instalada desde la web. Quien la necesita distinguir es la ida a Google
 * (ADR-014), que alli sale al navegador del sistema y vuelve por un App Link.
 * Falsificar la marca no da nada: cambia donde guarda ESE navegador su propio
 * nonce y su propio verifier, y con que direccion de vuelta pide SU codigo.
 */
export function esLaAppDeLasTiendas() {
  return MARCA_DE_LA_APP_NATIVA.test(navigator.userAgent);
}

/**
 * La app de las tiendas en Android: su WebView (140 o más, con
 * `viewport-fit=cover`) va de borde a borde, y la barra de estado y la de
 * navegación son transparentes sobre la página. Solo ahí se pintan las franjas
 * del fondo bajo ellas (`FranjasDelSistema`, 2 dic 2026). En el iPhone
 * instalado la barra de estado la pinta el sistema (`status-bar-style`
 * `default`), y en el navegador, el navegador.
 */
export function esLaAppDeAndroid() {
  return esLaAppDeLasTiendas() && /Android/i.test(navigator.userAgent);
}

/**
 * Si es un iPhone, un iPad o un iPod (cualquier navegador: en iOS todos son
 * WebKit). iPadOS 13+ se declara MacIntel, de ahi lo del touch.
 */
export function esDispositivoIOS() {
  const ua = navigator.userAgent;
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    ((/macintosh/i.test(ua) || navigator.platform === 'MacIntel') &&
      navigator.maxTouchPoints > 1)
  );
}

/**
 * Detecta si la aplicacion corre instalada (standalone) en lugar de en una
 * pestana del navegador: la de las tiendas, por su marca en el userAgent, o la
 * instalada desde la web.
 *
 * `display-mode: standalone` cubre Android y escritorio. iOS no lo implementa
 * de forma fiable y expone `navigator.standalone` en su lugar, asi que alli se
 * mira SOLO eso: no valen los dos a la vez, porque los navegadores de iOS
 * basados en WebView —Chrome— dicen que si a `display-mode` estando en una
 * pestana normal.
 */
export function detectStandalone() {
  const ua = navigator.userAgent;

  // La app de las tiendas (ComebackGolfApp, Capacitor) carga esta web en un
  // WebView y añade su marca al userAgent. Va primero: su WebView lleva `; wv)`,
  // la marca de las vistas incrustadas de otras aplicaciones, no casa con
  // `display-mode: standalone` y en iOS tiene `navigator.standalone` a false.
  // Solo como palabra suelta. Falsificarla no da acceso a nada: aqui cambia lo
  // que ve quien lo hace, y en el back la cabecera X-App-Mode que de aqui sale
  // solo separa el dispositivo y le pone nombre en la lista de dispositivos y en
  // los avisos por correo. Cualquiera podia mandarla ya a mano
  if (MARCA_DE_LA_APP_NATIVA.test(ua)) return true;
  const esIOS = esDispositivoIOS();

  // En iOS SOLO vale `navigator.standalone`: los navegadores basados en WebView
  // —Chrome en iOS— dicen que si a `display-mode: standalone` estando en una
  // pestana normal, y con el OR de antes cualquiera de ellos pasaba por
  // aplicacion instalada. Fuera de iOS es al reves: `navigator.standalone` no
  // existe y manda `display-mode`.
  if (esIOS) return window.navigator.standalone === true;

  // El mismo enredo que Chrome en iOS, en Android: los navegadores incrustados
  // en otras aplicaciones —Instagram, Facebook— van sobre WebView, no pintan
  // barra de direcciones y pueden decir que si a `display-mode: standalone`. Sin
  // esto, quien abriera el enlace desde ahi teniendo sesion no llegaria a ver la
  // portada nunca. `; wv` es la marca del WebView de Android; los demas anaden
  // su propia etiqueta al userAgent.
  const enOtraAplicacion =
    /;\s?wv\)|FBAN|FBAV|Instagram|Line\/|MicroMessenger|Twitter/i.test(ua);
  if (enOtraAplicacion) return false;

  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  );
}

/**
 * A dónde se vuelve sin sesión, al cerrarla: la puerta de entrada del sitio en
 * que se está. En las apps (la de las tiendas y la web instalada), su portada,
 * `/start`; en el navegador, la portada web. Dentro de las apps la portada web
 * solo se ve pidiéndola («Qué es Comeback Golf»): aterrizar en ella al salir,
 * con su botón de crear cuenta, era como haber salido de la app (Agustín, en el
 * iPhone, 1 dic 2026).
 * @returns {'/start'|'/'}
 */
export const inicioSinSesion = () => inicioSegun(detectStandalone());

/**
 * La misma regla, para quien ya sabe si está en una app (`useStandalone`, que
 * reacciona si cambia): una sola, para que «Volver» y cerrar sesión no se
 * separen.
 * @param {boolean} enLaApp
 * @returns {'/start'|'/'}
 */
export const inicioSegun = (enLaApp) => (enLaApp ? '/start' : '/');

/**
 * La marca con que «Qué es Comeback Golf» lleva a la landing: dentro de las
 * apps es el ÚNICO camino a ella, y la landing manda a la portada de las apps
 * a quien llegue sin esta marca. Va en el `state` de la navegación, que el
 * navegador guarda con la entrada del historial: sobrevive a una recarga.
 */
export const DESDE_LA_PORTADA_DE_LAS_APPS = Object.freeze({
  desdeLaPortadaDeLasApps: true,
});
