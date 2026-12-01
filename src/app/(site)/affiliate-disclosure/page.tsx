import { Metadata } from "next";
import Link from "next/link";
import { generateMetadata as genMeta } from "@/lib/seo";
import { SITE_CONFIG } from "@/lib/constants";
import { PolicyLayout } from "@/components/legal/PolicyLayout";

export const metadata: Metadata = genMeta({
  title: "Affiliate Disclosure",
  description:
    "Snow Africa Adventure does not use affiliate links. Here is how we earn money, and what our links to other websites mean.",
  url: "/affiliate-disclosure/",
});

export default function AffiliateDisclosurePage() {
  return (
    <PolicyLayout
      title="Affiliate Disclosure"
      updated="December 2026"
      currentHref="/affiliate-disclosure/"
    >
      <p className="lead">
        Our website does not contain affiliate links. We do not earn a
        commission when you click a link on our site or buy something from
        another company.
      </p>

      <h2>How we earn money</h2>
      <p>
        Snow Africa Adventure is a tour operator. Our income comes from the
        Kilimanjaro climbs, safaris, day trips and beach holidays that
        travellers book with us. When our guides recommend one of our trips,
        we earn money if you book it. Our{" "}
        <Link href="/editorial-policy/">editorial policy</Link> explains how we
        handle that interest.
      </p>

      <h2>Links to other websites</h2>
      <p>
        We sometimes link to other websites, such as Tanzania&rsquo;s
        immigration service for visas or public health agencies for
        vaccination advice. These links are there so you can check the
        information at its source. Nobody pays us for them.
      </p>

      <h2>Travel agents and partners</h2>
      <p>
        Some travellers book with us through a travel agent or partner company.
        Those partners may receive a commission from us on the booking.
      </p>

      <h2>If this changes</h2>
      <p>
        If we ever add affiliate or sponsored links, we will mark them clearly
        where they appear and update this page.
      </p>

      <h2>Questions</h2>
      <p>
        Write to{" "}
        <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a> and we
        will answer.
      </p>
    </PolicyLayout>
  );
}
