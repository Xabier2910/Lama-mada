/** Música chiptune (se completa en la fase de pulido). */
export type TrackName = 'title' | 'lobby' | 'tables' | 'bar' | 'basement' | 'vip' | 'tension' | 'ending' | 'sad';

let current: TrackName | null = null;

export function playMusic(name: TrackName | null): void {
  current = name;
}

export function currentTrack(): TrackName | null {
  return current;
}
