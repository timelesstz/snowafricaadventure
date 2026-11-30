/**
 * The only broken internal link found by a full sitemap crawl (2026-12-01:
 * 388 pages, 723 unique internal links): /kilimanjaro-from-uk/ linked to
 * /zanzibar-beach-holidays/, which never existed. Points it at the live
 * Zanzibar beach page instead.
 *
 * Additive only: updates `content` on one post found by slug. Idempotent,
 * and fails loudly if the old link is gone without the new one in place.
 *
 *   npx tsx scripts/fix-broken-internal-link-2026-12.ts            # dry run
 *   npx tsx scripts/fix-broken-internal-link-2026-12.ts --apply    # write (backs up first)
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import prisma from "../src/lib/prisma";

const APPLY = process.argv.includes("--apply");
const SLUG = "kilimanjaro-from-uk";
const FIND = 'href="/zanzibar-beach-holidays/"';
const REPLACE = 'href="/zanzibar-beach-escapes/"';

async function main() {
  const post = await prisma.blogPost.findUnique({ where: { slug: SLUG }, select: { id: true, content: true } });
  if (!post) throw new Error(`Post ${SLUG} not found`);
  if (!post.content.includes(FIND)) {
    if (post.content.includes(REPLACE)) return console.log("Already fixed");
    throw new Error("Old link not found and new link not present");
  }
  const after = post.content.split(FIND).join(REPLACE);
  console.log(`${SLUG}: ${post.content.split(FIND).length - 1} link(s) to fix`);
  if (!APPLY) return console.log("Dry run; pass --apply to write");

  const backup = join(tmpdir(), `snowafrica-link-backup-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify({ id: post.id, slug: SLUG, content: post.content }));
  console.log("Backup:", backup);
  await prisma.blogPost.update({ where: { id: post.id }, data: { content: after } });
  console.log("Updated");
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
