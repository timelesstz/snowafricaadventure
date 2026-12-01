import { Metadata } from "next";
import Link from "next/link";
import { generateMetadata as genMeta } from "@/lib/seo";
import { SITE_CONFIG } from "@/lib/constants";
import { PolicyLayout } from "@/components/legal/PolicyLayout";

export const metadata: Metadata = genMeta({
  title: "Corrections Policy",
  description:
    "How to report a mistake on the Snow Africa Adventure website, and what we do when a fact, price or travel rule in one of our guides turns out to be wrong.",
  url: "/corrections-policy/",
});

export default function CorrectionsPolicyPage() {
  return (
    <PolicyLayout
      title="Corrections Policy"
      updated="December 2026"
      currentHref="/corrections-policy/"
    >
      <p className="lead">
        Travellers plan real trips from our guides, so a wrong park fee or an
        outdated visa rule matters. When we get something wrong, we want to
        fix it quickly and say what changed.
      </p>

      <h2>How to report a mistake</h2>
      <p>
        Email{" "}
        <a
          href={`mailto:${SITE_CONFIG.email}?subject=${encodeURIComponent("Correction request")}`}
        >
          {SITE_CONFIG.email}
        </a>{" "}
        with &ldquo;Correction request&rdquo; in the subject line. To help us
        check it, include:
      </p>
      <ul>
        <li>the address (URL) of the page</li>
        <li>the sentence or figure you think is wrong</li>
        <li>
          what you believe is correct, with a source if you have one, such as
          an official park or government page
        </li>
      </ul>

      <h2>What we do next</h2>
      <ol>
        <li>
          We check the claim against the original source, or with the guides
          and office staff who know the trip.
        </li>
        <li>
          If the page is wrong, we correct it and update the date shown on the
          article.
        </li>
        <li>
          If the error could have changed someone&rsquo;s plans, such as a
          price, a fee, an entry requirement or safety advice, we add a short
          note to the page saying what was corrected.
        </li>
        <li>We reply to let you know what we found and what we changed.</li>
      </ol>

      <h2>What this policy does not cover</h2>
      <p>
        Questions about an existing booking, a quote or a refund are handled
        under our{" "}
        <Link href="/terms-and-conditions/">terms and conditions</Link>. For
        those, please <Link href="/contact-us/">contact us</Link> directly.
      </p>

      <p>
        Our <Link href="/editorial-policy/">editorial policy</Link> explains
        how we write and source our guides in the first place.
      </p>
    </PolicyLayout>
  );
}
