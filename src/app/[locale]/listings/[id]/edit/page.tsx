import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { MAX_PHOTOS, PUBLIC_URL } from "@/lib/config";
import { imageUrl } from "@/lib/uploads";
import { deleteListing } from "@/app/actions/listing";
import ListingForm from "@/components/ListingForm";
import PhotoManager from "@/components/PhotoManager";
import StatusControls from "@/components/StatusControls";
import CopyLink from "@/components/CopyLink";
import Avatar from "@/components/Avatar";

export const metadata = { robots: { index: false } };

export default async function EditListing({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ created?: string; saved?: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const l = await db.listing.findUnique({
    where: { id },
    include: { photos: { orderBy: { order: "asc" } }, flatmates: { include: { user: true } } },
  });
  if (!l || (l.ownerId !== user.id && user.role !== "admin")) notFound();
  const t = await getTranslations("listingForm");
  const { created, saved } = await searchParams;
  const linked = l.flatmates.filter((f) => f.user && f.userId !== l.ownerId);

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("editTitle")}</h1>
        <Link href={`/listings/${l.id}`} className="text-sm text-teal-700 underline">{t("preview")}</Link>
      </div>
      {(created || saved) && <p className="mb-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{created ? t("createdHint") : t("savedHint")}</p>}

      <section id="photos" className="card mb-6 scroll-mt-20 p-5">
        <h2 className="mb-3 font-semibold">{t("photos")}</h2>
        <PhotoManager listingId={l.id} max={MAX_PHOTOS} initial={l.photos.map((p) => ({ id: p.id, thumb: imageUrl(p.url, true) }))} />
      </section>

      <section className="card mb-6 p-5">
        <h2 className="mb-3 font-semibold">{t("visibility")}</h2>
        <StatusControls id={l.id} status={l.status} />
      </section>

      <section className="card mb-6 p-5">
        <h2 className="mb-1 font-semibold">{t("inviteTitle")}</h2>
        <p className="hint mb-3">{t("inviteHint")}</p>
        {l.flatmateInvite && <CopyLink url={`${PUBLIC_URL}/${locale}/listings/${l.id}/join?code=${l.flatmateInvite}`} />}
        {linked.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-3">
            {linked.map((f) => (
              <span key={f.id} className="flex items-center gap-2 text-sm">
                <Avatar url={f.user!.avatarUrl} name={f.user!.name} size={28} /> {f.user!.name}
              </span>
            ))}
          </div>
        )}
      </section>

      <h2 className="mb-3 text-lg font-semibold">{t("details")}</h2>
      <ListingForm
        locale={locale}
        v={{
          id: l.id,
          title: l.title,
          description: l.description,
          rent: l.rent,
          deposit: l.deposit,
          utilitiesNote: l.utilitiesNote,
          electricityPerKwh: l.electricityPerKwh?.toString() ?? null,
          sizePing: l.sizePing?.toString() ?? null,
          availableFrom: new Date(l.availableFrom.getTime() + 8 * 3600e3).toISOString().slice(0, 10),
          minStayMonths: l.minStayMonths,
          furnished: l.furnished,
          district: l.district,
          nearestMrt: l.nearestMrt,
          address: l.address,
          flatmateCount: l.flatmateCount,
          sharedSpaces: l.sharedSpaces,
          languages: l.languages,
          householdGender: l.householdGender,
          canRegister: l.canRegister,
          canTaxDeclare: l.canTaxDeclare,
          canSubsidy: l.canSubsidy,
          contractType: l.contractType,
          ownerLivesHere: l.flatmates.some((f) => f.userId === l.ownerId),
          flatmateRows: l.flatmates.filter((f) => !f.userId).map((f) => ({ gender: f.gender, age: f.age, note: f.description })),
          seekingAgeMin: l.seekingAgeMin,
          seekingAgeMax: l.seekingAgeMax,
        }}
      />

      <form action={deleteListing} className="mt-10 border-t border-stone-200 pt-6">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={l.id} />
        <button className="btn-danger text-sm">{t("delete")}</button>
      </form>
    </main>
  );
}
