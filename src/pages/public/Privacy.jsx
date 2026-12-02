import { useTranslation } from 'react-i18next';
import CabeceraDePaginaPublica from '../../components/layout/CabeceraDePaginaPublica';
import Footer from '../../components/layout/Footer';
import VolverDeLoLegal from '../../components/layout/VolverDeLoLegal';

const SECTIONS = [
  'section1',
  'section2',
  'section3',
  'section4',
  'section5',
  'section6',
  'section7',
  'section8',
  'section9',
  'section10',
  'section11',
  'section12',
];

const Privacy = () => {
  const { t } = useTranslation('legal');

  return (
    <div
      data-fondo-de-la-pagina="blanco"
      className="relative flex h-auto min-h-screen w-full flex-col bg-white"
    >
      <div className="layout-container flex h-full grow flex-col">
        <CabeceraDePaginaPublica />
        {/* `break-words`: la dirección para borrar la cuenta y el correo no
            tienen por dónde partirse y, con la letra grande de Android,
            sacaban la página de lado (2 dic 2026) */}
        <main className="flex-1 max-w-4xl mx-auto px-4 md:px-8 py-12 w-full break-words">
          <div>
            <VolverDeLoLegal />
            <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-2">
              {t('privacy.title')}
            </h1>
            <p className="text-sm text-gray-500 mb-10">
              {t('privacy.lastUpdated')}
            </p>

            {SECTIONS.map((key) => (
              <section key={key} className="mb-8">
                <h2 className="text-xl font-semibold text-gray-900 mb-3">
                  {t(`privacy.${key}.title`)}
                </h2>
                <p className="text-gray-600 leading-relaxed whitespace-pre-line">
                  {t(`privacy.${key}.content`)}
                </p>
              </section>
            ))}
          </div>
        </main>
        <Footer />
      </div>
    </div>
  );
};

export default Privacy;
