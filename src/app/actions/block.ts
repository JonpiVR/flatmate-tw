"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";

const safeBack = (v: FormDataEntryValue | null, locale: string) => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : `/${locale}`;
};

export async function blockUser(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const me = await getUser();
  if (!me) redirect(`/${locale}/login`);
  const id = String(form.get("userId"));
  if (id && id !== me.id) {
    await db.block.upsert({
      where: { blockerId_blockedId: { blockerId: me.id, blockedId: id } },
      create: { blockerId: me.id, blockedId: id },
      update: {},
    });
  }
  revalidatePath("/", "layout");
  redirect(safeBack(form.get("back"), locale));
}

export async function unblockUser(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const me = await getUser();
  if (!me) redirect(`/${locale}/login`);
  await db.block.deleteMany({ where: { blockerId: me.id, blockedId: String(form.get("userId")) } });
  revalidatePath("/", "layout");
  redirect(safeBack(form.get("back"), locale));
}
