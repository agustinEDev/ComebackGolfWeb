import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Safe areas (FE #308).
 *
 * Installed as a standalone PWA there is no browser chrome, so anything that
 * reaches a screen edge sits under the status bar or the home indicator on a
 * notched device. These are file-level assertions on purpose: jsdom always
 * resolves `env(safe-area-inset-*)` to 0 and has no notion of standalone mode,
 * so the only thing that can be pinned in a unit test is that the declarations
 * are still there. The visual result has to be checked on a real device.
 */

const read = (relativePath) =>
  readFileSync(resolve(process.cwd(), relativePath), 'utf8');

describe('safe areas', () => {
  it('opts the viewport into the display cutout', () => {
    const html = read('index.html');
    const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)?.[1];

    // Without this every env(safe-area-inset-*) below resolves to 0
    expect(viewport).toContain('viewport-fit=cover');
  });

  it('pads the body against the side insets', () => {
    const css = read('src/index.css');

    expect(css).toContain('padding-left: env(safe-area-inset-left, 0px)');
    expect(css).toContain('padding-right: env(safe-area-inset-right, 0px)');
  });

  it.each([
    ['src/components/layout/Header.jsx', 'env(safe-area-inset-top)'],
    ['src/components/layout/HeaderAuth.jsx', 'env(safe-area-inset-top)'],
    ['src/components/layout/Footer.jsx', 'env(safe-area-inset-bottom)'],
    ['src/components/ui/InstallBanner.jsx', 'env(safe-area-inset-bottom)'],
    ['src/components/layout/BottomNav.jsx', 'env(safe-area-inset-bottom)'],
    [
      'src/components/scoring/ScoreInputPanel.jsx',
      'env(safe-area-inset-bottom)',
    ],
    [
      'src/components/quick_match/HandicapInputPanel.jsx',
      'env(safe-area-inset-bottom)',
    ],
    [
      'src/components/golf_course/GolfCourseForm.jsx',
      'env(safe-area-inset-bottom)',
    ],
    // The Android store app goes edge to edge with a WebView from 140 on: the
    // status bar is drawn over the page, so screens without a header have to
    // keep clear of it (1 Dec 2026). On the installed iPhone app the top inset
    // is 0, which is why these were never seen
    ['src/components/auth/MarcoDeAcceso.jsx', 'env(safe-area-inset-top)'],
    ['src/pages/AcceptTerms.jsx', 'env(safe-area-inset-top)'],
    ['src/pages/CompleteProfile.jsx', 'env(safe-area-inset-top)'],
    ['src/components/ui/ModalShell.jsx', 'env(safe-area-inset-top)'],
    ['src/components/layout/BarraDeCarga.jsx', 'env(safe-area-inset-top)'],
    // The banners above the header: the first thing on the page keeps clear
    // of the status bar; the offline one is shown on the course (review)
    ['src/components/ui/AvisoSinConexion.jsx', 'env(safe-area-inset-top)'],
    [
      'src/components/ui/AvisoTerminosPendientes.jsx',
      'env(safe-area-inset-top)',
    ],
    ['src/components/admin/hoyos/RevisarHoyo.jsx', 'env(safe-area-inset-top)'],
  ])('%s keeps its inset padding', (path, inset) => {
    expect(read(path)).toContain(inset);
  });

  it('with a banner on top, the header does not keep the status bar clear again', () => {
    const css = read('src/index.css');
    // The banner marks itself; the header under it drops its inset
    expect(css).toMatch(
      /body:has\(\[data-aviso-arriba\]\) header\[data-cabecera\]\s*\{\s*padding-top:\s*0\.75rem;/,
    );
    for (const aviso of [
      'src/components/ui/AvisoSinConexion.jsx',
      'src/components/ui/AvisoTerminosPendientes.jsx',
    ])
      expect(read(aviso)).toContain('data-aviso-arriba');
    for (const cabecera of [
      'src/components/layout/Header.jsx',
      'src/components/layout/HeaderAuth.jsx',
    ])
      expect(read(cabecera)).toContain('data-cabecera');
  });

  it('with two banners, only the first keeps the status bar clear', () => {
    expect(read('src/index.css')).toMatch(
      /\[data-aviso-arriba\] ~ \[data-aviso-arriba\]\s*\{\s*padding-top:\s*0\.5rem;/,
    );
  });

  it.each([
    'src/components/friend/AddFriendModal.jsx',
    'src/components/invitation/SendInvitationModal.jsx',
    'src/components/scoring/mapa/GuiaParaMarcar.jsx',
  ])('%s: its maximum height leaves the bars out', (path) => {
    const texto = read(path);
    expect(texto).not.toContain('max-h-[calc(100dvh-2rem)]');
    expect(texto).toContain(
      'max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]',
    );
  });

  it.each([
    ['src/pages/AcceptTerms.jsx', 'pb-[max(1rem,env(safe-area-inset-bottom))]'],
    [
      'src/pages/CompleteProfile.jsx',
      'pb-[max(1rem,env(safe-area-inset-bottom))]',
    ],
    [
      'src/components/ui/ModalShell.jsx',
      'pb-[max(2rem,env(safe-area-inset-bottom))]',
    ],
  ])(
    '%s: the bottom is the larger of its margin and the navigation bar',
    (path, clase) => {
      // Not a sum: on the installed iPhone app the home indicator is already
      // close to the margin, so it barely changes; on Android with the
      // three-button bar the end is no longer under it (review)
      expect(read(path)).toContain(clase);
    },
  );

  it('centred dialogs are centred below the status bar, not over it', () => {
    // A dialog at its maximum height, centred over the whole screen, could
    // reach under a tall status bar (CodeRabbit). Only the top: on the
    // installed iPhone app it is 0 and nothing moves
    const shell = read('src/components/ui/ModalShell.jsx');
    expect(shell).toContain("'items-center pt-[env(safe-area-inset-top)]'");
  });

  it('the hole review panel beside the map keeps clear of the status bar', () => {
    expect(read('src/components/admin/hoyos/RevisarHoyo.jsx')).toContain(
      'md:pt-[calc(1rem+env(safe-area-inset-top))]',
    );
  });
});
