"use client";

import { MapPin } from "lucide-react";
import { useState } from "react";
import type { PrecinctGroup } from "../utils/precinct-groups";

interface PrecinctJumpProps {
  groups: PrecinctGroup[];
  onJump: (group: PrecinctGroup) => void;
}

/**
 * 投票区を選ぶと、その投票区の掲示板が収まる範囲へ地図を移動するプルダウン。
 * 投票区が2つ未満（番号が「<投票区>-<番号>」の形でない地域など）のときは何も出さない。
 */
export function PrecinctJump({ groups, onJump }: PrecinctJumpProps) {
  const [selected, setSelected] = useState("");

  if (groups.length === 0) return null;

  return (
    // 右上のフィルタの下に置く（フィルタを開いたときはフィルタが上に重なる）
    <div className="absolute right-2 top-14 z-[999] w-48 sm:right-4 sm:top-16 sm:w-56">
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
        <select
          value={selected}
          onChange={(e) => {
            const name = e.target.value;
            setSelected(name);
            const group = groups.find((g) => g.name === name);
            if (group) onJump(group);
          }}
          className="h-9 w-full appearance-none rounded-md border border-input bg-white pl-8 pr-3 text-sm shadow-lg"
          aria-label="投票区へ移動"
        >
          <option value="" disabled>
            投票区へ移動
          </option>
          {groups.map((g) => (
            <option key={g.name} value={g.name}>
              {g.name}（{g.count}か所）
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
