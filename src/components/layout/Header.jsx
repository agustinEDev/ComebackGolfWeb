import { useState, useRef, useEffect, useId } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../ui/LanguageSwitcher';
import ConmutadorDeTema from '../ui/ConmutadorDeTema';
import MarcaDeCabecera from './MarcaDeCabecera';
import { AL_PULSAR_ENLACE, PRINCIPAL, SECUNDARIO } from '../ui/clasesDeBoton';
import { esLaPaginaDeUnEnlace } from '../../utils/rutasPublicas';
import { guardaLaEntradaPorEnlace } from '../../utils/entradaPorEnlace';
import { estadoParaElLogin } from '../../utils/vueltaTrasEntrar';

/**
 * La cabecera de las páginas públicas.
 *
 * @param {boolean} soloMonograma - la página ya enseña el nombre de la marca en
 *   grande (la portada, en su título): aquí queda el monograma solo. Lo pide la
 *   página, que es quien sabe qué pinta; la cabecera no lo deduce de la ruta
 */
const Header = ({ soloMonograma = false }) => {
  const { t } = useTranslation('common');
  const location = useLocation();
  const isLandingPage = location.pathname === '/';
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef(null);
  const botonDelMenuRef = useRef(null);
  const idDelMenu = useId();

  // En la página de un enlace de invitación, entrar o registrarse desde aquí
  // vuelve al enlace, como los botones de la página (ADR-066)
  const enUnEnlace = esLaPaginaDeUnEnlace(location.pathname);
  const apuntaLaVuelta = () => {
    if (enUnEnlace) {
      guardaLaEntradaPorEnlace({ token: location.pathname.split('/')[2] });
    }
  };
  const vueltaAlEnlace = enUnEnlace ? estadoParaElLogin(location) : undefined;

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen(!isMobileMenuOpen);
  };

  // Close mobile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(event.target)
      ) {
        setIsMobileMenuOpen(false);
      }
    };

    if (isMobileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMobileMenuOpen]);

  // Escape cierra el menú, pero solo con el foco en él o en su botón: el
  // manejador va en su envoltorio y no en `document`, para no robar el Escape a
  // otros componentes (revisión de la PR #121). Si llega aquí, el foco está en
  // el botón o DENTRO del menú, que al desaparecer lo dejaría caer al body: en
  // los dos casos acaba en el botón
  const alPulsarUnaTecla = (event) => {
    if (event.key !== 'Escape' || !isMobileMenuOpen) return;
    setIsMobileMenuOpen(false);
    botonDelMenuRef.current?.focus();
  };

  return (
    <header
      data-cabecera
      className="flex items-center justify-between whitespace-nowrap border-b border-solid border-b-gray-200 px-4 md:px-10 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] overflow-visible"
    >
      {/* La marca de la cabecera. En la portada no enlaza: ya se está en ella */}
      {isLandingPage ? (
        <div className="flex items-center" data-testid="header-logo-static">
          <MarcaDeCabecera
            titulo={t('brandMarkAlt')}
            soloMonograma={soloMonograma}
          />
        </div>
      ) : (
        <Link
          to="/"
          className="flex items-center transition-opacity hover:opacity-80"
        >
          <MarcaDeCabecera
            titulo={t('brandMarkAlt')}
            soloMonograma={soloMonograma}
          />
        </Link>
      )}

      {/* Desktop Menu — desde lg y no desde md: completa pide unos 1000 px en
          español con el monograma y el nombre en una línea (928 con el logo de
          antes), y entre medias la página se desplazaba en horizontal (FE #689) */}
      <div
        data-testid="cabecera-completa"
        className="hidden lg:flex flex-1 justify-end gap-8 ml-6"
      >
        <div className="flex items-center gap-9">
          <a
            className="text-gray-900 text-sm font-medium leading-normal"
            href="/#features"
          >
            {t('header.features')}
          </a>
          <Link
            className="text-gray-900 text-sm font-medium leading-normal"
            to="/pricing"
          >
            {t('header.pricing')}
          </Link>
          <Link
            className="text-gray-900 text-sm font-medium leading-normal"
            to="/contact"
          >
            {t('header.support')}
          </Link>
        </div>

        {/* Language Switcher */}
        <LanguageSwitcher />

        {/* El tema también se elige sin sesión (Agustín, 24 nov 2026) */}
        <ConmutadorDeTema />

        <div className="flex gap-2">
          <Link
            to="/register"
            onClick={apuntaLaVuelta}

            className={`flex min-w-[84px] max-w-[480px] items-center justify-center overflow-hidden h-10 px-4 text-sm leading-normal tracking-wide ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
          >
            <span className="truncate">{t('header.register')}</span>
          </Link>
          <Link
            to="/login"
            onClick={apuntaLaVuelta}
            state={vueltaAlEnlace}
            className={`flex min-w-[84px] max-w-[480px] items-center justify-center overflow-hidden h-10 px-4 text-sm leading-normal tracking-wide ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
          >
            <span className="truncate">{t('header.signIn')}</span>
          </Link>
        </div>
      </div>

      {/* Entre md y lg, las dos acciones a la vista, con el menú al lado (#314,
          FE #689). En el móvil van DENTRO del menú: a su lado el logo se
          encogía a dos líneas, y con la letra grande de Android ni así cabían
          (Agustín, 2 dic 2026, en el móvil y también en la web) */}
      <div
        data-testid="acciones-compactas"
        className="hidden md:flex lg:hidden items-center gap-2 ml-auto mr-2"
      >
        <Link
          to="/register"
          onClick={apuntaLaVuelta}

          className={`flex items-center justify-center h-10 px-3 text-sm tracking-wide ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
        >
          {t('header.register')}
        </Link>
        <Link
          to="/login"
          onClick={apuntaLaVuelta}
          state={vueltaAlEnlace}
          className={`flex items-center justify-center h-10 px-3 text-sm tracking-wide ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
        >
          {t('header.signInShort')}
        </Link>
      </div>

      {/* Mobile Menu Button */}
      <div
        className="lg:hidden relative"
        ref={mobileMenuRef}
        onKeyDown={alPulsarUnaTecla}
      >
        <button
          ref={botonDelMenuRef}
          type="button"
          onClick={toggleMobileMenu}
          aria-expanded={isMobileMenuOpen}
          aria-controls={isMobileMenuOpen ? idDelMenu : undefined}
          className="flex items-center justify-center w-10 h-10 rounded-lg hover:bg-gray-100 transition-colors"
          aria-label={t('header.toggleMenu')}
        >
          <svg
            className="w-6 h-6 text-gray-900"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            {isMobileMenuOpen ? (
              <path d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>

        {/* Mobile Dropdown Menu */}
        {isMobileMenuOpen && (
          <div
            id={idDelMenu}
            data-testid="mobile-menu"
            className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50"
          >
            {/* En el móvil, las dos acciones van aquí, las primeras: fuera ya
                no están. Desde md siguen en la barra y aquí sobran */}
            <div
              data-testid="acciones-en-el-menu"
              className="md:hidden flex flex-col gap-2 px-4 pt-2 pb-3 mb-2 border-b border-gray-200"
            >
              <Link
                to="/register"

                onClick={() => {
                  apuntaLaVuelta();
                  setIsMobileMenuOpen(false);
                }}
                className={`flex min-h-11 items-center justify-center px-3 py-2 text-center text-sm tracking-wide ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
              >
                {t('header.register')}
              </Link>
              <Link
                to="/login"
                state={vueltaAlEnlace}
                onClick={() => {
                  apuntaLaVuelta();
                  setIsMobileMenuOpen(false);
                }}
                className={`flex min-h-11 items-center justify-center px-3 py-2 text-center text-sm tracking-wide ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
              >
                {t('header.signInShort')}
              </Link>
            </div>
            <a
              href="/#features"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-4 py-2 text-sm text-gray-900 hover:bg-gray-100 transition-colors"
            >
              {t('header.features')}
            </a>
            <Link
              to="/pricing"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-4 py-2 text-sm text-gray-900 hover:bg-gray-100 transition-colors"
            >
              {t('header.pricing')}
            </Link>
            <Link
              to="/contact"
              onClick={() => setIsMobileMenuOpen(false)}
              className="block px-4 py-2 text-sm text-gray-900 hover:bg-gray-100 transition-colors"
            >
              {t('header.support')}
            </Link>
            <div className="border-t border-gray-200 my-2"></div>

            {/* Language Switcher - Mobile */}
            {/* En el móvil el conmutador va en el menú: en la barra, con las
                dos acciones y el menú, no cabe a 360 px */}
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <LanguageSwitcher />
              <ConmutadorDeTema />
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
