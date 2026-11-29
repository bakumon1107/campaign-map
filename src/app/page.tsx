import { ChevronRight, Lock, MapPin, PenTool } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { FeatureKey } from "@/config/site";
import { getSiteSettings } from "@/features/site-settings/services/site-settings";

const FEATURE_CARDS: Record<
  FeatureKey,
  {
    href: string;
    title: string;
    description: string;
    icon: typeof MapPin;
    requiresLogin: boolean;
  }
> = {
  poster: {
    href: "/map/poster",
    title: "ポスター掲示板マップ",
    description:
      "公営ポスター掲示場の位置と貼り付け状況を地図で確認し、貼ったら報告できます。",
    icon: MapPin,
    requiresLogin: false,
  },
  posting: {
    href: "/map/posting",
    title: "ポスティングマップ",
    description:
      "チラシを配布する（した）エリアを地図に描いて、配布予定・完了・枚数を共有できます。",
    icon: PenTool,
    requiresLogin: true,
  },
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const settings = await getSiteSettings();
  const features = settings.features;

  // 有効な機能が1つだけなら、トップを挟まずその機能を開く
  if (features.length === 1) {
    redirect(FEATURE_CARDS[features[0]].href);
  }

  return (
    <div className="container mx-auto max-w-3xl space-y-6 p-4">
      <div className="space-y-1">
        {settings.subtitle && (
          <p className="text-sm text-muted-foreground">{settings.subtitle}</p>
        )}
        <h1 className="text-2xl font-bold">{settings.name}</h1>
        <p className="text-muted-foreground">{settings.description}</p>
        {settings.region?.name && (
          <p className="text-sm text-muted-foreground">
            対象地域: {settings.region.name}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {features.map((key) => {
          const card = FEATURE_CARDS[key];
          const Icon = card.icon;
          return (
            <Link key={key} href={card.href} className="block">
              <Card className="h-full transition-all hover:shadow-lg">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-5 w-5 text-muted-foreground" />
                      <CardTitle className="text-lg">{card.title}</CardTitle>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    {card.description}
                  </p>
                  {card.requiresLogin && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Lock className="h-3 w-3" />
                      メンバーのログインが必要です
                    </p>
                  )}
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
