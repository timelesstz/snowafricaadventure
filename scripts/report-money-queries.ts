/**
 * Read-only: commercial-query rankings from the synced Search Console data.
 * Usage: npx tsx scripts/report-money-queries.ts [days=56]
 */
import "dotenv/config";
import prisma from "../src/lib/prisma";

const MONEY = /(price|cost|tour|trek|climb|route|package|safari|operator|compan|book|itinerar|days?\b|guide[ds]?\b|best)/i;
const TRIVIA = /(snow in africa|vs everest|lion|tiger|facts|first person|hunting|buffalo)/i;

async function main() {
  const days = Number(process.argv[2] ?? 56);
  const range = await prisma.gscSearchQuery.aggregate({ _min: { date: true }, _max: { date: true }, _count: true });
  console.log("GscSearchQuery rows:", range._count, range._min.date?.toISOString().slice(0, 10), "→", range._max.date?.toISOString().slice(0, 10));
  const since = new Date((range._max.date ?? new Date()).getTime() - days * 864e5);
  const rows = await prisma.gscSearchQuery.groupBy({
    by: ["query", "page"],
    where: { date: { gte: since } },
    _sum: { clicks: true, impressions: true },
    _avg: { position: true },
  });
  const money = rows
    .filter((r) => MONEY.test(r.query) && !TRIVIA.test(r.query))
    .map((r) => ({ q: r.query, page: (r.page ?? "").replace("https://snowafricaadventure.com", ""), imp: r._sum.impressions ?? 0, clk: r._sum.clicks ?? 0, pos: Math.round((r._avg.position ?? 0) * 10) / 10 }))
    .sort((a, b) => b.imp - a.imp);
  console.log(`\nTop money queries since ${since.toISOString().slice(0, 10)} (by impressions):`);
  for (const r of money.slice(0, 70)) console.log(`${String(r.imp).padStart(6)} imp ${String(r.clk).padStart(3)} clk  pos ${String(r.pos).padStart(5)}  ${r.q}  →  ${r.page}`);
  // pages with multiple ranking pages for the same query = cannibalisation
  const byQ = new Map<string, typeof money>();
  for (const r of money) byQ.set(r.q, [...(byQ.get(r.q) ?? []), r]);
  console.log("\nQueries split across 2+ pages (imp ≥ 50):");
  for (const [q, list] of byQ) {
    const tot = list.reduce((s, r) => s + r.imp, 0);
    if (list.length > 1 && tot >= 50) console.log(`${tot} ${q}: ` + list.map((r) => `${r.page}(${r.imp}@${r.pos})`).join(" | "));
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
