import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  getActiveEvent,
  getAllEvents,
} from "@/features/map-posting/loaders/posting-events-loaders";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";
import { createClient } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: `ポスティングマップ | ${settings.name}`,
    description: "チラシ配布（ポスティング）の予定・完了エリアを共有できます",
  };
}

export default async function PostingPage() {
  const {
    data: { user },
  } = await createClient().auth.getUser();

  if (!user) {
    return redirect(`/sign-in?returnUrl=${encodeURIComponent("/map/posting")}`);
  }

  // 実施中のイベントへ遷移する
  const activeEvent = await getActiveEvent();
  if (activeEvent) {
    return redirect(`/map/posting/${activeEvent.slug}`);
  }

  // 実施中のイベントがなければ最新のイベントへ
  const allEvents = await getAllEvents();
  if (allEvents.length === 0) {
    return notFound();
  }

  // allEvents は created_at の降順
  return redirect(`/map/posting/${allEvents[0].slug}`);
}
