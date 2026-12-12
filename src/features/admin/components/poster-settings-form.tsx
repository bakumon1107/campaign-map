"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SiteSettings } from "@/features/site-settings/types";
import { updatePosterSettingsAction } from "../actions/site-settings-actions";

interface Props {
  settings: SiteSettings;
  /** 掲示板が登録されている全区割り */
  districts: string[];
}

/** ポスター掲示板マップだけに効く設定（対象区割り）。地図の範囲は「地図の範囲」タブで設定する */
export function PosterSettingsForm({ settings, districts }: Props) {
  const [state, formAction, pending] = useActionState(
    updatePosterSettingsAction,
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
          <CardTitle className="text-lg">対象区割り</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            ポスター掲示板マップに出す掲示板の絞り込みです。チェックした区割りの掲示板だけを表示・更新できます。1つもチェックしなければ、すべての区割りが対象になります。
          </p>
          <p className="rounded-md bg-muted p-3 text-sm">
            地図をどの範囲で開くか・どこまで動かせるかは、この設定では変わりません。
            <Link href="/admin/region" className="font-semibold underline">
              「地図の範囲」タブ
            </Link>
            で設定してください（ポスティングマップにも効きます）。
          </p>
          {districts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              掲示板データがまだ登録されていません
            </p>
          ) : (
            <div className="space-y-2">
              {districts.map((d) => (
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
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "保存中..." : "保存する"}
      </Button>
    </form>
  );
}
