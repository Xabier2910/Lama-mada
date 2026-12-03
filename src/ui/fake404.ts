/**
 * Falso "Error 404" a pantalla completa, por encima de todo el juego (también del filtro CRT):
 * una página web normal y corriente, con fuente del sistema, a resolución real. Sin logos de marcas.
 * A los `ms` milisegundos se rompe con un glitch y se quita.
 */
const ROBOT = `<svg viewBox="0 0 220 260" width="100%" height="100%" aria-hidden="true">
  <g fill="#f1f1f1" stroke="#a0a0a0" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <g transform="rotate(-12 110 130)">
      <line x1="95" y1="38" x2="95" y2="14"/><circle cx="95" cy="10" r="6" fill="#a0a0a0"/>
      <rect x="45" y="38" width="100" height="62" rx="12"/>
      <path d="M68 58 l12 12 M80 58 l-12 12 M112 58 l12 12 M124 58 l-12 12" fill="none" stroke="#777"/>
      <rect x="35" y="108" width="120" height="110" rx="14"/>
      <rect x="62" y="132" width="66" height="34" rx="6" fill="#e2e2e2"/>
      <rect x="10" y="118" width="22" height="70" rx="10"/>
      <rect x="60" y="218" width="24" height="30" rx="8"/>
      <rect x="106" y="218" width="24" height="30" rx="8"/>
    </g>
    <rect x="160" y="150" width="54" height="20" rx="9" transform="rotate(25 187 160)"/>
    <circle cx="178" cy="232" r="6" fill="#bdbdbd"/><circle cx="198" cy="244" r="4" fill="#bdbdbd"/><circle cx="20" cy="248" r="5" fill="#bdbdbd"/>
  </g>
</svg>`;

export function showFake404(path: string, ms: number, onDone: () => void): void {
  const prevTitle = document.title;
  document.title = 'Error 404 (No encontrado)';
  const el = document.createElement('div');
  el.id = 'fake-404';
  el.innerHTML = `
    <style>
      #fake-404{position:fixed;inset:0;z-index:2147483647;background:#fff;color:#222;overflow:auto;
        font-family:arial,sans-serif;font-size:15px;line-height:1.4;-webkit-text-size-adjust:100%;
        -webkit-user-select:none;user-select:none;touch-action:none}
      #fake-404 .wrap{margin:7% auto 0;max-width:620px;min-height:220px;padding:30px 0 15px;position:relative}
      #fake-404 .text{max-width:390px}
      #fake-404 .robot{position:absolute;right:-30px;top:10px;width:230px;height:270px}
      #fake-404 p{margin:11px 0 22px;overflow:hidden}
      #fake-404 b{font-weight:bold}
      #fake-404 ins{color:#777;text-decoration:none}
      #fake-404 code{font-family:arial,sans-serif;font-size:15px}
      @media screen and (max-width:772px){#fake-404 .wrap{margin-top:0;max-width:none;padding:30px 30px 15px}#fake-404 .robot{display:none}}
      #fake-404.broken{animation:f404-glitch .55s steps(2) forwards}
      #fake-404.broken::before,#fake-404.broken::after{content:'';position:absolute;left:0;right:0;height:14px;
        background:repeating-linear-gradient(90deg,#ff4fa0 0 40px,#3ef0ff 40px 90px,#ffd24a 90px 120px,#000 120px 170px);opacity:.85}
      #fake-404.broken::before{top:30%;animation:f404-bar .2s steps(3) infinite}
      #fake-404.broken::after{top:68%;animation:f404-bar .15s steps(3) infinite reverse}
      @keyframes f404-glitch{
        0%{transform:none;filter:none}
        20%{transform:translate(-14px,4px) skewX(8deg);filter:hue-rotate(90deg) contrast(1.6)}
        40%{transform:translate(18px,-6px) skewX(-12deg);filter:invert(1)}
        60%{transform:translate(-8px,10px) scaleY(.92);filter:hue-rotate(200deg) saturate(4)}
        80%{transform:translate(6px,-3px) scaleX(1.06);filter:invert(1) contrast(2)}
        100%{transform:scale(1.02);opacity:0;filter:blur(2px)}}
      @keyframes f404-bar{0%{transform:translateX(-30px)}100%{transform:translateX(30px)}}
    </style>
    <div class="wrap">
      <div class="robot">${ROBOT}</div>
      <div class="text">
        <p><b>404.</b> <ins>Se trata de un error.</ins></p>
        <p>No se ha encontrado la URL solicitada <code>${path}</code> en este servidor. <ins>No hay más información disponible.</ins></p>
      </div>
    </div>`;
  // nada de lo que toques mientras tanto llega al juego
  const stop = (e: Event) => e.stopPropagation();
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click']) el.addEventListener(ev, stop);
  document.body.appendChild(el);
  setTimeout(() => {
    el.classList.add('broken');
    setTimeout(() => {
      el.remove();
      document.title = prevTitle;
      onDone();
    }, 560);
  }, ms);
}
