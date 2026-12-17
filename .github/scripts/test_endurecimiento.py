"""
Guardianes de lo que se endureció tras la re-auditoría del 16 nov 2026. Solo librería
estándar, como el resto de tests de esta carpeta:

  python3 -m unittest discover -s .github/scripts -p "test_*.py"

- P-07: `security.txt` (RFC 9116), para que quien encuentre un fallo sepa a quién
  avisar. Caduca: este test falla cuando ya ha caducado (un security.txt caducado no
  vale); el aviso para renovarlo con tiempo es aparte, para no parar un hotfix.
- INF-12: Dependabot espera unos días antes de proponer una versión recién publicada, y
  las imágenes del Dockerfile (las del Kind) van fijadas por digest y vigiladas.
"""

import re
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]


def _campos_de_security_txt() -> dict[str, list[str]]:
    texto = (RAIZ / "public" / ".well-known" / "security.txt").read_text(encoding="utf-8")
    campos: dict[str, list[str]] = {}
    for linea in texto.splitlines():
        if linea and not linea.startswith("#"):
            nombre, _, valor = linea.partition(":")
            campos.setdefault(nombre.strip().lower(), []).append(valor.strip())
    return campos


def _bloques_de_dependabot() -> list[str]:
    texto = (RAIZ / ".github" / "dependabot.yml").read_text(encoding="utf-8")
    return re.split(r"\n  - package-ecosystem:", texto)[1:]


class TestSecurityTxt(unittest.TestCase):
    def test_says_how_to_report_and_where_it_lives(self):
        campos = _campos_de_security_txt()
        self.assertEqual(campos["contact"], ["mailto:hola@comebackgolf.com"])
        # Se sirve en los dos dominios: cada uno tiene que estar entre los Canonical
        # (RFC 9116 §2.5.2), o los validadores dan por no válido el del viejo
        self.assertEqual(
            campos["canonical"],
            [
                "https://www.comebackgolf.com/.well-known/security.txt",
                "https://www.rydercupfriends.com/.well-known/security.txt",
            ],
        )

    def test_has_not_expired(self):
        caduca = datetime.fromisoformat(_campos_de_security_txt()["expires"][0])
        self.assertGreater(
            caduca,
            datetime.now(UTC),
            "Renovar Expires en public/.well-known/security.txt (máximo un año)",
        )

    def test_expires_at_most_a_year_ahead(self):
        caduca = datetime.fromisoformat(_campos_de_security_txt()["expires"][0])
        self.assertLess(caduca, datetime.now(UTC) + timedelta(days=366))


# El App Link de la app de Android (ADR-014): Android solo deja que la app recoja la vuelta
# de Google en https://www.comebackgolf.com/auth/google/app-callback si este fichero dice
# que el dominio confía en ella. Van las huellas de la clave con la que firma Google Play
# (la actual, la poscuántica y la anterior) y la de la clave de subida (una versión
# firmada en el Mac e instalada por cable). Son huellas públicas de certificados.
HUELLAS_DE_LA_APP = {
    "C5:BC:1C:D2:4A:01:C1:B8:1D:91:1B:B6:26:7D:33:84:DA:B4:20:C6:89:A5:8B:E5:92:31:1D:09:E7:2F:68:78",
    "B3:C6:02:03:7D:D7:AF:99:05:60:2F:23:D5:85:2F:D7:02:E2:54:97:62:4B:2C:B9:02:C8:46:70:C5:14:51:1A",
    "1F:7F:C3:4A:B9:E2:95:49:BE:69:B4:AC:D5:34:41:96:B0:EB:55:63:4E:D6:AF:0D:C4:35:92:1A:B5:50:95:F4",
    "97:13:DC:AB:72:C8:FD:B6:A8:8C:92:07:8A:93:64:E6:F0:1F:98:42:90:41:2F:96:40:38:3E:35:D9:E4:EA:3D",
}


class TestAssetLinks(unittest.TestCase):
    def _declaraciones(self):
        import json

        ruta = RAIZ / "public" / ".well-known" / "assetlinks.json"
        return json.loads(ruta.read_text(encoding="utf-8"))

    def test_trusts_only_the_comeback_golf_app_for_its_links(self):
        declaraciones = self._declaraciones()
        self.assertEqual(len(declaraciones), 1)
        (unica,) = declaraciones
        # Solo abrir enlaces: nada de compartir credenciales con la app
        self.assertEqual(unica["relation"], ["delegate_permission/common.handle_all_urls"])
        self.assertEqual(unica["target"]["namespace"], "android_app")
        self.assertEqual(unica["target"]["package_name"], "com.comebackgolf.app")

    def test_lists_the_play_and_upload_fingerprints_and_nothing_else(self):
        (unica,) = self._declaraciones()
        huellas = unica["target"]["sha256_cert_fingerprints"]
        self.assertEqual(set(huellas), HUELLAS_DE_LA_APP)
        self.assertEqual(len(huellas), len(HUELLAS_DE_LA_APP))
        for huella in huellas:
            self.assertRegex(huella, r"^([0-9A-F]{2}:){31}[0-9A-F]{2}$")


class TestAppleAppSiteAssociation(unittest.TestCase):
    # El regreso de Google en la app de iOS usa ASWebAuthenticationSession con una vuelta
    # https (iOS 17.4+), y eso exige que el dominio declare la app en «webcredentials».
    # Y la app 1.3 abre lo compartido (/c/) y las invitaciones (/i/) con Universal Links:
    # solo esas dos rutas, así que las vueltas de entrar de la web siguen en Safari
    # (ComebackGolfApp, docs/ios-google-sign-in.md)
    APP = "K3ZB78KK3A.com.comebackgolf.app"

    def _datos(self):
        import json

        ruta = RAIZ / "public" / ".well-known" / "apple-app-site-association"
        return json.loads(ruta.read_text(encoding="utf-8"))

    def test_keeps_the_webcredentials_of_the_ios_app(self):
        self.assertEqual(self._datos()["webcredentials"], {"apps": [self.APP]})

    def test_the_app_opens_only_shares_and_invitations(self):
        datos = self._datos()
        self.assertEqual(set(datos), {"webcredentials", "applinks"})
        (detalle,) = datos["applinks"]["details"]
        self.assertEqual(detalle["appIDs"], [self.APP])
        self.assertEqual([c["/"] for c in detalle["components"]], ["/c/*", "/i/*"])
        # Ni exclusiones ni consultas: solo la ruta (y su comentario)
        for componente in detalle["components"]:
            self.assertLessEqual(set(componente), {"/", "comment"})

    def test_is_served_as_json(self):
        # Sin extensión, el Static Site de Render lo serviría con otro tipo: la cabecera
        # va en las reglas del sitio (docs/RENDER_SETUP.md) y en el nginx del Kind
        nginx = (RAIZ / "nginx.conf").read_text(encoding="utf-8")
        self.assertIn("location = /.well-known/apple-app-site-association", nginx)
        # Solo su bloque (hasta la primera «}»), y con default_type: otro add_header de
        # Content-Type daría la cabecera dos veces
        bloque = nginx.split("location = /.well-known/apple-app-site-association", 1)[1]
        bloque = bloque.split("}", 1)[0]
        self.assertRegex(bloque, r"\n\s*default_type\s+application/json;")
        self.assertNotRegex(bloque, r"Content-Type")
        # Si faltara, un 404 limpio y no la página de la app
        self.assertIn("error_page 404 = @asset_404;", bloque)


class TestServiceWorker(unittest.TestCase):
    def test_does_not_answer_well_known_files_with_the_app(self):
        # Con la app instalada, el service worker contesta cualquier navegación con el
        # index.html salvo lo que esté en esta lista: security.txt tiene que llegar
        config = (RAIZ / "vite.config.js").read_text(encoding="utf-8")
        lista = config.split("navigateFallbackDenylist:", 1)[1].split("]", 1)[0]
        self.assertIn(r"/^\/\.well-known\//", lista)


class TestDependabot(unittest.TestCase):
    def test_every_ecosystem_waits_before_proposing_a_new_release(self):
        bloques = _bloques_de_dependabot()
        self.assertTrue(bloques)
        for bloque in bloques:
            ecosistema = bloque.split("\n", 1)[0].strip()
            dias = re.search(r"\n    cooldown:\n      default-days: (\d+)", bloque)
            self.assertIsNotNone(dias, f"{ecosistema} sin cooldown")
            self.assertGreaterEqual(int(dias.group(1)), 3, ecosistema)

    def test_the_dockerfile_images_are_watched(self):
        self.assertTrue(
            any(b.split("\n", 1)[0].strip() == '"docker"' for b in _bloques_de_dependabot())
        )


class TestDockerfile(unittest.TestCase):
    def test_each_base_image_is_pinned_by_digest(self):
        texto = (RAIZ / "Dockerfile").read_text(encoding="utf-8")
        imagenes = re.findall(r"^FROM\s+(\S+)", texto, flags=re.MULTILINE)
        self.assertTrue(imagenes)
        for imagen in imagenes:
            self.assertRegex(imagen, r"@sha256:[0-9a-f]{64}$", imagen)


if __name__ == "__main__":
    unittest.main()
