/** Injected DOM pointer — scales with page transforms during capture. */
export const CURSOR_INIT_SCRIPT = () => {
  const install = () => {
    if (document.getElementById('film-cursor')) return;
    const el = document.createElement('div');
    el.id = 'film-cursor';
    Object.assign(el.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: '28px',
      height: '28px',
      marginLeft: '-4px',
      marginTop: '-4px',
      borderRadius: '50%',
      border: '2px solid #3b1e1c',
      background: 'rgba(255,255,255,0.92)',
      boxShadow: '0 2px 8px rgba(59,30,28,0.35)',
      pointerEvents: 'none',
      zIndex: '2147483647',
      transform: 'translate(-9999px,-9999px)',
      transition: 'transform 0.05s linear',
    });
    (document.documentElement ?? document.body)?.appendChild(el);
    let x = 0;
    let y = 0;
    window.addEventListener(
      'mousemove',
      (e) => {
        x = e.clientX;
        y = e.clientY;
        el.style.transform = `translate(${x}px,${y}px)`;
      },
      true,
    );
    (window as unknown as { __filmCursorMove: (px: number, py: number) => void }).__filmCursorMove = (
      px,
      py,
    ) => {
      el.style.transform = `translate(${px}px,${py}px)`;
    };
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }
};

export async function moveCursor(page: import('playwright').Page, x: number, y: number) {
  await page.mouse.move(x, y);
  await page.evaluate(
    ([px, py]) => {
      const w = window as unknown as { __filmCursorMove?: (a: number, b: number) => void };
      w.__filmCursorMove?.(px, py);
    },
    [x, y] as const,
  );
}