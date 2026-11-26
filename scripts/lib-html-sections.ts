/** Helpers for moving whole sections of blog-post HTML between posts. */
const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#8217;|&rsquo;/g, "'").trim();

/** The block starting at the <hN> whose text starts with `title`, up to the next heading of level <= N. */
export function section(html: string, title: string, level?: 2 | 3): string | null {
  const re = /<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const lvl = Number(m[1]);
    if ((level && lvl !== level) || !strip(m[2]).toLowerCase().startsWith(title.toLowerCase())) continue;
    const start = m.index;
    const rest = new RegExp(`<h[1-${lvl}][^>]*>`, "gi");
    rest.lastIndex = re.lastIndex;
    const n = rest.exec(html);
    return html.slice(start, n ? n.index : html.length).trim();
  }
  return null;
}

export const hasHeading = (html: string, title: string) =>
  [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)].some((m) => strip(m[1]).toLowerCase().startsWith(title.toLowerCase()));

/** Insert `block` right before the heading starting with `beforeTitle`; append at end if not found. */
export function insertBefore(html: string, beforeTitle: string | null, block: string): string {
  const target = beforeTitle ? section(html, beforeTitle) : null;
  if (!target) return `${html.trimEnd()}\n\n${block}\n`;
  const i = html.indexOf(target);
  return `${html.slice(0, i)}${block}\n\n${html.slice(i)}`;
}

/** Append FAQ items (h3 blocks) at the end of the post's FAQ section. */
export function appendFaqItems(html: string, items: string[]): string {
  const faq = section(html, "Frequently Asked Questions", 2);
  if (!faq) return `${html.trimEnd()}\n\n<h2>Frequently Asked Questions</h2>\n${items.join("\n")}\n`;
  const i = html.indexOf(faq) + faq.length;
  return `${html.slice(0, i)}\n${items.join("\n")}\n${html.slice(i)}`;
}

export { strip };
