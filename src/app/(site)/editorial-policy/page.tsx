import { Metadata } from "next";
import Link from "next/link";
import { generateMetadata as genMeta } from "@/lib/seo";
import { SITE_CONFIG } from "@/lib/constants";
import { PolicyLayout } from "@/components/legal/PolicyLayout";

export const metadata: Metadata = genMeta({
  title: "Editorial Policy and Ethics",
  description:
    "Who writes the Snow Africa Adventure guides, where our facts come from, how we handle our own commercial interest, and the ethics we hold ourselves to.",
  url: "/editorial-policy/",
});

export default function EditorialPolicyPage() {
  return (
    <PolicyLayout
      title="Editorial Policy and Ethics"
      updated="December 2026"
      currentHref="/editorial-policy/"
    >
      <p className="lead">
        Snow Africa Adventure is a tour operator based in Arusha, Tanzania. We
        are not an independent publisher: we sell the Kilimanjaro climbs,
        safaris and Zanzibar trips we write about. This page explains who
        writes our guides, where the facts come from and how we deal with that
        interest.
      </p>

      <h2>Who writes our content</h2>
      <p>
        Every guide and blog post carries a byline. Articles are written by
        named people or by the Snow Africa Team, which is our guides and office
        staff in Arusha. Each author has a profile on the article. You can read
        about our founder on <Link href="/meet-florent/">Meet Florent</Link> and
        about the people who lead our climbs on{" "}
        <Link href="/our-guides/">Our Guides</Link>.
      </p>

      <h2>Where our information comes from</h2>
      <ul>
        <li>
          <strong>Our own trips.</strong> Route details, camp conditions, gear
          advice and what a day on the mountain or in a park feels like come
          from the guides and crews who run these trips.
        </li>
        <li>
          <strong>Official sources.</strong> Park fees, visa rules, entry
          requirements and health advice change. For these we go to the
          authority that sets them, such as Tanzania National Parks, the
          Tanzania Immigration Department and public health agencies, and we
          link to them where it helps you check.
        </li>
        <li>
          <strong>Our booking system.</strong> Prices and departure dates on
          trip pages come from the same records we use to take bookings. The
          written quote we send you is what counts; our{" "}
          <Link href="/terms-and-conditions/">terms and conditions</Link> set
          out how payment works.
        </li>
      </ul>

      <h2>Our commercial interest</h2>
      <p>
        When we recommend a route, a park or a time to travel, we also sell
        that trip. We say so here rather than pretend otherwise. On pages that
        compare Kilimanjaro operators, Snow Africa Adventure is one of the
        operators being compared.
      </p>
      <p>
        Our <Link href="/affiliate-disclosure/">affiliate disclosure</Link>{" "}
        explains how we earn money and confirms that our articles do not
        contain paid or affiliate links. If a supplier ever pays for coverage,
        we will label that content as sponsored.
      </p>

      <h2 id="ethics">Ethics</h2>
      <ul>
        <li>
          <strong>Honest about risk.</strong> Kilimanjaro is a high-altitude
          climb and not everyone reaches the summit. We write plainly about
          altitude sickness, safety, difficulty and cost so you can decide with
          the full picture.
        </li>
        <li>
          <strong>Fair treatment of mountain crews.</strong> We are members of
          the Kilimanjaro Porters Assistance Project (KPAP), and we write about
          porter pay and tipping openly.
        </li>
        <li>
          <strong>Real reviews only.</strong> We do not write reviews of
          ourselves or pay anyone to write them.
        </li>
        <li>
          <strong>Respect for people and wildlife.</strong> We do not publish
          content that encourages disturbing animals, breaking park rules or
          photographing local people without their consent.
        </li>
      </ul>

      <h2>Keeping content up to date</h2>
      <p>
        We revise guides when park fees, visa rules, routes or our own prices
        change. If you spot something that is wrong or out of date, our{" "}
        <Link href="/corrections-policy/">corrections policy</Link> explains how
        to tell us and what we do next.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy can go to{" "}
        <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a> or{" "}
        <a href={`tel:${SITE_CONFIG.phone.replace(/\s/g, "")}`}>
          {SITE_CONFIG.phone}
        </a>
        .
      </p>
    </PolicyLayout>
  );
}
