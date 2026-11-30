import { t } from '../core/i18n';

/** Ventanas HTML para entrada de texto (nombre, código de importación) y para mostrar el código de exportación. */
const root = () => document.getElementById('modal')!;

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

export function isModalOpen(): boolean {
  return !root().classList.contains('hidden');
}

function open(html: string): HTMLElement {
  const r = root();
  r.innerHTML = `<div class="box">${html}</div>`;
  r.classList.remove('hidden');
  return r;
}

function close(): void {
  const r = root();
  r.classList.add('hidden');
  r.innerHTML = '';
}

/** Pide un texto. Devuelve null si se cancela. */
export function promptText(message: string, initial = '', opts: { multiline?: boolean; maxLength?: number } = {}): Promise<string | null> {
  return new Promise((resolve) => {
    const field = opts.multiline
      ? `<textarea id="m-in" spellcheck="false">${esc(initial)}</textarea>`
      : `<input id="m-in" type="text" maxlength="${opts.maxLength ?? 16}" value="${esc(initial)}" autocomplete="off" />`;
    const r = open(`<p>${esc(message)}</p>${field}<div class="msg" id="m-msg"></div>
      <div class="row"><button id="m-cancel">${t('common.cancel')}</button><button id="m-ok">${t('common.ok')}</button></div>`);
    const input = r.querySelector('#m-in') as HTMLInputElement | HTMLTextAreaElement;
    const done = (v: string | null) => {
      close();
      resolve(v);
    };
    r.querySelector('#m-ok')!.addEventListener('click', () => done(input.value));
    r.querySelector('#m-cancel')!.addEventListener('click', () => done(null));
    input.addEventListener('keydown', (e) => {
      const ke = e as KeyboardEvent;
      ke.stopPropagation();
      if (ke.key === 'Enter' && !opts.multiline) done(input.value);
      if (ke.key === 'Escape') done(null);
    });
    setTimeout(() => {
      input.focus();
      if (input instanceof HTMLInputElement) input.select();
    }, 30);
  });
}

/** Muestra un texto largo (código de exportación) con botón de copiar. */
export function showCode(message: string, code: string): Promise<void> {
  return new Promise((resolve) => {
    const r = open(`<p>${esc(message)}</p><textarea id="m-in" readonly spellcheck="false">${esc(code)}</textarea>
      <div class="msg" id="m-msg"></div>
      <div class="row"><button id="m-copy">${t('common.copy')}</button><button id="m-ok">${t('common.close')}</button></div>`);
    const ta = r.querySelector('#m-in') as HTMLTextAreaElement;
    r.querySelector('#m-copy')!.addEventListener('click', async () => {
      ta.select();
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        document.execCommand('copy');
      }
      (r.querySelector('#m-msg') as HTMLElement).textContent = t('common.copied');
    });
    r.querySelector('#m-ok')!.addEventListener('click', () => {
      close();
      resolve();
    });
  });
}
