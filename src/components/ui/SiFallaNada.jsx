import { Component } from 'react';
import { registraElFallo } from '../../utils/registraElFallo';
import { esElEcoDeLaRecarga } from '../../utils/recargaPorTrozoViejo';

/**
 * Para lo accesorio: si falla (por ejemplo, la descarga de un trozo diferido
 * sin cobertura), no pinta nada y la aplicación sigue. Sin esto el fallo sube
 * hasta el límite de toda la aplicación y tapa la pantalla entera, también la
 * anotación (revisión del aviso de la mudanza, 27 nov 2026).
 *
 * El eco de la recarga por un trozo viejo no es un fallo (llega el build
 * nuevo): ni se registra ni se avisa a quien lo usa, y se pinta
 * `mientrasRecarga`.
 *
 * @param {Object} props
 * @param {string} [props.sitio] - Con qué nombre se registra el fallo
 * @param {(error: Error) => boolean|void} [props.alFallar] - Quien lo usa puede
 *   querer volver a probar (con otra `key`). Si devuelve `true`, ya se ocupa
 *   él (recarga, o lo manda a Sentry): no se registra aquí
 * @param {import('react').ReactNode} [props.mientrasRecarga]
 */
class SiFallaNada extends Component {
  constructor(props) {
    super(props);
    this.state = { fallo: false, eco: false };
  }

  static getDerivedStateFromError(error) {
    return { fallo: true, eco: esElEcoDeLaRecarga(error) };
  }

  componentDidCatch(error) {
    if (esElEcoDeLaRecarga(error)) return;
    if (this.props.alFallar?.(error) === true) return;
    registraElFallo(
      this.props.sitio ?? 'SiFallaNada',
      'Accesorio que no se pudo pintar:',
      error,
    );
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return this.state.eco ? (this.props.mientrasRecarga ?? null) : null;
  }
}

export default SiFallaNada;
