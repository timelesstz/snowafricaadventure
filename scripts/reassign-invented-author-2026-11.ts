/**
 * "Emmanuel Moshi" is an invented persona (the founder is Florent Ipananga).
 * It was the byline on these 55 blog posts, shown in the byline, the
 * article:author meta tag and the Article JSON-LD. The owner chose
 * (2026-11-30) to credit them to Hamisi Mnaro, CEO of Timeless International,
 * whose profile is AUTHOR_PROFILES["Hamisi Mnaro"] in src/lib/constants.ts.
 *
 * Additive only: updates `author` on these slugs, and only while the author
 * is still the persona or the interim "Snow Africa Team". Idempotent.
 *
 *   npx tsx scripts/reassign-invented-author-2026-11.ts            # dry run
 *   npx tsx scripts/reassign-invented-author-2026-11.ts --apply    # write (backs up first)
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import prisma from "../src/lib/prisma";

const APPLY = process.argv.includes("--apply");
const TO = "Hamisi Mnaro";
const FROM = ["Emmanuel Moshi", "Snow Africa Team"];
const SLUGS: string[] = ["kilimanjaro-shira-plateau","kilimanjaro-safari-combo","climbing-kilimanjaro-over-50","kilimanjaro-trail-running","kilimanjaro-budget-guide","kilimanjaro-meaning-name-origin","kilimanjaro-vs-mount-kenya","kilimanjaro-porters","kilimanjaro-fun-facts","where-is-mount-kilimanjaro","kilimanjaro-lemosho-vs-machame","kilimanjaro-vs-mount-meru","kilimanjaro-barranco-wall","kilimanjaro-summit-night","kilimanjaro-machame-vs-rongai","kilimanjaro-photography-guide","kilimanjaro-what-to-expect","kilimanjaro-marangu-route-guide","kilimanjaro-fitness-test","kilimanjaro-full-moon-climb","kilimanjaro-camping","kilimanjaro-crater-camp","kilimanjaro-uhuru-peak","kilimanjaro-rongai-route-guide","kilimanjaro-umbwe-route","kilimanjaro-rainy-season","kilimanjaro-packing-mistakes","kilimanjaro-with-kids","kilimanjaro-night-sky","kilimanjaro-certificates","kilimanjaro-drinking-water","kilimanjaro-group-vs-private","kilimanjaro-northern-circuit","kilimanjaro-after-summit","kilimanjaro-vs-everest-base-camp","kilimanjaro-phone-signal","kilimanjaro-sleeping-tips","kilimanjaro-rescue-evacuation","kilimanjaro-volunteering","kilimanjaro-proposals","kilimanjaro-mental-preparation","kilimanjaro-weight-loss","kilimanjaro-flora","kilimanjaro-summit-sunrise","kilimanjaro-headlamp-guide","kilimanjaro-layering-system","kilimanjaro-trekking-poles","kilimanjaro-luxury-climb","kilimanjaro-oxygen-levels","kilimanjaro-returning-climbers","kilimanjaro-diary","kilimanjaro-corporate-teams","kilimanjaro-photography-gear","kilimanjaro-myths","kilimanjaro-wildlife"];

async function main() {
  const posts = await prisma.blogPost.findMany({
    where: { slug: { in: SLUGS }, author: { in: FROM } },
    select: { id: true, slug: true, author: true },
  });
  const done = await prisma.blogPost.count({ where: { slug: { in: SLUGS }, author: TO } });
  console.log(`${posts.length} posts to move to "${TO}", ${done} already done, of ${SLUGS.length}`);
  if (posts.length + done !== SLUGS.length) throw new Error("Some slugs are missing or have another author; check before writing");
  if (!APPLY || !posts.length) {
    if (!APPLY) console.log("Dry run; pass --apply to write");
    return;
  }

  const backup = join(tmpdir(), `snowafrica-author-backup-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(posts, null, 1));
  console.log("Backup:", backup);

  const { count } = await prisma.blogPost.updateMany({
    where: { id: { in: posts.map((p) => p.id) }, author: { in: FROM } },
    data: { author: TO },
  });
  console.log(`Updated ${count} posts`);

  const left = await prisma.blogPost.count({ where: { author: { contains: "Emmanuel" } } });
  if (left) throw new Error(`${left} posts still have an Emmanuel byline`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
