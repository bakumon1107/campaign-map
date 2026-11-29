"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FeatureKey } from "@/config/site";
import {
  COMPLETED_COLOR_PRESETS,
  type CompletedColorKey,
  type CompletedColorPreset,
} from "@/config/status-colors";
import type { SiteSettings } from "@/features/site-settings/types";
import { updateBasicSettingsAction } from "../actions/site-settings-actions";
import {
  SITE_DESCRIPTION_MAX,
  SITE_NAME_MAX,
  SUBTITLE_MAX,
} from "../utils/validate-basic-settings";

const FEATURE_LABELS: Record<FeatureKey, string> = {
  poster: "ポスター掲示板マップ",
  posting: "ポスティングマップ",
};

interface Props {
  settings: SiteSettings;
  /** 掲示板が登録されている全区割り */
  districts: string[];
}

export function BasicSettingsForm({ settings, districts }: Props) {
  const [state, formAction, pending] = useActionState(
    updateBasicSettingsAction,
    null,
  );

  useEffect(() => {
    if (state?.success) toast.success("設定を保存しました");
  }, [state]);

  return (
    <form action={formAction} className="space-y-6">
      {state?.error && (
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">サイトの表示</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="siteName">
              サイト名 <span className="text-red-500">*</span>
            </Label>
            <Input
              id="siteName"
              name="siteName"
              defaultValue={settings.name}
              maxLength={SITE_NAME_MAX}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="subtitle">サブタイトル（見出しの上に表示）</Label>
            <Input
              id="subtitle"
              name="subtitle"
              defaultValue={settings.subtitle}
              maxLength={SUBTITLE_MAX}
              placeholder="例: 2027年 ○○地区の活動"
            />
            <p className="text-xs text-muted-foreground">
              空にすると表示しません
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="siteDescription">説明文</Label>
            <Textarea
              id="siteDescription"
              name="siteDescription"
              defaultValue={settings.description}
              maxLength={SITE_DESCRIPTION_MAX}
              rows={2}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">使う機能</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(Object.keys(FEATURE_LABELS) as FeatureKey[]).map((key) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="features"
                value={key}
                defaultChecked={settings.features.includes(key)}
                className="h-4 w-4"
              />
              {FEATURE_LABELS[key]}
            </label>
          ))}
          <p className="text-xs text-muted-foreground">
            1つだけにすると、トップページを挟まずその機能が開きます
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-6">
          <span className="text-sm font-semibold">完了の色</span>
          <div className="flex gap-2" role="radiogroup" aria-label="完了の色">
            {(
              Object.entries(COMPLETED_COLOR_PRESETS) as [
                CompletedColorKey,
                CompletedColorPreset,
              ][]
            ).map(([key, preset]) => (
              <label key={key} title={preset.label} className="cursor-pointer">
                <input
                  type="radio"
                  name="completedColor"
                  value={key}
                  defaultChecked={settings.completedColor === key}
                  aria-label={preset.label}
                  className="peer sr-only"
                />
                <span
                  className="block h-8 w-8 rounded-full border-2 border-white shadow ring-offset-2 transition peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500"
                  style={{ backgroundColor: preset.color }}
                  aria-hidden
                />
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            ポスター掲示板マップの対象区割り
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {districts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              掲示板データがまだ登録されていません
            </p>
          ) : (
            districts.map((d) => (
              <label key={d} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="targetDistricts"
                  value={d}
                  defaultChecked={settings.targetDistricts.includes(d)}
                  className="h-4 w-4"
                />
                {d}
              </label>
            ))
          )}
          <p className="text-xs text-muted-foreground">
            チェックした区割りの掲示板だけを表示・更新できます。1つもチェックしなければ、すべての区割りが対象になります
          </p>
        </CardContent>
      </Card>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "保存中..." : "保存する"}
      </Button>
    </form>
  );
}
