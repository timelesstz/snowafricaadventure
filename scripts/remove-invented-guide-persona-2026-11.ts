/**
 * Removes "Emmanuel Moshi", an invented "lead guide with 200+ summits", from
 * the blog. He is not in the Guide table and the owner confirmed (Nov 2026)
 * that the founder is Florent Ipananga. The seniors post also quoted two
 * invented guides, "Godlisten" and "Baraka".
 *
 * Each passage is rewritten in the company's voice: invented quotes, summit
 * counts and career stories are dropped, while the practical advice stays.
 *
 * Additive only: updates `content` on posts found by slug. Idempotent, and
 * every post must end with no trace of the persona or nothing is written.
 *
 *   npx tsx scripts/remove-invented-guide-persona-2026-11.ts            # dry run
 *   npx tsx scripts/remove-invented-guide-persona-2026-11.ts --apply    # write (backs up first)
 */
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import prisma from "../src/lib/prisma";

const APPLY = process.argv.includes("--apply");
const PERSONA = /Emmanuel|Godlisten|Baraka/;

/** [old text, new text]; new text "" deletes the old text. */
const SWAPS: Record<string, [string, string][]> = {
  "climbing-kilimanjaro-over-50": [
    [
      "<p>Emmanuel Moshi and the Snow Africa Adventure guiding team have over 15 years of experience leading climbers of all ages to the summit.",
      "<p>Our guides lead climbers of all ages to the summit every season.",
    ],
    [
      "Emmanuel Moshi and the Snow Africa Adventure team are ready to help you plan",
      "The Snow Africa Adventure team is ready to help you plan",
    ],
  ],

  "first-person-to-climb-kilimanjaro": [
    [
      " Our lead guide, Emmanuel Moshi, who has over 200 summits to his name, often tells Lauwo's story at camp on the evening before summit night. The message is clear:",
      " Its message is clear:",
    ],
    [
      " Our guide Emmanuel Moshi, himself born and raised in the Kilimanjaro region, considers it a point of deep personal pride that the mountain's summit now bears a Swahili name.",
      "",
    ],
    [" Our own Emmanuel Moshi has over 200 summits — a number that grows with every climbing season.", ""],
    [
      "Our guides, led by Emmanuel Moshi with his 15+ years of experience and 200+ summits, are the direct successors",
      "Our Tanzanian guides are the direct successors",
    ],
    [
      "Emmanuel Moshi and the Snow Africa Adventure crew are ready to guide you to Uhuru Peak.",
      "The Snow Africa Adventure crew is ready to guide you to Uhuru Peak.",
    ],
  ],

  "kilimanjaro-barranco-wall": [
    [
      "<p>Our lead guide Emmanuel Moshi, who has completed over 200 Kilimanjaro summits in 15+ years of guiding, describes it this way: &ldquo;Every climber who has stood below the Barranco Wall and thought &apos;I cannot do this&apos; has stood at the top an hour later and asked when we can do it again. The fear before is bigger than the difficulty during. The wall is a mind game more than a physical challenge.&rdquo;</p>",
      "",
    ],
    ["Emmanuel and our senior guides walk every client through", "They walk every client through"],
    [
      "<p>In 15+ years of guiding, Emmanuel and the Snow Africa team have never had a climber unable to complete the wall with appropriate support.",
      "<p>With a guide beside you at each exposed section, the wall is within reach of any reasonably fit hiker.",
    ],
    [
      "<p>Emmanuel puts it this way: &ldquo;The wall teaches the mountain. Every time a person crosses it, they learn something about themselves that they could not have learned any other way. That is why we bring people to Kilimanjaro.&rdquo;</p>",
      "",
    ],
  ],

  "kilimanjaro-for-seniors": [
    ["<h2>What Our Guides Say About Older Climbers</h2>", "<h2>What Our Guides Watch For in Older Climbers</h2>"],
    [
      "<p>We asked three of our most experienced lead guides — Emmanuel, Godlisten, and Baraka, with a combined 3,000+ Kilimanjaro summits between them — what they have learned about guiding climbers over 60:</p>",
      "<p>Our guides pay closest attention to three things with climbers over 60:</p>",
    ],
    [
      `<li><strong>Emmanuel:</strong> "Older climbers listen better. When I say pole pole, they actually go pole pole. Young climbers nod and then speed up the moment I look away. The 60-plus climbers trust the process. That trust is worth more than fitness."</li>`,
      `<li><strong>Pace:</strong> Reaching the summit depends more on keeping to <em>pole pole</em> (slowly, slowly) than on fitness. Your guide sets a pace you can hold and keeps you to it, even when you feel strong.</li>`,
    ],
    [
      `<li><strong>Godlisten:</strong> "I watch older climbers more carefully — I check their oxygen saturation more often, I ask more questions about how they feel. But I have learned not to underestimate them. Some of the strongest mental performances I have seen on summit night were from climbers in their late sixties. They have dealt with hard things in life before. This is not their first difficult experience."</li>`,
      `<li><strong>Health checks:</strong> Guides measure every climber's blood oxygen and heart rate morning and evening (see our <a href="/kilimanjaro-safety/">safety protocols</a>), and ask older climbers more often how they feel.</li>`,
    ],
    [
      `<li><strong>Baraka:</strong> "The biggest thing I tell older climbers is: eat and drink even when you do not want to. Appetite drops at altitude for everyone, but older climbers sometimes do not notice how little they are eating. Dehydration and low calorie intake cause more turnarounds than altitude sickness itself. I make sure my senior climbers eat every meal and drink 3–4 litres per day."</li>`,
      `<li><strong>Food and water:</strong> Appetite drops at altitude, and older climbers sometimes do not notice how little they are eating. Dehydration and too few calories cause many turnarounds, so eat every meal even when you are not hungry and drink 3–4 litres a day.</li>`,
    ],
  ],

  "kilimanjaro-meaning-name-origin": [
    [
      "<p>Our lead guide Emmanuel Moshi, himself from the Chagga community with 200+ summits, notes that this interpretation aligns with how the Chagga traditionally viewed the summit:",
      "<p>This interpretation fits how the Chagga traditionally viewed the summit:",
    ],
  ],

  "kilimanjaro-porters": [
    [
      " Our lead guide Emmanuel Moshi began his career as a porter at age 19 — today, with over 200 successful summits, he leads our most challenging expeditions.",
      "",
    ],
  ],

  "kilimanjaro-safari-combo": [
    [
      "<p>In our company, led by Emmanuel Moshi with over 200 successful summits under his belt, combo trips consistently rank as our most requested packages. The reason is simple geography:",
      "<p>Many of our guests pair the climb with a safari, and the reason is simple geography:",
    ],
    [
      "<p>With Emmanuel Moshi and our team of experienced guides and safari specialists, every detail is handled.",
      "<p>With our team of experienced mountain guides and safari specialists, every detail is handled.",
    ],
  ],

  "kilimanjaro-shira-plateau": [
    [
      " Our lead guide Emmanuel Moshi, who has over 200 successful summits to his name, considers the Shira Plateau one of the most strategically important stretches of any Kilimanjaro itinerary — the quality",
      " That makes the plateau one of the most important stretches of any Kilimanjaro itinerary — the quality",
    ],
    [
      " — our guide Emmanuel has encountered buffalo on the Shira Plateau at least a dozen times over his career.</p>",
      ".</p>",
    ],
    [
      " Emmanuel Moshi often leads short walks to a nearby viewpoint where you can see",
      " Your guide can take you on a short walk to a nearby viewpoint where you can see",
    ],
    [
      " Our lead guide Emmanuel Moshi and the Snow Africa Adventure crew have crossed the Shira Plateau over 500 times — we know every camp, every viewpoint, and every shortcut.",
      " Our guides cross the Shira Plateau every climbing season and know every camp and viewpoint on it.",
    ],
  ],

  "kilimanjaro-summit-night": [
    [
      ` Emmanuel Moshi, our lead guide with 200+ summits, uses the Swahili phrase <em>"pole pole"</em> (slowly, slowly) more on summit night than any other day.`,
      ` Guides say the Swahili phrase <em>"pole pole"</em> (slowly, slowly) more on summit night than on any other day.`,
    ],
  ],

  "kilimanjaro-vs-mount-kenya": [
    [
      " Our lead guide <strong>Emmanuel Moshi</strong>, with over 200 summits under his belt across 15+ years of professional guiding, puts it plainly: &ldquo;Both mountains are extraordinary &mdash; but they demand completely different things from you, and they reward you in completely different ways. The right answer depends entirely on who you are as a climber.&rdquo;</p>",
      " Both mountains are extraordinary, but they demand different things from you and reward you in different ways. The right choice depends on who you are as a climber.</p>",
    ],
    [
      " Emmanuel Moshi&apos;s 15+ years of guiding have taught him that altitude sickness respects no one &mdash;",
      " Altitude sickness respects no one &mdash;",
    ],
  ],

  "kilimanjaro-vs-mount-meru": [
    [
      "<p>Our lead guide Emmanuel Moshi, with over 200 Kilimanjaro summits and 15+ years of professional guiding, has escorted hundreds of clients on a Meru-then-Kilimanjaro double header. His view is unambiguous: &ldquo;If you have the time, climbing Mount Meru before Kilimanjaro is the single best thing you can do for your summit chances. Nothing else &mdash; not Diamox, not a longer route, not extra cardio training &mdash; gives you the acclimatisation advantage that three days on Meru provides.&rdquo;</p>",
      "<p>If you have the time, climbing Mount Meru before Kilimanjaro is one of the most effective things you can do for your summit chances. Three days on Meru give your body an acclimatisation head start that extra training at home cannot.</p>",
    ],
    [
      "<p>Emmanuel Moshi considers this one of Meru&apos;s hidden benefits: &ldquo;Meru teaches you to move on steep, exposed ground at altitude. When you then face Kilimanjaro&apos;s summit night, you have already experienced cold, darkness, and altitude together. The psychological advantage is enormous.&rdquo;</p>",
      "<p>This is one of Meru&apos;s hidden benefits. Meru teaches you to move on steep, exposed ground at altitude, so by Kilimanjaro&apos;s summit night you have already dealt with cold, darkness and altitude together. That is a real psychological advantage.</p>",
    ],
    ["This is the itinerary Emmanuel Moshi recommends for any climber", "This is the itinerary we recommend for any climber"],
  ],
};

function apply(slug: string, html: string): string {
  for (const [find, replace] of SWAPS[slug]) {
    if (html.includes(find)) html = html.replace(find, replace);
    else if (replace && !html.includes(replace)) throw new Error(`${slug}: text not found: ${find.slice(0, 80)}`);
  }
  if (PERSONA.test(html.replace(/<[^>]+>/g, " "))) throw new Error(`${slug}: persona still present after edits`);
  return html;
}

async function main() {
  const posts = await prisma.blogPost.findMany({
    where: { slug: { in: Object.keys(SWAPS) } },
    select: { id: true, slug: true, content: true },
  });
  const missing = Object.keys(SWAPS).filter((s) => !posts.some((p) => p.slug === s));
  if (missing.length) throw new Error(`Posts not found: ${missing.join(", ")}`);

  const changes = posts.flatMap((p) => {
    const after = apply(p.slug, p.content);
    return after === p.content ? [] : [{ ...p, after }];
  });

  const others = await prisma.blogPost.findMany({
    where: { slug: { notIn: Object.keys(SWAPS) }, OR: [{ content: { contains: "Emmanuel Moshi" } }, { content: { contains: "Godlisten" } }] },
    select: { slug: true },
  });
  if (others.length) console.warn("Also mentions the persona (not edited):", others.map((o) => o.slug).join(", "));

  for (const c of changes) console.log(`${c.slug}: ${c.content.length} → ${c.after.length} chars`);
  console.log(`${changes.length} posts to update${APPLY ? "" : " (dry run; pass --apply to write)"}`);
  if (!APPLY || !changes.length) return;

  const backup = join(tmpdir(), `snowafrica-persona-backup-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(changes.map(({ id, slug, content }) => ({ id, slug, content })), null, 1));
  console.log("Backup:", backup);
  for (const c of changes) await prisma.blogPost.update({ where: { id: c.id }, data: { content: c.after } });
  console.log("Updated", changes.length, "posts");
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
