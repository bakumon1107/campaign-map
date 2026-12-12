"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import { useEffect, useRef } from "react";
import type { PolygonLike } from "@/features/site-settings/utils/region-geometry";

export interface RegionPart {
  key: string;
  name: string;
  geojson: PolygonLike;
}

interface Props {
  parts: RegionPart[];
  /** 地図上で手描きした多角形 */
  onDraw: (geojson: PolygonLike) => void;
}

const JAPAN_CENTER: [number, number] = [36.2048, 138.2529];

/** 管理画面: 地域のプレビューと手描き */
export default function RegionEditorMap({ parts, onDraw }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const partsLayerRef = useRef<L.GeoJSON | null>(null);
  const onDrawRef = useRef(onDraw);
  onDrawRef.current = onDraw;

  // 地図の初期化（1回だけ）
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(JAPAN_CENTER, 5);
    L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {
      attribution:
        '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">地理院タイル</a>',
      maxZoom: 18,
    }).addTo(map);

    // 多角形の手描きだけを有効にする
    map.pm.setLang("ja");
    map.pm.addControls({
      position: "topleft",
      drawMarker: false,
      drawCircleMarker: false,
      drawPolyline: false,
      drawRectangle: true,
      drawPolygon: true,
      drawCircle: false,
      drawText: false,
      editMode: false,
      dragMode: false,
      cutPolygon: false,
      removalMode: false,
      rotateMode: false,
    });
    map.on("pm:create", (e) => {
      const geometry = (e.layer as L.Polygon).toGeoJSON().geometry;
      // 描いた図形は一旦消し、親の parts として描き直す
      e.layer.remove();
      if (geometry.type === "Polygon" || geometry.type === "MultiPolygon") {
        onDrawRef.current(geometry as PolygonLike);
      }
    });

    partsLayerRef.current = L.geoJSON(undefined, {
      style: { color: "#2563eb", weight: 2, fillOpacity: 0.15 },
      pmIgnore: true,
    } as L.GeoJSONOptions).addTo(map);

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      partsLayerRef.current = null;
    };
  }, []);

  // 地域が変わったら描き直して全体が見えるようにする
  useEffect(() => {
    const map = mapRef.current;
    const layer = partsLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    for (const part of parts) {
      layer.addData(part.geojson as GeoJSON.Geometry);
    }
    const bounds = layer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [16, 16] });
    }
  }, [parts]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full overflow-hidden rounded-lg border"
    />
  );
}
