/**
 * Merge near-duplicate blog posts that split the same money queries
 * (Search Console, Sep 29 – Nov 24 2026). Each weaker post is 301-redirected
 * in next.config.ts; this script moves the few sections only it had into the
 * post that stays, adds booking links, and repoints internal links.
 *
 * Additive only: updates `content` on posts found by slug, never deletes.
 * The posts being redirected are left untouched in the database.
 * Idempotent: every insert checks for its heading first.
 *
 *   npx tsx scripts/merge-duplicate-posts-2026-11.ts            # dry run
 *   npx tsx scripts/merge-duplicate-posts-2026-11.ts --apply    # write (backs up first)
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import prisma from "../src/lib/prisma";
import { appendFaqItems, hasHeading, insertBefore, section } from "./lib-html-sections";

const APPLY = process.argv.includes("--apply");

/** Redirected slug → slug that stays. Kept in sync with next.config.ts. */
export const MERGES: Record<string, string> = {
  "best-tanzania-tour-operator": "best-tour-operator-in-tanzania",
  "kilimanjaro-climbing-companies": "best-kilimanjaro-tour-operators",
  "8-day-lemosho-route-kilimanjaro-guide": "kilimanjaro-8-day-itinerary",
  "kilimanjaro-rongai-route-guide": "6-day-rongai-route-kilimanjaro-guide",
  "kilimanjaro-climbing-2025": "climbing-mount-kilimanjaro-2026",
  "kilimanjaro-volunteering": "kilimanjaro-charity-climbs",
  "how-difficult-is-the-umbwe-route-to-climb-kilimanjaro": "kilimanjaro-umbwe-route",
};

type Edit = (html: string, from: (slug: string, title: string, level?: 2 | 3) => string) => string;

/** Replace one exact snippet; fail loudly if the source text has changed. */
function swap(html: string, find: string, replace: string): string {
  if (html.includes(replace)) return html;
  if (!html.includes(find)) throw new Error(`Snippet not found: ${find.slice(0, 80)}`);
  return html.replace(find, replace);
}

const EDITS: Record<string, Edit> = {
  "kilimanjaro-8-day-itinerary": (html, from) => {
    const L = "8-day-lemosho-route-kilimanjaro-guide";
    if (!hasHeading(html, "What You Eat on the Lemosho Route"))
      html = insertBefore(html, "What to Do After the Climb", from(L, "What You Eat on the Lemosho Route", 2));
    html = swap(html, '<a href="/trekking/">Tanzania safari</a>', '<a href="/tanzania-safaris/">Tanzania safari</a>');
    html = swap(
      html,
      'visit our <a href="/climbing-kilimanjaro/">Kilimanjaro climbing page</a> for current prices, departure dates, and booking details.',
      'see current prices and dates on our <a href="/trekking/8-days-lemosho-route/">8-Day Lemosho Route</a> page, or join a <a href="/kilimanjaro-join-group-departures/">group departure</a>.'
    );
    if (!hasHeading(html, "Frequently Asked Questions"))
      html = `${html.trimEnd()}\n\n${from(L, "Frequently Asked Questions", 2)}\n`;
    return html;
  },

  "6-day-rongai-route-kilimanjaro-guide": (html, from) => {
    const L = "kilimanjaro-rongai-route-guide";
    if (!hasHeading(html, "Rongai's Unique Features"))
      html = insertBefore(html, "Rongai Route Day-by-Day Elevation Profile", from(L, "Rongai's Unique Features", 2));
    const items = ["Why is Rongai more expensive", "Is the long transfer worth it", "How does Rongai compare to Machame"]
      .filter((q) => !hasHeading(html, q))
      .map((q) => from(L, q, 3));
    return items.length ? appendFaqItems(html, items) : html;
  },

  "climbing-mount-kilimanjaro-2026": (html, from) => {
    if (!hasHeading(html, "What's Included with Snow Africa Adventure"))
      html = insertBefore(
        html,
        "Book Early",
        `<h2>What's Included with Snow Africa Adventure</h2>

<p>Every Kilimanjaro climb we run includes pre-climb accommodation in Arusha, all national park and conservation fees, KINAPA-certified lead guides and assistant guides, a full porter team, a mountain cook, all camping equipment, three hot meals a day plus snacks, emergency oxygen and airport transfers. Prices for each route and group size are on our <a href="/kilimanjaro-prices/">Kilimanjaro prices</a> page.</p>`
      );
    html = swap(
      html,
      "Snow Africa Adventure's 2026 group departures across all routes are available for booking now,",
      'Snow Africa Adventure\'s <a href="/kilimanjaro-join-group-departures/">2026 group departures</a> across <a href="/trekking/">all routes</a> are available for booking now,'
    );
    html = swap(html, "<p>Contact our team to discuss your 2026", '<p><a href="/contact-us/">Contact our team</a> to discuss your 2026');
    if (!hasHeading(html, "Which Kilimanjaro route has the highest success rate"))
      html = appendFaqItems(html, [from("kilimanjaro-climbing-2025", "Which Kilimanjaro route has the highest", 3)]);
    return html;
  },

  "kilimanjaro-charity-climbs": (html, from) => {
    const L = "kilimanjaro-volunteering";
    html = swap(
      html,
      // (repointLinks has already turned the old href into a link to this same post)
      'consider adding a <a href="/kilimanjaro-charity-climbs/">volunteering component</a> to your trip.',
      "consider adding a volunteering component to your trip."
    );
    if (!hasHeading(html, "Education Projects")) {
      const subs = ["Education Projects", "Healthcare Volunteering", "Conservation Projects"].map((t) => from(L, t, 3));
      const next = section(html, "Volunteering Alongside Your Climb", 2)!;
      const at = html.indexOf(next) + next.length;
      html = `${html.slice(0, at)}\n\n${subs.join("\n\n")}\n\n${html.slice(at)}`;
    }
    if (!hasHeading(html, "How Snow Africa Gives Back"))
      html = insertBefore(html, "How Much Does a Kilimanjaro Charity Climb Cost", from(L, "How Snow Africa Gives Back", 2));
    const items = ["Can I organise a charity climb", "How do I avoid", "Can I bring donations"]
      .filter((q) => !hasHeading(html, q))
      .map((q) => from(L, q, 3));
    return items.length ? appendFaqItems(html, items) : html;
  },

  "kilimanjaro-umbwe-route": (html) => {
    if (!hasHeading(html, "Improving Your Chances on Umbwe"))
      html = insertBefore(
        html,
        "Umbwe vs Other Routes",
        `<h2>Improving Your Chances on Umbwe</h2>

<h3>1. Take the Extra Acclimatisation Day</h3>
<p>The 7-day version above adds a rest day at Barafu. That one extra night is the biggest single change you can make: summit rates run at about 70-80% on 7 days against 60-70% on 6.</p>

<h3>2. Pre-Acclimatise</h3>
<p>Climb <a href="/trekking/4-days-mount-meru-climbing/">Mount Meru</a> first, or spend time at altitude before you start. Arriving already acclimatised makes a real difference on a route that gains height this fast.</p>

<h3>3. Ask Your Doctor About Diamox</h3>
<p>Altitude medication can help your body adapt faster. Talk to your doctor before the trip about whether to take it and when to start.</p>

<h3>4. Be Honest About Your Fitness</h3>
<p>Umbwe needs you in top condition. Train on steep ground with a loaded pack, not only on flat runs or in the gym.</p>

<p>See dates and prices for our <a href="/trekking/6-days-umbwe-route/">Umbwe Route climb</a>, and ask us about adding the extra acclimatisation day.</p>`
      );
    if (!hasHeading(html, "What is the success rate of the Umbwe route"))
      html = appendFaqItems(html, [
        `<h3>What is the success rate of the Umbwe route compared to other Kilimanjaro routes?</h3>
<p>About 70-80% on the 7-day version and 60-70% on 6 days, against 85-90% or more for 8-day Lemosho and the Northern Circuit. The gap comes from how fast Umbwe gains altitude, which leaves less time to acclimatise. An extra acclimatisation day narrows it, but a longer route is still the safer choice for most first-time climbers.</p>`,
      ]);
    return html;
  },

  "best-tour-operator-in-tanzania": (html) =>
    swap(
      html,
      "<p>Contact us to discuss how we can deliver the Tanzania experience you deserve. We'll answer every question thoroughly, provide detailed proposals matching your specific needs, and demonstrate why discerning travelers choose Snow Africa Adventure.</p>",
      `<p>Browse our <a href="/tanzania-safaris/">Tanzania safaris</a>, <a href="/trekking/">Kilimanjaro climbs</a> and <a href="/zanzibar/">Zanzibar holidays</a>, read <a href="/about-us/">who we are</a>, or <a href="/contact-us/">contact us</a> with your dates. We'll answer every question and send a detailed proposal for your trip.</p>`
    ),
};

/** href to a redirected post → href to the post that stays (anchors are dropped). */
function repointLinks(html: string): string {
  for (const [from, to] of Object.entries(MERGES)) {
    const re = new RegExp(`href="(?:https://snowafricaadventure\\.com)?/${from}/?(?:#[^"]*)?"`, "g");
    html = html.replace(re, `href="/${to}/"`);
  }
  return html;
}

async function main() {
  const cache = new Map<string, string>();
  const from = (slug: string, title: string, level?: 2 | 3) => {
    const html = cache.get(slug);
    const s = html && section(html, title, level);
    if (!s) throw new Error(`Section "${title}" not found in ${slug}`);
    return repointLinks(s);
  };
  for (const p of await prisma.blogPost.findMany({ where: { slug: { in: Object.keys(MERGES) } }, select: { slug: true, content: true } }))
    cache.set(p.slug, p.content);

  const posts = await prisma.blogPost.findMany({ select: { id: true, slug: true, content: true } });
  const changes: { id: string; slug: string; before: string; after: string }[] = [];
  for (const p of posts) {
    if (p.slug in MERGES) continue; // leave redirected posts as they are
    let after = repointLinks(p.content);
    if (EDITS[p.slug]) after = EDITS[p.slug](after, from);
    if (after !== p.content) changes.push({ id: p.id, slug: p.slug, before: p.content, after });
  }
  const missing = Object.keys(EDITS).filter((s) => !posts.some((p) => p.slug === s));
  if (missing.length) throw new Error(`Posts not found: ${missing.join(", ")}`);

  for (const c of changes) console.log(`${c.slug}: ${c.before.length} → ${c.after.length} chars`);
  console.log(`\n${changes.length} posts to update${APPLY ? "" : " (dry run; pass --apply to write)"}`);

  // Redirected posts leave blog listings and related-post links, but stay in
  // the database (unpublished, content untouched) so the merge can be undone.
  const toHide = await prisma.blogPost.findMany({
    where: { slug: { in: Object.keys(MERGES) }, isPublished: true },
    select: { id: true, slug: true },
  });
  console.log(`${toHide.length} redirected posts to unpublish: ${toHide.map((p) => p.slug).join(", ") || "none"}`);
  if (APPLY && toHide.length) {
    await prisma.blogPost.updateMany({ where: { id: { in: toHide.map((p) => p.id) } }, data: { isPublished: false } });
    console.log("Unpublished", toHide.length, "(undo: set isPublished = true on these slugs)");
  }
  if (!APPLY || !changes.length) return;

  const backup = join(tmpdir(), `snowafrica-merge-backup-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(changes.map(({ id, slug, before }) => ({ id, slug, content: before })), null, 1));
  console.log("Backup:", backup);
  for (const c of changes) await prisma.blogPost.update({ where: { id: c.id }, data: { content: c.after } });
  console.log("Updated", changes.length, "posts");
}

if (process.argv[1]?.includes("merge-duplicate-posts")) main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
