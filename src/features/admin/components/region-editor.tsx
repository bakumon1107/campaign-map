"use client";

import { Plus, Search, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SiteRegion } from "@/features/site-settings/types";
import type { PolygonLike } from "@/features/site-settings/utils/region-geometry";
import {
  clearRegionAction,
  saveRegionAction,
  searchRegionAction,
} from "../actions/region-actions";
import type { RegionCandidate } from "../utils/parse-nominatim";
import type { RegionPart } from "./region-editor-map";

const RegionEditorMap = dynamic(() => import("./region-editor-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center rounded-lg border text-sm text-muted-foreground">
      地図を読み込み中...
    </div>
  ),
});

/** 保存済みの地域を編集用の parts に分解する */
function regionToParts(region: SiteRegion | null): RegionPart[] {
  if (!region) return [];
  return region.geojson.coordinates.map((polygon, i) => ({
    key: `saved/${i}`,
    name: `${region.name}（保存済み ${i + 1}）`,
    geojson: { type: "Polygon", coordinates: polygon },
  }));
}

export function RegionEditor({ region }: { region: SiteRegion | null }) {
  const router = useRouter();
  const [parts, setParts] = useState<RegionPart[]>(() => regionToParts(region));
  const [name, setName] = useState(region?.name ?? "");
  // 地域名を手で編集していなければ、追加した市区町村名から自動で付ける
  const [isNameEdited, setIsNameEdited] = useState(!!region?.name);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<RegionCandidate[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, startSearch] = useTransition();
  const [isSaving, startSave] = useTransition();

  const addPart = (part: RegionPart) => {
    if (parts.some((p) => p.key === part.key)) {
      toast.info(`${part.name} は追加済みです`);
      return;
    }
    const next = [...parts, part];
    setParts(next);
    if (!isNameEdited) {
      setName(next.map((p) => p.name).join("・"));
    }
  };

  const handleSearch = () => {
    setSearchError(null);
    startSearch(async () => {
      const result = await searchRegionAction(query);
      if (result.error) {
        setCandidates([]);
        setSearchError(result.error);
        return;
      }
      setCandidates(result.candidates ?? []);
    });
  };

  const handleDraw = (geojson: PolygonLike) => {
    const drawnCount = parts.filter((p) => p.key.startsWith("drawn/")).length;
    addPart({
      key: `drawn/${Date.now()}`,
      name: `手描きの範囲${drawnCount + 1}`,
      geojson,
    });
  };

  const handleSave = () => {
    startSave(async () => {
      const result = await saveRegionAction({
        name,
        parts: parts.map((p) => p.geojson),
      });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("地域を保存しました");
      router.refresh();
    });
  };

  const handleClear = () => {
    if (!window.confirm("地域の設定を解除しますか？")) return;
    startSave(async () => {
      const result = await clearRegionAction();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setParts([]);
      setName("");
      setIsNameEdited(false);
      toast.success("地域の設定を解除しました");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <p className="rounded-md bg-muted p-3 text-sm">
        ここで決めた範囲は、
        <span className="font-semibold">
          ポスター掲示板マップとポスティングマップの両方
        </span>
        に効きます（地図を開く位置・動かせる範囲・範囲の外のグレー表示）。ポスター掲示板マップに出す掲示板の絞り込みは
        <Link href="/admin/poster" className="font-semibold underline">
          「ポスター掲示板マップ」タブ
        </Link>
        の対象区割りで設定します。
      </p>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">市区町村を検索して追加</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              handleSearch();
            }}
          >
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="例: 八王子市、○○町"
              aria-label="市区町村名"
            />
            <Button type="submit" disabled={isSearching || !query.trim()}>
              <Search className="mr-1 h-4 w-4" />
              {isSearching ? "検索中" : "検索"}
            </Button>
          </form>
          {searchError && <p className="text-sm text-red-600">{searchError}</p>}
          {candidates.length > 0 && (
            <ul className="divide-y rounded-md border">
              {candidates.map((c) => (
                <li
                  key={c.key}
                  className="flex items-center justify-between gap-2 p-2 text-sm"
                >
                  <div>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {c.displayName}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      addPart({ key: c.key, name: c.name, geojson: c.geojson })
                    }
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    追加
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            境界データは
            OpenStreetMap（Nominatim）から取得します。見つからない・形が合わない場合は、下の地図の左上のツールで範囲を手で描いて追加できます。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">対象地域</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <RegionEditorMap parts={parts} onDraw={handleDraw} />

          {parts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              まだ地域が追加されていません
            </p>
          ) : (
            <ul className="space-y-1">
              {parts.map((p) => (
                <li
                  key={p.key}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span>{p.name}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setParts(parts.filter((x) => x.key !== p.key))
                    }
                    aria-label={`${p.name} を外す`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <Label htmlFor="regionName">地域名（トップに表示）</Label>
            <Input
              id="regionName"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIsNameEdited(true);
              }}
              maxLength={100}
              placeholder="例: 八王子市"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={handleSave}
              disabled={isSaving || parts.length === 0 || !name.trim()}
            >
              {isSaving ? "保存中..." : "この地域で保存する"}
            </Button>
            {region && (
              <Button
                type="button"
                variant="outline"
                onClick={handleClear}
                disabled={isSaving}
              >
                地域の設定を解除
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            保存すると、ポスター掲示板マップとポスティングマップがこの地域に合わせて開き、地域の周辺より外へは動かせなくなります（地域の外はグレーで表示されます）。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
