import Header from './Header';
import HeaderAuth from './HeaderAuth';
import { useSesionEnPaginaPublica } from '../../hooks/useSesionEnPaginaPublica';

/**
 * La cabecera de una página pública: con sesión, la de la aplicación, como el
 * resto de pantallas; sin ella (o mientras no se sabe), la pública con
 * «Registrarse» y «Entrar», que a quien ya tiene sesión le sobran (Agustín, 2 dic
 * 2026, en el móvil: los textos legales abiertos desde Ajustes salían con
 * ellos). De dónde sale la sesión, en `useSesionEnPaginaPublica`.
 *
 * @param {boolean} [soloMonograma] - La página ya lleva el logo grande (la
 *   portada): las dos cabeceras se quedan con el monograma. Ver `Header`
 * @param {boolean} [preguntar] - Ver `useSesionEnPaginaPublica`
 */
const CabeceraDePaginaPublica = ({
  soloMonograma = false,
  preguntar = true,
}) => {
  const user = useSesionEnPaginaPublica({ preguntar });

  return user ? (
    <HeaderAuth user={user} soloMonograma={soloMonograma} />
  ) : (
    <Header soloMonograma={soloMonograma} />
  );
};

export default CabeceraDePaginaPublica;
