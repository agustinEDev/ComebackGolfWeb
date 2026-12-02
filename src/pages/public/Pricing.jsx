import { useNavigate } from 'react-router';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import CabeceraDePaginaPublica from '../../components/layout/CabeceraDePaginaPublica';
import Footer from '../../components/layout/Footer';
import { useEntryMotion } from '../../hooks/useEntryMotion';
import {
  fadeInUp,
  slideUp,
  staggerContainer,
  getEntryProps,
  getRevealProps,
} from '../../utils/animations';
import {
  AL_PULSAR_BOTON,
  NO_DISPONIBLE,
  PRINCIPAL,
} from '../../components/ui/clasesDeBoton';

const FREE_FEATURES = [
  'competitions',
  'players',
  'scheduling',
  'scoring',
  'teams',
  'courses',
  'bilingual',
];
const PRO_FEATURES = [
  'everything',
  'players',
  'statistics',
  'export',
  'branding',
  'priority',
];
const ENTERPRISE_FEATURES = [
  'everything',
  'unlimited',
  'multi',
  'api',
  'sso',
  'dedicated',
];

const Pricing = () => {
  const { t } = useTranslation('pricing');
  const navigate = useNavigate();
  const { animateEntry, animateOnScroll } = useEntryMotion();

  // Hero and plan cards are above the fold: transform only, never opacity
  const entryProps = getEntryProps(animateEntry);

  return (
    <div
      data-fondo-de-la-pagina="blanco"
      className="relative flex h-auto min-h-screen w-full flex-col bg-white"
    >
      <div className="layout-container flex h-full grow flex-col">
        <CabeceraDePaginaPublica />
        <main className="flex-1">
          {/* Hero */}
          <motion.div
            {...entryProps}
            variants={staggerContainer}
            className="max-w-7xl mx-auto px-4 md:px-8 pt-16 pb-12 text-center"
          >
            <motion.h1
              variants={slideUp}
              className="text-3xl md:text-5xl font-bold text-gray-900 mb-4"
            >
              {t('title')}
            </motion.h1>
            <motion.p
              variants={slideUp}
              className="text-lg text-gray-600 max-w-2xl mx-auto"
            >
              {t('subtitle')}
            </motion.p>
          </motion.div>

          {/* Pricing Cards */}
          <div className="max-w-7xl mx-auto px-4 md:px-8 pb-16">
            <motion.div
              {...entryProps}
              variants={staggerContainer}
              className="grid grid-cols-1 md:grid-cols-3 gap-8"
            >
              {/* Free Plan */}
              <motion.div
                variants={slideUp}
                className="border-2 border-primary rounded-2xl p-8 relative"
              >
                <h3 className="text-xl font-bold text-gray-900 mb-2">
                  {t('free.name')}
                </h3>
                <p className="text-gray-600 text-sm mb-4">
                  {t('free.description')}
                </p>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-gray-900">
                    {t('free.price')}
                  </span>
                  <span className="text-gray-500 ml-2">{t('free.period')}</span>
                </div>
                <button
                  onClick={() => navigate('/register')}
                  className={`w-full py-3 px-4 mb-8 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
                >
                  {t('free.cta')}
                </button>
                <ul className="space-y-3">
                  {FREE_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
                      <span className="text-sm text-gray-700">
                        {t(`free.features.${feature}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </motion.div>

              {/* Pro Plan */}
              <motion.div
                variants={slideUp}
                className="border border-gray-200 rounded-2xl p-8 relative opacity-60"
              >
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-gray-400 text-white text-xs font-bold px-3 py-1 rounded-full">
                    {t('pro.badge')}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">
                  {t('pro.name')}
                </h3>
                <p className="text-gray-600 text-sm mb-4">
                  {t('pro.description')}
                </p>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-gray-900">
                    {t('pro.price')}
                  </span>
                  <span className="text-gray-500 ml-2">{t('pro.period')}</span>
                </div>
                <button
                  disabled
                  className={`w-full py-3 px-4 mb-8 ${NO_DISPONIBLE}`}
                >
                  {t('pro.cta')}
                </button>
                <ul className="space-y-3">
                  {PRO_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" />
                      <span className="text-sm text-gray-500">
                        {t(`pro.features.${feature}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </motion.div>

              {/* Enterprise Plan */}
              <motion.div
                variants={slideUp}
                className="border border-gray-200 rounded-2xl p-8 relative opacity-60"
              >
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-gray-400 text-white text-xs font-bold px-3 py-1 rounded-full">
                    {t('enterprise.badge')}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">
                  {t('enterprise.name')}
                </h3>
                <p className="text-gray-600 text-sm mb-4">
                  {t('enterprise.description')}
                </p>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-gray-900">
                    {t('enterprise.price')}
                  </span>
                  <span className="text-gray-500 ml-2">
                    {t('enterprise.period')}
                  </span>
                </div>
                <button
                  disabled
                  className={`w-full py-3 px-4 mb-8 ${NO_DISPONIBLE}`}
                >
                  {t('enterprise.cta')}
                </button>
                <ul className="space-y-3">
                  {ENTERPRISE_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" />
                      <span className="text-sm text-gray-500">
                        {t(`enterprise.features.${feature}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </motion.div>
          </div>

          {/* Bottom CTA */}
          <div className="bg-gray-50 py-16">
            <div className="max-w-3xl mx-auto px-4 md:px-8 text-center">
              <motion.h2
                {...getRevealProps(animateOnScroll)}
                variants={fadeInUp}
                className="text-2xl md:text-3xl font-bold text-gray-900 mb-4"
              >
                {t('bottomCta.title')}
              </motion.h2>
              <p className="text-gray-600 mb-8">{t('bottomCta.subtitle')}</p>
              <button
                onClick={() => navigate('/register')}
                className={`py-3 px-8 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
              >
                {t('bottomCta.button')}
              </button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    </div>
  );
};

export default Pricing;
