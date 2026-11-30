/**
 * Clears the 404 monitor (Nov 2026).
 *
 * 1. Adds a 301 for each logged 404 that has a clear live equivalent, and
 *    links the NotFoundUrl row to it (status REDIRECTED), as the admin
 *    "create redirect" action does.
 * 2. Closes rows that no longer 404: pages built since, or URLs that
 *    next.config.ts already redirects (status REDIRECTED / IGNORED).
 * 3. Marks junk and bot probes IGNORED: a 404 is the right answer for them.
 *
 * Additive only (create / update by unique key, never delete). Idempotent.
 * Every destination is checked live first; the run stops if any is not 200.
 *
 *   npx tsx scripts/fix-404s-2026-11.ts            # dry run
 *   npx tsx scripts/fix-404s-2026-11.ts --apply    # write (backs up first)
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import prisma from "../src/lib/prisma";

const APPLY = process.argv.includes("--apply");
const SITE = "https://snowafricaadventure.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

const REDIRECTS: Record<string, string> = {
  "/tanzania-day-tours/arusha-national-park-day-safari/": "/tanzania-day-tours/arusha-national-park-day-trip/",
  "/best-time-to-visit-tanzania/": "/best-time-to-visit-tanzania-for-safari/",
  "/best-time-to-visit/": "/best-time-to-visit-tanzania-for-safari/",
  "/en/best-time-to-visit/": "/best-time-to-visit-tanzania-for-safari/",
  "/best-time-for-tanzania-safari/": "/best-time-to-visit-tanzania-for-safari/",
  "/category/kilimanjaro-guides/": "/category/kilimanjaro-climbing-guide/",
  "/category/kilimanjaro-climbing-guide/page/2/": "/category/kilimanjaro-climbing-guide/",
  "/tanzania-vs-kenya-safari-comparison/": "/tanzania-vs-kenya-safari/",
  "/the-ultimate-2025-mount-kilimanjaro-packing-list/": "/the-ultimate-kilimanjaro-packing-list/",
  "/tanzania-safari-cost-2026-honest-price-breakdown/": "/tanzania-safari-cost/",
  "/tanzania-safaris/serengeti-migration-safari/": "/tanzania-safaris/6-days-tanzania-migration-serengeti-ngorongoro-crater-tarangire/",
  "/tanzania-day-tours/materuni-waterfalls-coffee-tour/": "/coffee-tours-tanzania/",
  "/tipping-on-kilimanjaro/": "/kilimanjaro-tipping-guide/",
  "/tanzania-a-z-the-wildlife-series/": "/tanzania-safari-wildlife/",
  "/sitemap-index.xml": "/sitemap.xml",
  "/zanzibar-budget-travel/%20-https:/www.expedia.com/jambiani-bed-and-breakfast.d6055028-aabedandbreakfast.travel-guide-accommodation": "/zanzibar-budget-travel/",
};

const normalize = (u: string) => u.toLowerCase().replace(/\/+$/, "") || "/";

async function liveStatus(path: string, follow: boolean) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(SITE + path, { redirect: follow ? "follow" : "manual", headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000) });
      if (res.status !== 429) return res.status;
    } catch { /* timeout: retry */ }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`No usable answer from ${path} after 3 tries`);
}

async function main() {
  const active = await prisma.notFoundUrl.findMany({ where: { status: "ACTIVE" }, select: { id: true, url: true, status: true, redirectId: true } });
  console.log(`${active.length} ACTIVE rows in the 404 monitor`);

  // 1. Every redirect target must be live.
  for (const dest of new Set(Object.values(REDIRECTS))) {
    const s = await liveStatus(dest, true);
    if (s !== 200) throw new Error(`Destination ${dest} returns ${s}`);
  }

  // 2. Classify every ACTIVE row by what the live site returns today.
  const plan: { id: string; url: string; action: "redirect" | "resolved" | "ignore"; dest?: string; live: number }[] = [];
  for (const row of active) {
    const dest = Object.entries(REDIRECTS).find(([src]) => normalize(src) === normalize(row.url))?.[1];
    const live = await liveStatus(row.url, false);
    await new Promise((r) => setTimeout(r, 300));
    if (dest && live === 404) plan.push({ id: row.id, url: row.url, action: "redirect", dest, live });
    else if (live === 200 || live === 308 || (live === 301 && dest)) plan.push({ id: row.id, url: row.url, action: "resolved", live });
    else plan.push({ id: row.id, url: row.url, action: "ignore", live });
  }
  for (const a of ["redirect", "resolved", "ignore"] as const) {
    const rows = plan.filter((p) => p.action === a);
    console.log(`\n${a.toUpperCase()} (${rows.length})`);
    for (const r of rows) console.log(`  ${r.live} ${r.url}${r.dest ? "  ->  " + r.dest : ""}`);
  }
  const missing = Object.keys(REDIRECTS).filter((s) => !plan.some((p) => p.action === "redirect" && normalize(p.url) === normalize(s)));
  if (missing.length) console.log("\nRedirect sources not ACTIVE or not 404 (skipped):", missing);

  if (!APPLY) return console.log("\nDry run; pass --apply to write");

  const backup = join(tmpdir(), `snowafrica-404-backup-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(active, null, 1));
  console.log("\nBackup:", backup);

  for (const p of plan) {
    if (p.action === "redirect") {
      const sourceUrl = normalize(p.url);
      const redirect = await prisma.redirect.upsert({
        where: { sourceUrl },
        create: { sourceUrl, destinationUrl: p.dest!, type: "PERMANENT", isActive: true, notes: "404 monitor clean-up, Nov 2026", createdBy: "script:fix-404s-2026-11" },
        update: { destinationUrl: p.dest!, isActive: true },
      });
      await prisma.notFoundUrl.update({ where: { id: p.id }, data: { status: "REDIRECTED", redirectId: redirect.id } });
    } else {
      await prisma.notFoundUrl.update({ where: { id: p.id }, data: { status: p.action === "resolved" ? "REDIRECTED" : "IGNORED" } });
    }
  }
  const left = await prisma.notFoundUrl.count({ where: { status: "ACTIVE" } });
  console.log(`Done. ACTIVE rows left: ${left}`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
