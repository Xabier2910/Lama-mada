/** Parte un texto en líneas de como mucho `maxWidth` px (fuente monoespaciada de `size` px). */
export function wrapLines(text: string, maxWidth: number, size: number): string[] {
  const max = Math.max(1, Math.floor(maxWidth / size));
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      let w = word;
      while (w.length > max) {
        // palabra más larga que la línea: se corta
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(w.slice(0, max));
        w = w.slice(max);
      }
      if (!line) line = w;
      else if (line.length + 1 + w.length <= max) line += ' ' + w;
      else {
        out.push(line);
        line = w;
      }
    }
    out.push(line);
  }
  return out;
}
