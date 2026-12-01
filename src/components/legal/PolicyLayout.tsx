import Link from "next/link";
import type { ReactNode } from "react";

const POLICY_LINKS = [
  { label: "Editorial Policy", href: "/editorial-policy/" },
  { label: "Corrections Policy", href: "/corrections-policy/" },
  { label: "Affiliate Disclosure", href: "/affiliate-disclosure/" },
  { label: "Privacy Policy", href: "/privacy-policy/" },
  { label: "Terms and Conditions", href: "/terms-and-conditions/" },
];

/**
 * Shared shell for the editorial and disclosure pages: same hero and prose
 * column as the privacy policy, plus links to the sibling policies.
 */
export function PolicyLayout({
  title,
  updated,
  currentHref,
  children,
}: {
  title: string;
  updated: string;
  currentHref: string;
  children: ReactNode;
}) {
  return (
    <div>
      <section className="bg-[var(--primary-dark)] text-white py-12">
        <div className="container mx-auto px-4">
          <h1 className="font-heading text-3xl md:text-4xl font-bold mb-2">
            {title}
          </h1>
          <p className="text-[var(--text-light)]">Last updated: {updated}</p>
        </div>
      </section>

      <section className="py-12">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto prose prose-slate">{children}</div>
        </div>
      </section>

      <nav aria-label="Our policies" className="py-8 bg-[var(--surface)]">
        <div className="container mx-auto px-4">
          <ul className="max-w-3xl mx-auto flex flex-wrap gap-x-6 gap-y-3 justify-center">
            {POLICY_LINKS.filter((l) => l.href !== currentHref).map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-[var(--primary)] hover:text-[var(--primary-dark)] font-medium"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </div>
  );
}
