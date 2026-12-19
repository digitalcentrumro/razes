/**
 * Replaces {name} placeholders in an already translated sentence with React nodes (bold words, links, dates):
 * rich(translated, { link: <Link href="/x">…</Link> }) where the translated sentence contains "{link}".
 * Keeps whole sentences in the dictionary, so the Hungarian word order stays natural.
 */
export function rich(text: string, nodes: Record<string, React.ReactNode>) {
  return text.split(/(\{\w+\})/g).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    // biome-ignore lint/suspicious/noArrayIndexKey: static split of one sentence
    return m && m[1] in nodes ? <span key={i}>{nodes[m[1]]}</span> : part;
  });
}
