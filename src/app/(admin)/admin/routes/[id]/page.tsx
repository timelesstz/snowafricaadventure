import type { ComponentProps } from "react";
import { prisma } from "@/lib/prisma";
import { checkRole, requireRole } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Eye } from "lucide-react";
import ImageUploadField from "@/components/admin/ImageUploadField";
import GalleryUploadField from "@/components/admin/GalleryUploadField";
import ConfirmDeleteButton from "@/components/admin/ConfirmDeleteButton";
import ItineraryEditor from "@/components/admin/ItineraryEditor";
import FaqsEditor from "@/components/admin/FaqsEditor";
import ElevationProfileEditor from "@/components/admin/ElevationProfileEditor";
import PricingTiersEditor from "@/components/admin/PricingTiersEditor";
import ListEditor from "@/components/admin/ListEditor";
import SlugTitleFields from "@/components/admin/SlugTitleFields";
import MetaSeoFields from "@/components/admin/MetaSeoFields";
import FormShell, { type FormShellState } from "@/components/admin/FormShell";
import { disposeFormDeletions } from "@/lib/admin-media";
import { revalidateRoutePages } from "@/lib/revalidate-public";

async function getRoute(id: string) {
  if (id === "new") return null;

  const route = await prisma.trekkingRoute.findUnique({
    where: { id },
  });

  return route;
}

async function saveRoute(_prev: FormShellState, formData: FormData): Promise<FormShellState> {
  "use server";

  try {
    const authz = await checkRole("EDITOR");
    if (!authz.ok) return { error: authz.error };

    const id = formData.get("id") as string | null;
    const slug = (formData.get("slug") as string).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-");

  // Parse array fields
  const highlightsStr = formData.get("highlights") as string;
  const highlights = highlightsStr ? highlightsStr.split("\n").map(h => h.trim()).filter(Boolean) : [];

  const inclusionsStr = formData.get("inclusions") as string;
  const inclusions = inclusionsStr ? inclusionsStr.split("\n").map(i => i.trim()).filter(Boolean) : [];

  const exclusionsStr = formData.get("exclusions") as string;
  const exclusions = exclusionsStr ? exclusionsStr.split("\n").map(e => e.trim()).filter(Boolean) : [];

  // Parse itinerary JSON
  const itineraryStr = formData.get("itinerary") as string;
  let itinerary = null;
  if (itineraryStr) {
    try {
      itinerary = JSON.parse(itineraryStr);
    } catch {
      itinerary = null;
    }
  }

  // Parse FAQs JSON
  const faqsStr = formData.get("faqs") as string;
  let faqs = null;
  if (faqsStr) {
    try {
      faqs = JSON.parse(faqsStr);
    } catch {
      faqs = null;
    }
  }

  // Parse elevation profile JSON
  const elevationProfileStr = formData.get("elevationProfile") as string;
  let elevationProfile = null;
  if (elevationProfileStr) {
    try {
      elevationProfile = JSON.parse(elevationProfileStr);
    } catch {
      elevationProfile = null;
    }
  }

  // Parse pricing tiers JSON
  const pricingTiersStr = formData.get("pricingTiers") as string;
  let pricingTiers = null;
  if (pricingTiersStr) {
    try {
      pricingTiers = JSON.parse(pricingTiersStr);
    } catch {
      pricingTiers = null;
    }
  }

  const successRateStr = formData.get("successRate") as string;

  // Parse gallery JSON
  const galleryStr = formData.get("gallery") as string;
  let gallery: string[] = [];
  if (galleryStr) {
    try {
      gallery = JSON.parse(galleryStr);
    } catch {
      gallery = [];
    }
  }

  // Parse gallery alts JSON
  const galleryAltsStr = formData.get("galleryAlts") as string;
  let galleryAlts = null;
  if (galleryAltsStr) {
    try {
      const parsed = JSON.parse(galleryAltsStr);
      if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
        galleryAlts = parsed;
      }
    } catch {
      galleryAlts = null;
    }
  }

  const data = {
    slug,
    title: formData.get("title") as string,
    metaTitle: formData.get("metaTitle") as string || null,
    metaDescription: formData.get("metaDescription") as string || null,
    duration: formData.get("duration") as string,
    durationDays: parseInt(formData.get("durationDays") as string) || 7,
    maxPeople: parseInt(formData.get("maxPeople") as string) || null,
    startPoint: formData.get("startPoint") as string || null,
    endPoint: formData.get("endPoint") as string || null,
    ageRange: formData.get("ageRange") as string || null,
    physicalRating: formData.get("physicalRating") as string || null,
    successRate: successRateStr ? parseInt(successRateStr) : null,
    overview: formData.get("overview") as string,
    highlights,
    itinerary,
    elevationProfile,
    pricingTiers,
    summitHeight: formData.get("summitHeight") as string || null,
    guideName: formData.get("guideName") as string || null,
    guideTitle: formData.get("guideTitle") as string || null,
    guideImage: formData.get("guideImage") as string || null,
    guideQuote: formData.get("guideQuote") as string || null,
    ctaRating: formData.get("ctaRating") as string || null,
    ctaClimberCount: formData.get("ctaClimberCount") as string || null,
    routeMapImage: formData.get("routeMapImage") as string || null,
    inclusions,
    exclusions,
    faqs,
    featuredImage: formData.get("featuredImage") as string || null,
    gallery,
    galleryAlts,
    isActive: formData.get("isActive") === "on",
  };

  if (id && id !== "new") {
    await prisma.trekkingRoute.update({
      where: { id },
      data,
    });
  } else {
    await prisma.trekkingRoute.create({
      data,
    });
  }

    await disposeFormDeletions(formData, ["featuredImage", "routeMapImage", "gallery"]);
  } catch (e) {
    console.error("Save route failed:", e);
    return {
      error:
        e instanceof Error
          ? e.message
          : "Save failed. Please check the form and try again.",
    };
  }

  revalidateRoutePages();
  redirect("/admin/routes");
}

async function deleteRoute(formData: FormData) {
  "use server";

  await requireRole("ADMIN");

  const id = formData.get("id") as string;

  // Check for departures
  const departureCount = await prisma.groupDeparture.count({
    where: { routeId: id },
  });

  if (departureCount > 0) {
    throw new Error("Cannot delete route with existing departures");
  }

  await prisma.trekkingRoute.delete({ where: { id } });
  revalidateRoutePages();
  redirect("/admin/routes");
}

export default async function RouteEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const route = await getRoute(id);

  if (id !== "new" && !route) {
    notFound();
  }

  const isNew = id === "new";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/admin/routes"
            className="p-2 hover:bg-slate-100 rounded-lg"
          >
            <ArrowLeft className="w-5 h-5 text-slate-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isNew ? "Add Route" : "Edit Route"}
            </h1>
            <p className="text-slate-600 mt-1">
              {isNew ? "Create a new Kilimanjaro route" : route?.title}
            </p>
          </div>
        </div>
        {!isNew && route?.isActive && (
          <a
            href={`/trekking/${route.slug}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            <Eye className="w-4 h-4" />
            View Route
          </a>
        )}
      </div>

      <FormShell action={saveRoute} className="space-y-6">
        <input type="hidden" name="id" value={id} />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Basic Info */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-6">
              <h2 className="text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
                Basic Information
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <SlugTitleFields
                  defaultTitle={route?.title || ""}
                  defaultSlug={route?.slug || ""}
                  titleLabel="Route Name"
                  titlePlaceholder="e.g., Lemosho Route"
                  slugPlaceholder="lemosho-route"
                  slugPrefix="/trekking/"
                />

                <div>
                  <label htmlFor="field-duration" className="block text-sm font-medium text-slate-700 mb-2">
                    Duration *
                  </label>
                  <input
                    id="field-duration"
                    type="text"
                    name="duration"
                    required
                    defaultValue={route?.duration || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    placeholder="e.g., 8 Days"
                  />
                </div>

                <div>
                  <label htmlFor="field-durationDays" className="block text-sm font-medium text-slate-700 mb-2">
                    Duration (Days) *
                  </label>
                  <input
                    id="field-durationDays"
                    type="number"
                    name="durationDays"
                    required
                    defaultValue={route?.durationDays || 7}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="field-physicalRating" className="block text-sm font-medium text-slate-700 mb-2">
                    Physical Rating
                  </label>
                  <select
                    id="field-physicalRating"
                    name="physicalRating"
                    defaultValue={route?.physicalRating || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  >
                    <option value="">Select difficulty</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Challenging">Challenging</option>
                    <option value="Difficult">Difficult</option>
                    <option value="Very Difficult">Very Difficult</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="field-successRate" className="block text-sm font-medium text-slate-700 mb-2">
                    Success Rate (%)
                  </label>
                  <input
                    id="field-successRate"
                    type="number"
                    name="successRate"
                    min="0"
                    max="100"
                    defaultValue={route?.successRate || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    placeholder="e.g., 95"
                  />
                </div>

                <div>
                  <label htmlFor="field-startPoint" className="block text-sm font-medium text-slate-700 mb-2">
                    Start Point
                  </label>
                  <input
                    id="field-startPoint"
                    type="text"
                    name="startPoint"
                    defaultValue={route?.startPoint || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    placeholder="e.g., Londorossi Gate"
                  />
                </div>

                <div>
                  <label htmlFor="field-endPoint" className="block text-sm font-medium text-slate-700 mb-2">
                    End Point
                  </label>
                  <input
                    id="field-endPoint"
                    type="text"
                    name="endPoint"
                    defaultValue={route?.endPoint || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    placeholder="e.g., Mweka Gate"
                  />
                </div>

                <div>
                  <label htmlFor="field-maxPeople" className="block text-sm font-medium text-slate-700 mb-2">
                    Max Group Size
                  </label>
                  <input
                    id="field-maxPeople"
                    type="number"
                    name="maxPeople"
                    defaultValue={route?.maxPeople || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="field-ageRange" className="block text-sm font-medium text-slate-700 mb-2">
                    Age Range
                  </label>
                  <input
                    id="field-ageRange"
                    type="text"
                    name="ageRange"
                    defaultValue={route?.ageRange || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    placeholder="e.g., 12 - 80+"
                  />
                </div>

                <div>
                  <label htmlFor="field-summitHeight" className="block text-sm font-medium text-slate-700 mb-2">
                    Summit Height
                  </label>
                  <input
                    id="field-summitHeight"
                    type="text"
                    name="summitHeight"
                    defaultValue={route?.summitHeight || ""}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    placeholder="e.g., 5,895m"
                  />
                  <p className="text-xs text-slate-400 mt-1">Displayed in hero section</p>
                </div>
              </div>

              <div>
                <label htmlFor="field-overview" className="block text-sm font-medium text-slate-700 mb-2">
                  Overview *
                </label>
                <textarea
                  id="field-overview"
                  name="overview"
                  required
                  rows={5}
                  defaultValue={route?.overview || ""}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  placeholder="Describe this route..."
                />
              </div>
            </div>

            {/* Highlights */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
                Highlights
              </h2>
              <ListEditor
                name="highlights"
                defaultValue={route?.highlights || []}
                placeholder="Add a highlight and press Enter"
              />
            </div>

            {/* Inclusions & Exclusions */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-6">
              <h2 className="text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
                Inclusions & Exclusions
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-3">
                    What&apos;s Included
                  </label>
                  <ListEditor
                    name="inclusions"
                    defaultValue={route?.inclusions || []}
                    placeholder="Add inclusion and press Enter"
                    variant="success"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-3">
                    What&apos;s Not Included
                  </label>
                  <ListEditor
                    name="exclusions"
                    defaultValue={route?.exclusions || []}
                    placeholder="Add exclusion and press Enter"
                    variant="danger"
                  />
                </div>
              </div>
            </div>

            {/* Itinerary */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
                Itinerary
              </h2>
              <ItineraryEditor
                name="itinerary"
                defaultValue={
                  route?.itinerary as ComponentProps<typeof ItineraryEditor>["defaultValue"]
                }
              />
            </div>

            {/* Elevation Profile */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
                Elevation Profile
              </h2>
              <ElevationProfileEditor
                name="elevationProfile"
                defaultValue={route?.elevationProfile as { day: number; elevation: number; camp: string; label?: string }[] | null}
                itinerary={route?.itinerary as { day: number; title: string; description: string; elevation?: string; distance?: string; duration?: string; camp?: string; meals?: string; tags?: string[]; image?: string }[] | null}
              />
            </div>

            {/* Pricing Tiers */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
                Pricing Tiers
              </h2>
              <p className="text-sm text-slate-500">
                Define group pricing tiers. Leave empty to use default pricing on the frontend.
              </p>
              <PricingTiersEditor
                name="pricingTiers"
                defaultValue={route?.pricingTiers as { groupSize: string; description: string; price: number; savings?: number; featured?: boolean }[] | null}
              />
            </div>

            {/* FAQs */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-semibold text-slate-900 pb-4 border-b border-slate-200">
                FAQs
              </h2>
              <FaqsEditor
                name="faqs"
                defaultValue={route?.faqs as { question: string; answer: string }[] | null}
              />
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Status */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900">Status</h3>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  name="isActive"
                  defaultChecked={route?.isActive ?? true}
                  className="w-5 h-5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-slate-700">Active (visible on site)</span>
              </label>
            </div>

            {/* Featured Image */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900">Images</h3>

              <ImageUploadField
                name="featuredImage"
                defaultValue={route?.featuredImage}
                folder="routes"
                label="Featured Image"
                helpText="Main image shown in listings and hero sections"
                deleteFromR2
                deferDeletion
              />

              <ImageUploadField
                name="routeMapImage"
                defaultValue={route?.routeMapImage}
                folder="routes"
                label="Route Map Image"
                helpText="Map showing the trekking route"
                deleteFromR2
                deferDeletion
              />

              <GalleryUploadField
                name="gallery"
                defaultValue={route?.gallery || []}
                folder="routes"
                label="Photo Gallery"
                helpText="Additional photos for the route page. Add alt text under each image for SEO + accessibility."
                maxImages={12}
                deleteFromR2
                deferDeletion
                altsName="galleryAlts"
                defaultAlts={(route?.galleryAlts as Record<string, { alt: string; caption?: string }> | null) ?? undefined}
              />
            </div>

            {/* SEO */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900">SEO</h3>
              <MetaSeoFields
                defaultMetaTitle={route?.metaTitle || ""}
                defaultMetaDescription={route?.metaDescription || ""}
              />
            </div>

            {/* Expert Guide */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900">Expert Guide</h3>
              <p className="text-xs text-slate-500">Shown in the sidebar &ldquo;Your Expert Guide&rdquo; card on the route page.</p>

              <div>
                <label htmlFor="field-guideName" className="block text-sm font-medium text-slate-700 mb-2">
                  Guide Name
                </label>
                <input
                  id="field-guideName"
                  type="text"
                  name="guideName"
                  defaultValue={route?.guideName || ""}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  placeholder="e.g., Florent Ipananga"
                />
              </div>

              <div>
                <label htmlFor="field-guideTitle" className="block text-sm font-medium text-slate-700 mb-2">
                  Guide Title
                </label>
                <input
                  id="field-guideTitle"
                  type="text"
                  name="guideTitle"
                  defaultValue={route?.guideTitle || ""}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  placeholder="e.g., Co-Founder & Trekking Expert"
                />
              </div>

              <ImageUploadField
                name="guideImage"
                defaultValue={route?.guideImage}
                folder="guides"
                label="Guide Photo"
                helpText="Square photo works best (e.g., 200x200)"
                deleteFromR2
              />

              <div>
                <label htmlFor="field-guideQuote" className="block text-sm font-medium text-slate-700 mb-2">
                  Guide Quote
                </label>
                <textarea
                  id="field-guideQuote"
                  name="guideQuote"
                  rows={3}
                  defaultValue={route?.guideQuote || ""}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  placeholder="e.g., The mountain teaches patience and rewards determination."
                />
              </div>
            </div>

            {/* CTA Stats */}
            <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
              <h3 className="font-semibold text-slate-900">CTA Trust Stats</h3>
              <p className="text-xs text-slate-500">Trust badges shown in the CTA section. Leave empty for defaults.</p>

              <div>
                <label htmlFor="field-ctaRating" className="block text-sm font-medium text-slate-700 mb-2">
                  Rating
                </label>
                <input
                  id="field-ctaRating"
                  type="text"
                  name="ctaRating"
                  defaultValue={route?.ctaRating || ""}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  placeholder="e.g., 4.9/5"
                />
              </div>

              <div>
                <label htmlFor="field-ctaClimberCount" className="block text-sm font-medium text-slate-700 mb-2">
                  Climber Count
                </label>
                <input
                  id="field-ctaClimberCount"
                  type="text"
                  name="ctaClimberCount"
                  defaultValue={route?.ctaClimberCount || ""}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  placeholder="e.g., 2,500+"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/admin/routes"
            className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="px-6 py-2 bg-amber-600 text-[var(--primary-dark)] rounded-lg hover:bg-amber-700"
          >
            {isNew ? "Create Route" : "Save Changes"}
          </button>
        </div>
      </FormShell>

      {!isNew && (
        <div className="flex items-center justify-start">
          <form action={deleteRoute}>
            <input type="hidden" name="id" value={id} />
            <ConfirmDeleteButton message="Are you sure you want to delete this route? This cannot be undone." label="Delete Route" />
          </form>
        </div>
      )}
    </div>
  );
}
