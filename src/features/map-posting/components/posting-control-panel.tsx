"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { HEADER_HEIGHT } from "@/lib/constants/layout";
import {
  HOUSEHOLD_EMPTY_OUTLINE_COLOR,
  HOUSEHOLD_NO_DATA_COLOR,
} from "../constants/households";
import type { HouseholdLayerStatus } from "../hooks/use-household-layer";
import { getAllEvents } from "../loaders/posting-events-loaders";
import type { PostingEvent } from "../services/posting-events";
import type {
  HouseholdLocalMeta,
  HouseholdSource,
} from "../types/posting-types";
import {
  formatHouseholdAsOf,
  getDensityLegend,
  type HouseholdCategory,
} from "../utils/household-density";

interface PostingControlPanelProps {
  eventId: string;
  eventTitle: string;
  isEventActive: boolean;
  totalPostingCount?: number;
  showOnlyMine: boolean;
  onShowOnlyMineChange: (value: boolean) => void;
  /** 世帯密度レイヤーを使えるか（データURLが設定されているか） */
  householdLayerAvailable?: boolean;
  showHouseholds?: boolean;
  onShowHouseholdsChange?: (value: boolean) => void;
  householdStatus?: HouseholdLayerStatus;
  /** 凡例でチェックを外した区分 */
  hiddenHouseholdCategories?: ReadonlySet<HouseholdCategory>;
  onToggleHouseholdCategory?: (category: HouseholdCategory) => void;
  /** 市区町村の住民登録データの説明。あれば元データを選べるようにする */
  localHouseholdMeta?: HouseholdLocalMeta | null;
  householdSource?: HouseholdSource;
  onHouseholdSourceChange?: (source: HouseholdSource) => void;
}

/** 世帯密度の元データ（住民登録・国勢調査）の切り替え */
function HouseholdSourcePicker({
  meta,
  value,
  onChange,
}: {
  meta: HouseholdLocalMeta;
  value: HouseholdSource;
  onChange?: (source: HouseholdSource) => void;
}) {
  const asOf = formatHouseholdAsOf(meta.asOf);
  const options: Array<{
    source: HouseholdSource;
    label: string;
    note?: string;
  }> = [
    {
      source: "local",
      label: asOf ? `${meta.label}（${asOf}）` : meta.label,
      note: meta.note,
    },
    { source: "census", label: "国勢調査（2025年）" },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="世帯数の元データ"
      style={{
        paddingLeft: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "2px",
      }}
    >
      {options.map((option) => (
        <Fragment key={option.source}>
          <label
            style={{
              fontSize: "11px",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              cursor: "pointer",
              color: value === option.source ? "#333" : "#666",
              fontWeight: value === option.source ? "bold" : "normal",
            }}
          >
            <input
              type="radio"
              name="household-source"
              checked={value === option.source}
              onChange={() => onChange?.(option.source)}
              style={{ cursor: "pointer", margin: 0 }}
            />
            {option.label}
          </label>
          {option.note && (
            <div
              style={{ fontSize: "10px", color: "#666", paddingLeft: "17px" }}
            >
              ※{option.note}
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}

function HouseholdLegend({
  hidden,
  onToggle,
  showBlockHint,
}: {
  /** 寄せると街区（基本単位区）に切り替わる旨を出すか（国勢調査のときだけ） */
  showBlockHint: boolean;
  hidden: ReadonlySet<HouseholdCategory>;
  onToggle?: (category: HouseholdCategory) => void;
}) {
  const swatch = (color: string, opacity = 0.75) => (
    <span
      aria-hidden="true"
      style={{
        display: "inline-block",
        width: "14px",
        height: "10px",
        borderRadius: "2px",
        background: color,
        opacity,
      }}
    />
  );
  // 各区分はチェックで表示・非表示を切り替えられる
  const row = (
    category: HouseholdCategory,
    marker: ReactNode,
    label: string,
  ) => {
    const shown = !hidden.has(category);
    return (
      <label
        key={String(category)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          cursor: "pointer",
          color: shown ? "#444" : "#9ca3af",
        }}
      >
        <input
          type="checkbox"
          checked={shown}
          onChange={() => onToggle?.(category)}
          style={{ cursor: "pointer", margin: 0 }}
        />
        <span style={{ opacity: shown ? 1 : 0.35, display: "inline-flex" }}>
          {marker}
        </span>
        <span>{label}</span>
      </label>
    );
  };
  return (
    <div
      style={{
        fontSize: "11px",
        color: "#444",
        paddingLeft: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "2px",
      }}
    >
      <div>世帯/km²（チェックした区分だけ表示）</div>
      {getDensityLegend().map(({ label, color }, i) =>
        row(i, swatch(color), label),
      )}
      {row(
        "empty",
        <span
          aria-hidden="true"
          style={{
            display: "inline-block",
            width: "14px",
            height: "10px",
            borderRadius: "2px",
            border: `1px solid ${HOUSEHOLD_EMPTY_OUTLINE_COLOR}`,
          }}
        />,
        "世帯なし",
      )}
      {row("nodata", swatch(HOUSEHOLD_NO_DATA_COLOR, 0.4), "データなし")}
      {showBlockHint && (
        <div style={{ marginTop: "2px", color: "#666" }}>
          寄せると街区ごとに表示
        </div>
      )}
    </div>
  );
}

export function PostingControlPanel({
  eventId,
  eventTitle,
  isEventActive,
  totalPostingCount,
  showOnlyMine,
  onShowOnlyMineChange,
  householdLayerAvailable = false,
  showHouseholds = false,
  onShowHouseholdsChange,
  householdStatus = "idle",
  hiddenHouseholdCategories = new Set(),
  onToggleHouseholdCategory,
  localHouseholdMeta = null,
  householdSource = "census",
  onHouseholdSourceChange,
}: PostingControlPanelProps) {
  const router = useRouter();
  const [events, setEvents] = useState<PostingEvent[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // イベント一覧を取得
  useEffect(() => {
    getAllEvents().then(setEvents).catch(console.error);
  }, []);

  // ドロップダウン外クリックで閉じる
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleEventSelect = (slug: string) => {
    setIsDropdownOpen(false);
    router.push(`/map/posting/${slug}`);
  };

  return (
    <div
      style={{
        position: "fixed",
        top: `${HEADER_HEIGHT + 16}px`,
        right: "10px",
        zIndex: 45,
        background: "white",
        padding: "10px",
        borderRadius: "5px",
        boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      <div ref={dropdownRef} style={{ position: "relative" }}>
        <button
          type="button"
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          style={{
            fontSize: "14px",
            fontWeight: "bold",
            color: "#333",
            background: "none",
            border: "none",
            cursor: events.length > 1 ? "pointer" : "default",
            display: "flex",
            alignItems: "center",
            gap: "4px",
            padding: 0,
          }}
        >
          {eventTitle}
          {!isEventActive && (
            <span
              style={{
                fontSize: "11px",
                color: "#666",
                fontWeight: "normal",
              }}
            >
              (終了)
            </span>
          )}
          {events.length > 1 && (
            <ChevronDown
              size={16}
              style={{
                transform: isDropdownOpen ? "rotate(180deg)" : "none",
                transition: "transform 0.2s",
              }}
            />
          )}
        </button>
        {isDropdownOpen && events.length > 0 && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              right: 0,
              marginTop: "4px",
              background: "white",
              borderRadius: "5px",
              boxShadow: "0 2px 10px rgba(0,0,0,0.15)",
              minWidth: "250px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "8px 12px",
                fontSize: "11px",
                color: "#666",
                borderBottom: "1px solid #eee",
              }}
            >
              表示するポスティングイベントを切り替える
            </div>
            {events.map((event) => {
              const isCurrent = event.id === eventId;
              return (
                <button
                  key={event.id}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => !isCurrent && handleEventSelect(event.slug)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    fontSize: "13px",
                    textAlign: "left",
                    background: isCurrent ? "#f3f4f6" : "none",
                    border: "none",
                    cursor: isCurrent ? "default" : "pointer",
                    color: isCurrent ? "#999" : "#333",
                  }}
                  onMouseEnter={(e) => {
                    if (!isCurrent) {
                      e.currentTarget.style.background = "#f3f4f6";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isCurrent) {
                      e.currentTarget.style.background = "none";
                    }
                  }}
                >
                  {event.title}
                  {!event.is_active && (
                    <span
                      style={{
                        marginLeft: "4px",
                        fontSize: "11px",
                        color: "#999",
                      }}
                    >
                      (終了)
                    </span>
                  )}
                  {isCurrent && (
                    <span style={{ marginLeft: "8px", fontSize: "11px" }}>
                      (現在表示中)
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {totalPostingCount !== undefined && (
        <div
          style={{
            fontSize: "13px",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <span>現在の配布枚数</span>
          <span
            style={{
              fontSize: "16px",
              fontWeight: "bold",
            }}
          >
            {totalPostingCount.toLocaleString()}枚
          </span>
        </div>
      )}
      <label
        style={{
          fontSize: "12px",
          display: "flex",
          alignItems: "center",
          gap: "6px",
          cursor: "pointer",
          color: showOnlyMine ? "#2563eb" : "#666",
          fontWeight: showOnlyMine ? "bold" : "normal",
        }}
      >
        <input
          type="checkbox"
          checked={showOnlyMine}
          onChange={(e) => onShowOnlyMineChange(e.target.checked)}
          style={{ cursor: "pointer" }}
        />
        自分のエリアのみ表示
      </label>
      {householdLayerAvailable && (
        <>
          <label
            style={{
              fontSize: "12px",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
              color: showHouseholds ? "#c2410c" : "#666",
              fontWeight: showHouseholds ? "bold" : "normal",
            }}
          >
            <input
              type="checkbox"
              checked={showHouseholds}
              onChange={(e) => onShowHouseholdsChange?.(e.target.checked)}
              style={{ cursor: "pointer" }}
            />
            世帯密度を表示
          </label>
          {showHouseholds && localHouseholdMeta && (
            <HouseholdSourcePicker
              meta={localHouseholdMeta}
              value={householdSource}
              onChange={onHouseholdSourceChange}
            />
          )}
          {showHouseholds &&
            !localHouseholdMeta &&
            householdStatus !== "loading" && (
              <div
                style={{ fontSize: "11px", color: "#666", paddingLeft: "20px" }}
              >
                国勢調査（2025年）
              </div>
            )}
          {showHouseholds && householdStatus === "loading" && (
            <div
              style={{ fontSize: "11px", color: "#666", paddingLeft: "20px" }}
            >
              読み込み中…
            </div>
          )}
          {showHouseholds && householdStatus === "error" && (
            <div
              style={{
                fontSize: "11px",
                color: "#b91c1c",
                paddingLeft: "20px",
              }}
            >
              世帯数データを読み込めませんでした
            </div>
          )}
          {/* 寄せて街区のデータを読み込んでいる間も、表示中の町丁の凡例は出しておく */}
          {showHouseholds && householdStatus !== "error" && (
            <HouseholdLegend
              showBlockHint={householdSource === "census"}
              hidden={hiddenHouseholdCategories}
              onToggle={onToggleHouseholdCategory}
            />
          )}
        </>
      )}
    </div>
  );
}
