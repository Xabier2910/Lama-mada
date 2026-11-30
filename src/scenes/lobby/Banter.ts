import Phaser from 'phaser';
import { rng } from '../../core/rng';
import { BANTER, banterInterval, gossipChance, taunt, reply, gossipAbout, gossipEffect, pick, otherThan, type GossipChoice } from '../../story/banter';
import { addFriendship } from '../../story/storyState';
import type { DialogChoice } from '../../story/dialogEngine';
import type { Npc } from '../../world/Npc';
import type { DayHost } from './DayCycle';

/**
 * Piques en el vestíbulo: cuando dos de la pandilla están cerca, se lanzan pullas (globos sobre la cabeza)
 * y cada uno contesta a su manera. Al hablar con uno, a veces te cuenta algo del otro y eliges:
 * meter cizaña, calmar o reírte (afecta a la amistad).
 */
export class Banter {
  private next = 0;

  constructor(private s: DayHost) {
    this.schedule(s.time.now);
  }

  private schedule(now: number): void {
    const [a, b] = banterInterval();
    this.next = now + Phaser.Math.Between(a, b);
  }

  private free(n: Npc | undefined): n is Npc {
    return !!n && !n.hidden && !n.talking && !n.leaving && !n.scripted && n.sprite.active;
  }

  update(time: number): void {
    const s = this.s;
    if (time < this.next || s.busy) return;
    this.schedule(time);
    const crew = BANTER.who.map((id) => s.npc(id)).filter((n): n is Npc => this.free(n));
    const near = (a: Npc, b: Npc, r: number) => Phaser.Math.Distance.Between(a.sprite.x, a.sprite.y, b.sprite.x, b.sprite.y) < r;
    const pairs: [Npc, Npc][] = [];
    for (const a of crew)
      for (const b of crew)
        if (a !== b && near(a, b, 180) && Phaser.Math.Distance.Between(s.player.x, s.player.y, a.sprite.x, a.sprite.y) < 240) pairs.push([a, b]);
    if (!pairs.length) return;
    const [from, to] = pairs[Math.floor(rng.next() * pairs.length)];
    this.exchange(from, to);
  }

  /** Pulla y respuesta, cada uno a su manera. */
  exchange(from: Npc, to: Npc): void {
    const s = this.s;
    from.faceTowards(to.sprite.x, to.sprite.y);
    from.say(taunt(to.id), 3200);
    if (from.id === 'oier') from.cheer('');
    s.time.delayedCall(2100, () => {
      if (!this.free(to)) return;
      to.faceTowards(from.sprite.x, from.sprite.y);
      to.say(reply(to.id), 3400);
      // Oier se pica y salta; Gilliguayo se acaricia el bigote; Yamu asiente tan tranquilo
      if (to.id === 'oier') to.cheer('');
      else to.talkAnim();
    });
  }

  /** Antes de hablar con uno de la pandilla: a veces te cuenta algo de otro. Devuelve true si se encarga. */
  beforeTalk(id: string, talk: () => void): boolean {
    const s = this.s;
    if (!BANTER.who.includes(id) || s.tutorialActive() || rng.next() > gossipChance()) return false;
    const target = otherThan(id, Object.keys(BANTER.gossip));
    if (!target) return false;
    const choices: DialogChoice[] = BANTER.gossipChoices.map((c) => ({
      t: c.t,
      actions: [{ do: 'event', name: c.stir ? 'gossip_stir' : c.calm ? 'gossip_calm' : 'gossip_laugh' }],
    }));
    s.openDialog({ lines: [{ s: id, t: gossipAbout(target) }], choices }, (out) => {
      const ev = out.events.find((e) => e.startsWith('gossip_'));
      const choice = (ev?.slice('gossip_'.length) ?? 'laugh') as GossipChoice;
      const fx = gossipEffect(choice);
      if (fx.speaker) addFriendship(id, fx.speaker);
      if (fx.target) addFriendship(target, fx.target);
      s.openDialog({ lines: [{ s: id, t: pick(BANTER.gossipAfter[choice], `ga:${choice}`) }] }, () => {
        // si has metido cizaña y el otro está aquí, va a decírselo a la cara
        const a = s.npc(id);
        const b = s.npc(target);
        if (choice === 'stir' && this.free(a) && this.free(b)) s.time.delayedCall(600, () => this.exchange(a, b));
        s.time.delayedCall(80, talk);
      });
    });
    return true;
  }
}
