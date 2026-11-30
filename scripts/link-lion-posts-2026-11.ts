/**
 * The two lion posts earn most of the site's outside links (22 of 180 in
 * Search Console, Nov 2026) but linked to no safari page. This adds two
 * in-text links in each, so that link value reaches pages that sell.
 *
 * Additive only: updates `content` on two posts found by slug. Idempotent:
 * each swap is skipped once its new text is present, and fails loudly if the
 * old text has changed.
 *
 *   npx tsx scripts/link-lion-posts-2026-11.ts            # dry run
 *   npx tsx scripts/link-lion-posts-2026-11.ts --apply    # write (backs up first)
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import prisma from "../src/lib/prisma";

const APPLY = process.argv.includes("--apply");

const SWAPS: Record<string, [find: string, replace: string][]> = {
  "hunting-strategy-of-the-lions": [
    [
      "<p>Seeing lions hunt is one of safari's most thrilling experiences:</p>",
      `<p>Seeing lions hunt is one of safari's most thrilling experiences. Your best chance is in the Serengeti, where our <a href="/tanzania-safaris/6-days-tanzania-migration-serengeti-ngorongoro-crater-tarangire/">6-day migration safari</a> spends its days near the herds the lions follow:</p>`,
    ],
    [
      "a reminder that in the wild, survival requires both strength and strategy.</p>",
      `a reminder that in the wild, survival requires both strength and strategy. To see it for yourself, browse our <a href="/tanzania-safaris/">Tanzania safaris</a>.</p>`,
    ],
  ],
  "is-lion-hunting-legal-in-africa": [
    [
      "<li>Lions in Serengeti, Ngorongoro, etc. are safe</li>",
      `<li>Lions in the Serengeti, the <a href="/ngorongoro-crater-safari/">Ngorongoro Crater</a> and other parks are safe</li>`,
    ],
    [
      "<li>Your fees support conservation</li>",
      `<li>The park fees in every <a href="/tanzania-safaris/">Tanzania safari</a> support conservation</li>`,
    ],
  ],
};

async function main() {
  const posts = await prisma.blogPost.findMany({
    where: { slug: { in: Object.keys(SWAPS) } },
    select: { id: true, slug: true, content: true },
  });
  if (posts.length !== Object.keys(SWAPS).length) throw new Error(`Found ${posts.length} of ${Object.keys(SWAPS).length} posts`);

  const changes = posts.flatMap((p) => {
    let html = p.content;
    for (const [find, replace] of SWAPS[p.slug]) {
      if (html.includes(replace)) continue;
      if (!html.includes(find)) throw new Error(`${p.slug}: snippet not found: ${find.slice(0, 70)}`);
      html = html.replace(find, replace);
    }
    return html === p.content ? [] : [{ ...p, after: html }];
  });

  for (const c of changes) console.log(`${c.slug}: ${c.content.length} → ${c.after.length} chars`);
  console.log(`${changes.length} posts to update${APPLY ? "" : " (dry run; pass --apply to write)"}`);
  if (!APPLY || !changes.length) return;

  const backup = join(tmpdir(), `snowafrica-lion-links-backup-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(changes.map(({ id, slug, content }) => ({ id, slug, content })), null, 1));
  console.log("Backup:", backup);
  for (const c of changes) await prisma.blogPost.update({ where: { id: c.id }, data: { content: c.after } });
  console.log("Updated", changes.length, "posts");
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
