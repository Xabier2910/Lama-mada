/**
 * Controles táctiles en HTML (joystick virtual + botones E / O / menú).
 * Solo se muestran en dispositivos táctiles. El estado se consulta desde world/controls.ts.
 */
import { settings } from '../core/settings';
import { bus } from '../core/events';

export const touch = {
  enabled: false,
  vx: 0,
  vy: 0,
  pressed: { e: false, o: false, menu: false },
};

let mode: 'lobby' | 'games' | 'none' = 'none';

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

export function setTouchMode(m: 'lobby' | 'games' | 'none'): void {
  mode = m;
  const el = document.getElementById('touch');
  if (!el) return;
  // el joystick y el botón E solo aparecen si están activados en Ajustes (si no, se toca el suelo para andar)
  el.classList.toggle('hidden', !touch.enabled || m !== 'lobby' || !settings.joystick);
  el.classList.toggle('games', m === 'games');
  if (m !== 'lobby') {
    touch.vx = 0;
    touch.vy = 0;
  }
}

export function consume(btn: 'e' | 'o' | 'menu'): boolean {
  const v = touch.pressed[btn];
  touch.pressed[btn] = false;
  return v;
}

export function initTouch(): void {
  touch.enabled = isTouchDevice();
  const joy = document.getElementById('joy');
  const knob = document.getElementById('joy-knob');
  if (!joy || !knob) return;
  let id: number | null = null;
  const R = 44;
  const move = (e: PointerEvent) => {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const dead = 0.25;
    touch.vx = Math.abs(dx / R) > dead ? dx / R : 0;
    touch.vy = Math.abs(dy / R) > dead ? dy / R : 0;
  };
  const end = () => {
    id = null;
    knob.style.transform = '';
    touch.vx = 0;
    touch.vy = 0;
  };
  joy.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    joy.setPointerCapture(e.pointerId);
    move(e);
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId === id) move(e);
  });
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
  const bind = (elId: string, key: 'e' | 'o' | 'menu') => {
    document.getElementById(elId)?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      touch.pressed[key] = true;
      window.dispatchEvent(new CustomEvent('touchbutton', { detail: key }));
    });
  };
  bind('btn-e', 'e');
  bind('btn-o', 'o');
  bind('btn-menu', 'menu');
  setTouchMode(mode);
  bus.on('settings', () => setTouchMode(mode));
}
