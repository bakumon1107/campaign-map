import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import PostingPageClient from "@/features/map-posting/components/posting-page";
import { getEventBySlug } from "@/features/map-posting/loaders/posting-events-loaders";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";
import { createClient } from "@/lib/supabase/client";
import { isAdmin, isPostingAdmin } from "@/lib/utils/admin";

export const dynamic = "force-dynamic";

interface PostingEventPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PostingEventPageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEventBySlug(slug);

  if (!event) {
    return { title: "イベントが見つかりません" };
  }

  const settings = await getSiteSettings();
  return {
    title: `${event.title} - ポスティングマップ | ${settings.name}`,
    description: event.description || `${event.title}のポスティングマップ`,
  };
}

export default async function PostingEventPage({
  params,
}: PostingEventPageProps) {
  const { slug } = await params;
  const {
    data: { user },
  } = await createClient().auth.getUser();

  if (!user) {
    return redirect(
      `/sign-in?returnUrl=${encodeURIComponent(`/map/posting/${slug}`)}`,
    );
  }

  const [event, settings] = await Promise.all([
    getEventBySlug(slug),
    getSiteSettings(),
  ]);

  if (!event) {
    return notFound();
  }

  return (
    <PostingPageClient
      userId={user.id}
      eventId={event.id}
      eventTitle={event.title}
      isAdmin={isAdmin(user) || isPostingAdmin(user)}
      isEventActive={event.is_active}
      region={settings.region}
    />
  );
}
