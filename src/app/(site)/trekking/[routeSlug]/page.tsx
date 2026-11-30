import { cache } from "react";
import { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  RouteHero,
  RoutePriceTable,
  RouteJoinGroupDepartures,
  RouteCTA,
  RouteItinerary,
  RouteQuickNav,
} from "@/components/routes";
import { InclusionsExclusions } from "@/components/ui/InclusionsExclusions";
import { InquiryForm } from "@/components/forms/InquiryForm";
import { TrustBadgeStrip } from "@/components/ui/TrustBadgeStrip";
import { RouteCard } from "@/components/cards/RouteCard";
import { generateMetadata as genMeta, generateTripSchema, generateFAQSchema, generateProductSchema, generateBreadcrumbSchema } from "@/lib/seo";
import { JsonLd, MultiJsonLd } from "@/components/seo/JsonLd";
import { ViewItemTracker } from "@/components/analytics/ViewItemTracker";
import { findRelatedBlogPosts } from "@/lib/related-content";
import { RelatedBlogPosts } from "@/components/blog/RelatedBlogPosts";
import prisma from "@/lib/prisma";

// Cache each route page for 5 minutes (ISR) like the other content pages.
// Admin saves and seat changes refresh it at once via revalidateRoutePages().
export const revalidate = 300;

// Without generateStaticParams a dynamic segment renders on every request
// even with `revalidate` set (seen live: no-store, x-vercel-cache MISS).
// An empty list prerenders nothing at build time; each route page is then
// rendered on first visit and cached.
export async function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{ routeSlug: string }>;
}

// Fetch route from database (cached to deduplicate between generateMetadata and page)
const getRoute = cache(async function getRoute(slug: string) {
  try {
    const route = await prisma.trekkingRoute.findUnique({
      where: { slug, isActive: true },
    });
    return route;
  } catch (error) {
    // Rethrow: returning null would serve (and ISR-cache) the noindex
    // not-found page over a live route whenever the database blips.
    console.error("[Route] Failed to fetch route:", error);
    throw error;
  }
});

// Get related routes (excluding current)
async function getRelatedRoutes(currentSlug: string) {
  try {
    const routes = await prisma.trekkingRoute.findMany({
      where: {
        slug: { not: currentSlug },
        isActive: true,
      },
      take: 3,
      select: {
        slug: true,
        title: true,
        duration: true,
        physicalRating: true,
      },
    });
    return routes;
  } catch (error) {
    console.error("[Route] Failed to fetch related routes:", error);
    return [];
  }
}

// Get upcoming departures for this route
async function getUpcomingDepartures(routeId: string) {
  try {
    const departures = await prisma.groupDeparture.findMany({
      where: {
        routeId,
        status: { in: ["OPEN", "GUARANTEED", "LIMITED"] },
        startDate: { gte: new Date() },
      },
      take: 4,
      orderBy: { startDate: "asc" },
      include: {
        route: {
          select: {
            title: true,
            duration: true,
          },
        },
        bookings: {
          where: {
            status: { not: "CANCELLED" },
          },
          select: {
            totalClimbers: true,
          },
        },
      },
    });

    return departures.map((d) => {
      // Sum total climbers from all active bookings
      const spotsTaken = d.bookings.reduce(
        (sum, booking) => sum + booking.totalClimbers,
        0
      );
      return {
        id: d.id,
        startDate: d.startDate,
        endDate: d.endDate,
        price: Number(d.price),
        spotsTotal: d.maxParticipants,
        spotsTaken,
        routeTitle: d.route.title,
        duration: d.route.duration,
        guideLanguage: "English",
      };
    });
  } catch (error) {
    console.error("[Route] Failed to fetch departures:", error);
    return [];
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { routeSlug } = await params;
  const route = await getRoute(routeSlug);

  if (!route) {
    notFound();
  }

  const description = route.metaDescription ||
    `Book the ${route.title} with expert guides. ${route.overview.slice(0, 80).trim()}. Limited spots — reserve your climb today.`.slice(0, 160);

  return genMeta({
    title: route.metaTitle || route.title,
    description,
    url: `/trekking/${route.slug}/`,
  });
}

export default async function RoutePage({ params }: PageProps) {
  const { routeSlug } = await params;
  const route = await getRoute(routeSlug);

  if (!route) {
    notFound();
  }

  // Get related data
  const [relatedRoutes, departures, routeRelatedPosts] = await Promise.all([
    getRelatedRoutes(routeSlug),
    getUpcomingDepartures(route.id),
    findRelatedBlogPosts(
      [route.title, "Kilimanjaro", route.mountain || ""].filter(Boolean),
      [],
      3
    ),
  ]);

  // Parse JSON fields
  const itinerary = (route.itinerary as {
    day: number;
    title: string;
    description: string;
    elevation?: string;
    distance?: string;
    camp?: string;
    image?: string;
    tags?: string[];
    meals?: string;
    duration?: string;
  }[] | null) || [];
  const faqs = (route.faqs as { question: string; answer: string }[] | null) || [];

  // "From" price: lowest group-departure price if any exist, otherwise the
  // cheapest editable pricing tier (usually the largest-group tier). Falls back
  // to a fixed default only when a route has neither — so the hero number stays
  // in sync with the pricing table an admin edits under Trekking Routes.
  const tierPrices = (
    (route.pricingTiers as { price?: number }[] | null) || []
  )
    .map((t) => Number(t?.price))
    .filter((p) => Number.isFinite(p) && p > 0);
  const lowestPrice =
    departures.length > 0
      ? Math.min(...departures.map((d) => d.price))
      : tierPrices.length > 0
        ? Math.min(...tierPrices)
        : 1950; // Last-resort default when no departures and no tiers
  // The glance table shows only real figures, so it skips the default above.
  const hasRealPrice = departures.length > 0 || tierPrices.length > 0;

  // "Route at a glance": only rows the route record actually has values for.
  const glanceRows = [
    hasRealPrice ? { label: "Price from", value: `$${lowestPrice.toLocaleString("en-US")} per person` } : null,
    route.durationDays > 0 ? { label: "Duration", value: `${route.durationDays} days` } : null,
    route.summitHeight ? { label: "Max altitude", value: route.summitHeight } : null,
    route.successRate ? { label: "Success rate", value: `${route.successRate}%` } : null,
    route.maxPeople ? { label: "Group size", value: `Up to ${route.maxPeople} climbers` } : null,
    route.physicalRating ? { label: "Difficulty", value: route.physicalRating } : null,
    route.startPoint ? { label: "Start point", value: route.startPoint } : null,
    route.endPoint ? { label: "End point", value: route.endPoint } : null,
    route.ageRange ? { label: "Age range", value: route.ageRange } : null,
  ].filter((row): row is { label: string; value: string } => row !== null);

  // Generate schemas
  const tripSchema = generateTripSchema({
    name: route.title,
    description: route.overview,
    url: `/trekking/${route.slug}/`,
    duration: route.duration,
    price: lowestPrice,
  });

  // No aggregateRating/review markup: the site has no per-route review data,
  // and emitting fabricated ratings/reviews violates Google's review-snippet
  // policy. Re-add via the Review model once real reviews are collected.
  const productSchema = generateProductSchema({
    name: route.title,
    description: route.overview.slice(0, 300),
    url: `/trekking/${route.slug}/`,
    price: lowestPrice,
  });

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Trekking", url: "/trekking/" },
    { name: route.title, url: `/trekking/${route.slug}/` },
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const schemas: Record<string, any>[] = [tripSchema, productSchema, breadcrumbSchema];
  if (faqs.length > 0) {
    schemas.push(generateFAQSchema(faqs));
  }

  return (
    <div>
      {/* Schema markup */}
      <MultiJsonLd schemas={schemas} />

      {/* Analytics: Track item view */}
      <ViewItemTracker
        itemId={route.id}
        itemName={route.title}
        itemCategory="kilimanjaro"
        price={lowestPrice}
      />

      {/* Hero Section */}
      <RouteHero
        title={route.title}
        subtitle={route.overview.slice(0, 200) + "..."}
        badge={route.successRate ? `${route.successRate}% Success Rate` : "Popular Route"}
        duration={route.duration}
        difficulty={route.physicalRating || "Challenging"}
        successRate={route.successRate || 92}
        summitHeight={route.summitHeight || "5,895m"}
        image={route.featuredImage || undefined}
      />

      {/* Quick Navigation */}
      <RouteQuickNav price={lowestPrice} />

      {/* Main Content */}
      <main className="py-12">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
            {/* Left Column - Main Content */}
            <div className="lg:col-span-2 space-y-16">
              {/* Overview */}
              <section id="overview" className="section">
                {/* Section Header with Icon */}
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 bg-[var(--surface)] rounded-xl flex items-center justify-center text-[var(--secondary)]">
                    <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10"/>
                      <line x1="12" y1="16" x2="12" y2="12"/>
                      <line x1="12" y1="8" x2="12.01" y2="8"/>
                    </svg>
                  </div>
                  <h2 className="font-heading text-2xl font-bold text-[var(--primary)]">
                    Route Overview
                  </h2>
                </div>

                <p className="text-[1.0625rem] text-[var(--text)] leading-[1.8] mb-6">
                  {route.overview}
                </p>

                {glanceRows.length > 0 && (
                  <div className="mb-8 overflow-hidden rounded-xl border border-[var(--border)]">
                    <table className="w-full text-left text-[0.9375rem]">
                      <caption className="bg-[var(--surface)] px-4 py-3 text-left font-heading font-semibold text-[var(--primary)]">
                        {route.title} at a glance
                      </caption>
                      <tbody>
                        {glanceRows.map((row) => (
                          <tr key={row.label} className="border-t border-[var(--border)]">
                            <th scope="row" className="w-2/5 px-4 py-3 align-top font-medium text-[var(--text-muted)]">
                              {row.label}
                            </th>
                            <td className="px-4 py-3 break-words text-[var(--text)]">{row.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Highlight Cards - 3 Column Grid */}
                {route.highlights && route.highlights.length >= 3 && (
                  <div className="grid grid-cols-3 gap-4">
                    <div className="bg-[var(--surface)] p-5 rounded-xl text-center">
                      <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-md text-[var(--secondary)]">
                        <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                          <path d="M2 17l10 5 10-5"/>
                          <path d="M2 12l10 5 10-5"/>
                        </svg>
                      </div>
                      <h4 className="font-heading font-semibold text-[0.9375rem] text-[var(--primary)] mb-1">
                        {route.highlights[0]}
                      </h4>
                      <p className="text-[0.8125rem] text-[var(--text-muted)]">
                        Unique experience
                      </p>
                    </div>
                    <div className="bg-[var(--surface)] p-5 rounded-xl text-center">
                      <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-md text-[var(--secondary)]">
                        <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                          <polyline points="22 4 12 14.01 9 11.01"/>
                        </svg>
                      </div>
                      <h4 className="font-heading font-semibold text-[0.9375rem] text-[var(--primary)] mb-1">
                        {route.successRate || 92}% Success
                      </h4>
                      <p className="text-[0.8125rem] text-[var(--text-muted)]">
                        Industry-leading summit rate
                      </p>
                    </div>
                    <div className="bg-[var(--surface)] p-5 rounded-xl text-center">
                      <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-md text-[var(--secondary)]">
                        <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                          <circle cx="9" cy="7" r="4"/>
                          <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                          <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                        </svg>
                      </div>
                      <h4 className="font-heading font-semibold text-[0.9375rem] text-[var(--primary)] mb-1">
                        Small Groups
                      </h4>
                      <p className="text-[0.8125rem] text-[var(--text-muted)]">
                        Maximum 12 climbers
                      </p>
                    </div>
                  </div>
                )}
              </section>

              {/* Photo Gallery */}
              {route.gallery && route.gallery.length > 0 && (() => {
                const galleryAlts = (route.galleryAlts as Record<string, { alt?: string; caption?: string }> | null) ?? null;
                return (
                <section id="gallery" className="section">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-12 h-12 bg-[var(--surface)] rounded-xl flex items-center justify-center text-[var(--secondary)]">
                      <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                        <circle cx="8.5" cy="8.5" r="1.5"/>
                        <polyline points="21 15 16 10 5 21"/>
                      </svg>
                    </div>
                    <h2 className="font-heading text-2xl font-bold text-[var(--primary)]">
                      Route Gallery
                    </h2>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {route.gallery.map((img, index) => {
                      const meta = galleryAlts?.[img];
                      const alt = meta?.alt || `${route.title} - Photo ${index + 1}`;
                      const caption = meta?.caption;
                      return (
                      <figure
                        key={index}
                        className={`relative overflow-hidden rounded-xl ${
                          index === 0 ? "col-span-2 row-span-2 h-[300px] md:h-[400px]" : "h-[180px] md:h-[200px]"
                        }`}
                      >
                        <Image
                          src={img}
                          alt={alt}
                          fill
                          className="object-cover hover:scale-105 transition-transform duration-500"
                          sizes={index === 0 ? "(max-width: 768px) 100vw, 66vw" : "(max-width: 768px) 50vw, 33vw"}
                        />
                        {caption && (
                          <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent text-white text-xs md:text-sm px-3 py-2">
                            {caption}
                          </figcaption>
                        )}
                      </figure>
                      );
                    })}
                  </div>
                </section>
                );
              })()}

              {/* Itinerary */}
              {itinerary.length > 0 && (
                <RouteItinerary
                  days={itinerary}
                  routeTitle={route.title}
                  routeSlug={route.slug}
                  elevationProfileData={route.elevationProfile as { day: number; elevation: number; camp: string }[] | null}
                  overview={route.overview}
                  highlights={route.highlights}
                  inclusions={route.inclusions}
                  exclusions={route.exclusions}
                  difficulty={route.physicalRating || undefined}
                  successRate={route.successRate || undefined}
                  durationDays={route.durationDays}
                />
              )}

              {/* Inclusions/Exclusions */}
              <section id="inclusions" className="section">
                {/* Section Header with Icon */}
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 bg-[var(--surface)] rounded-xl flex items-center justify-center text-[var(--secondary)]">
                    <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                      <polyline points="22 4 12 14.01 9 11.01"/>
                    </svg>
                  </div>
                  <h2 className="font-heading text-2xl font-bold text-[var(--primary)]">
                    What&apos;s Included
                  </h2>
                </div>
                <InclusionsExclusions
                  inclusions={route.inclusions}
                  exclusions={route.exclusions}
                />
              </section>

              {/* FAQs */}
              {faqs.length > 0 && (
                <section id="faqs" className="section">
                  {/* Section Header with Icon */}
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-12 h-12 bg-[var(--surface)] rounded-xl flex items-center justify-center text-[var(--secondary)]">
                      <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <circle cx="12" cy="12" r="10"/>
                        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
                        <line x1="12" y1="17" x2="12.01" y2="17"/>
                      </svg>
                    </div>
                    <h2 className="font-heading text-2xl font-bold text-[var(--primary)]">
                      Frequently Asked Questions
                    </h2>
                  </div>
                  <div className="space-y-3">
                    {faqs.map((faq, index) => (
                      <details
                        key={index}
                        className="bg-white border border-[var(--border)] rounded-xl group"
                      >
                        <summary className="p-5 cursor-pointer font-medium hover:text-[var(--primary)] flex items-center justify-between">
                          {faq.question}
                          <svg
                            className="w-5 h-5 text-[var(--text-muted)] group-open:rotate-180 transition-transform flex-shrink-0 ml-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                          >
                            <polyline points="6 9 12 15 18 9"/>
                          </svg>
                        </summary>
                        <div className="px-5 pb-5 text-[var(--text-muted)] leading-relaxed">
                          {faq.answer}
                        </div>
                      </details>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Right Column - Sidebar */}
            <div className="lg:col-span-1">
              <div className="sticky top-24 space-y-6">
                {/* Quick Inquiry Card */}
                <div className="bg-white rounded-xl overflow-hidden shadow-lg border border-[var(--border)]">
                  <div className="bg-[var(--primary)] text-white px-6 py-5">
                    <h3 className="font-heading font-semibold text-lg">
                      Quick Inquiry
                    </h3>
                  </div>
                  <div className="p-6">
                    <p className="text-[0.9375rem] text-[var(--text-muted)] mb-4">
                      Get a personalized quote for your group. We&apos;ll respond within 24 hours.
                    </p>
                    <a
                      href="#pricing"
                      className="block w-full py-3.5 bg-[var(--secondary)] text-[var(--primary-dark)] font-heading font-bold text-center rounded-lg hover:bg-[var(--secondary-dark)] transition-all hover:-translate-y-0.5"
                    >
                      View Pricing
                    </a>
                    <a
                      href="#departures"
                      className="block text-center mt-3 text-[var(--primary)] font-medium hover:text-[var(--secondary-ink)] transition-colors"
                    >
                      See Departures →
                    </a>
                  </div>
                </div>

                {/* Expert Guide Card */}
                <div className="bg-white rounded-xl overflow-hidden shadow-lg border border-[var(--border)]">
                  <div className="bg-[var(--surface)] px-6 py-4 border-b border-[var(--border)]">
                    <h3 className="font-heading font-semibold">
                      Your Expert Guide
                    </h3>
                  </div>
                  <div className="p-6">
                    <div className="text-center mb-4">
                      <img
                        src={route.guideImage || "https://pub-cf9450d27ca744f1825d1e08b392f592.r2.dev/wp-content/uploads/2025/02/ipananga.jpg"}
                        alt={`Guide ${route.guideName || "Florent"}`}
                        className="w-20 h-20 rounded-full mx-auto mb-3 object-cover border-4 border-[var(--surface)]"
                      />
                      <div className="font-heading font-semibold text-[var(--primary)]">
                        {route.guideName || "Florent Ipananga"}
                      </div>
                      <div className="text-sm text-[var(--text-muted)]">
                        {route.guideTitle || "Co-Founder & Safari & Trekking Expert"}
                      </div>
                    </div>
                    <blockquote className="text-center text-[var(--text-muted)] italic text-sm mb-4 px-2 border-l-0">
                      &ldquo;{route.guideQuote || "The mountain teaches patience and rewards determination. Every step is a story."}&rdquo;
                    </blockquote>
                    <a
                      href="#inquiry-form"
                      className="block w-full py-3 text-center border-2 border-[var(--primary)] text-[var(--primary)] font-heading font-semibold rounded-lg hover:bg-[var(--primary)] hover:text-white transition-all"
                    >
                      Ask {(route.guideName || "Florent").split(" ")[0]} a Question
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Pricing Section */}
      <RoutePriceTable
        routeTitle={route.title}
        duration={route.duration}
        priceTiers={route.pricingTiers as { groupSize: string; description: string; price: number; savings?: number; featured?: boolean }[] | undefined}
      />

      {/* Departures Section */}
      {departures.length > 0 && (
        <RouteJoinGroupDepartures departures={departures} routeSlug={route.slug} />
      )}

      {/* CTA Section */}
      <RouteCTA
        routeSlug={route.slug}
        stats={{
          rating: route.ctaRating || "4.9/5",
          climbers: route.ctaClimberCount || "2,500+",
          successRate: route.successRate ? `${route.successRate}%` : "92%",
          licensed: true,
        }}
      />

      {/* Inquiry Form Section */}
      <section id="inquiry-form" className="py-20 bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-10">
            <h2 className="font-heading text-3xl md:text-4xl font-extrabold text-[var(--primary)] mb-3">
              Get Custom Quote &amp; Book Your Climb
            </h2>
            <p className="text-lg text-[var(--text-muted)] max-w-xl mx-auto">
              Tell us about your group and preferred dates. We&apos;ll craft a
              personalized itinerary and get back to you within 24 hours.
            </p>
          </div>
          <TrustBadgeStrip />
          <div className="mt-4 bg-white rounded-2xl shadow-lg border border-[var(--border)] p-8">
            <InquiryForm
              variant="full"
              relatedTo={route.title}
              tripType="Kilimanjaro"
              showInviteSection
            />
          </div>
        </div>
      </section>

      {/* Related Blog Posts */}
      <RelatedBlogPosts posts={routeRelatedPosts} heading="Kilimanjaro Climbing Articles" />

      {/* Related Routes */}
      <section className="py-16 bg-[var(--surface)]">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="font-heading text-2xl font-bold text-[var(--primary)] mb-2">
              Explore Other Routes
            </h2>
            <p className="text-[var(--text-muted)]">
              Compare routes to find your perfect Kilimanjaro adventure
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedRoutes.map((related) => (
              <RouteCard key={related.slug} {...related} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
