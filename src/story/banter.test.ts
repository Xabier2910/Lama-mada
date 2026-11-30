import { describe, it, expect } from 'vitest';
import { BANTER, banterInterval, gossipChance, tableChance, taunt, reply, gossipEffect, otherThan, pick } from './banter';
import { DEFAULT_SETTINGS } from '../core/settings';

describe('piques entre colegas', () => {
  it('cada uno tiene sus motes (muchas variantes) y su forma de contestar', () => {
    for (const id of ['oier', 'lukeng', 'daniel', 'gilliguayo', 'yamu']) {
      expect(BANTER.taunts[id].length, id).toBeGreaterThanOrEqual(10);
      expect(BANTER.replies[id].length, id).toBeGreaterThanOrEqual(8);
      expect(BANTER.gossip[id].length, id).toBeGreaterThanOrEqual(3);
    }
    expect(BANTER.taunts.ibonardo.length).toBeGreaterThanOrEqual(5);
  });

  it('los motes pedidos están', () => {
    const all = (id: string) => BANTER.taunts[id].join(' ').toLowerCase() + ' ' + (BANTER.gossip[id] ?? []).join(' ').toLowerCase();
    for (const m of ['rubia', 'rizitos de oro', 'barbie de los dados', 'melena de champú']) expect(all('oier')).toContain(m);
    for (const m of ['pringao', 'largilucho', 'piernas de pollo', 'farola', 'palo de escoba']) expect(all('lukeng')).toContain(m);
    for (const m of ['gafotas', 'enano', 'gordo', 'culo de botella']) expect(all('daniel')).toContain(m);
    for (const m of ['pezones de acero', 'escoba en la cara', 'cepillo', 'melena de rockero', 'su propio dni']) expect(all('gilliguayo')).toContain(m);
    for (const m of ['fantasma', 'yamu el mentiras', 'policía']) expect(all('yamu')).toContain(m);
    for (const m of ['orejas', 'dumbo', 'arruinao']) expect(all('ibonardo')).toContain(m);
  });

  it('cada uno contesta a su estilo', () => {
    expect(BANTER.replies.oier.every((r) => r === r.toUpperCase())).toBe(true); // Oier grita
    expect(BANTER.replies.gilliguayo.filter((r) => r.includes('bigote')).length).toBeGreaterThanOrEqual(6);
    expect(BANTER.replies.yamu.some((r) => r.includes('en casa'))).toBe(true);
    expect(BANTER.replies.daniel.some((r) => /\d/.test(r))).toBe(true); // datos
  });

  it('el nivel de pique cambia la frecuencia', () => {
    expect(DEFAULT_SETTINGS.banterLevel).toBe('normal');
    expect(banterInterval('high')[1]).toBeLessThan(banterInterval('normal')[0]);
    expect(banterInterval('low')[0]).toBeGreaterThan(banterInterval('normal')[1]);
    expect(gossipChance('high')).toBeGreaterThan(gossipChance('low'));
    expect(tableChance('high')).toBeGreaterThan(tableChance('low'));
  });

  it('no repite la misma pulla dos veces seguidas', () => {
    let prev = '';
    for (let i = 0; i < 30; i++) {
      const t = taunt('oier', () => 0.3);
      expect(t).not.toBe(prev);
      prev = t;
    }
    expect(reply('lukeng')).toBeTruthy();
    expect(pick([], 'x')).toBe('');
  });

  it('meter cizaña o calmar afecta a la amistad', () => {
    expect(gossipEffect('stir')).toEqual({ speaker: 3, target: -2 });
    expect(gossipEffect('calm').target).toBeGreaterThan(0);
    expect(otherThan('oier')).not.toBe('oier');
  });
});
