// Web Animations API 기반 정글 유적 황금 FX 엔진
const FX_KEY = 'arnak-fx-on';

let fxEnabled = true;
try {
  fxEnabled = localStorage.getItem(FX_KEY) !== '0';
} catch {
  fxEnabled = true;
}

export function isFxOn(): boolean {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return fxEnabled;
}

export function setFxOn(on: boolean): void {
  fxEnabled = on;
  try {
    localStorage.setItem(FX_KEY, on ? '1' : '0');
  } catch {
    /* 무시 */
  }
}

function ensureFxLayer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById('arnak-fx-layer');
  if (!el) {
    el = document.createElement('div');
    el.id = 'arnak-fx-layer';
    document.body.appendChild(el);
  }
  return el;
}

export function flyCardEffect(
  fromEl: HTMLElement | null,
  toEl: HTMLElement | null,
  imgSrc: string,
): void {
  if (!isFxOn() || !fromEl || !toEl) return;
  const layer = ensureFxLayer();
  if (!layer) return;

  const r1 = fromEl.getBoundingClientRect();
  const r2 = toEl.getBoundingClientRect();
  if (r1.width <= 0 || r2.width <= 0) return;

  const ghost = document.createElement('img');
  ghost.src = imgSrc;
  ghost.alt = '';
  ghost.className = 'ak-fx-ghost';
  ghost.style.left = `${r1.left}px`;
  ghost.style.top = `${r1.top}px`;
  ghost.style.width = `${r1.width}px`;
  ghost.style.height = `${r1.height}px`;
  layer.appendChild(ghost);

  const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2);
  const dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);

  const anim = ghost.animate(
    [
      { transform: 'translate(0, 0) scale(1)', opacity: 0.96 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 26}px) scale(0.92) rotate(6deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.45) rotate(-5deg)`, opacity: 0 },
    ],
    { duration: 420, easing: 'cubic-bezier(0.22, 0.85, 0.36, 1)', fill: 'forwards' },
  );
  anim.onfinish = () => ghost.remove();
  anim.oncancel = () => ghost.remove();
}

export function spawnBurstEffect(
  targetEl: HTMLElement | null,
  text: string,
  color = '#facc15',
  major = false,
): void {
  if (!isFxOn() || !targetEl) return;
  const layer = ensureFxLayer();
  if (!layer) return;

  const rect = targetEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  const ring = document.createElement('div');
  ring.className = 'ak-fx-ring';
  ring.style.left = `${cx}px`;
  ring.style.top = `${cy}px`;
  ring.style.borderColor = color;
  layer.appendChild(ring);
  setTimeout(() => ring.remove(), 600);

  const label = document.createElement('div');
  label.className = `ak-fx-float ${major ? 'is-major' : ''}`;
  label.textContent = text;
  label.style.left = `${cx}px`;
  label.style.top = `${cy}px`;
  label.style.color = color;
  layer.appendChild(label);
  setTimeout(() => label.remove(), 950);

  const sparkCount = major ? 12 : 6;
  for (let i = 0; i < sparkCount; i += 1) {
    const sp = document.createElement('div');
    sp.className = 'ak-fx-spark';
    const angle = (Math.PI * 2 * i) / sparkCount;
    const dist = (major ? 46 : 28) + Math.random() * 14;
    sp.style.left = `${cx}px`;
    sp.style.top = `${cy}px`;
    sp.style.background = color;
    sp.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    sp.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    layer.appendChild(sp);
    setTimeout(() => sp.remove(), 580);
  }
}
