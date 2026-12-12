"use client";

import { Archive, ArrowLeft, Copy, HelpCircle, MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { SiteRegion } from "@/features/site-settings/types";
import { statusConfig } from "../config/status-config";
import {
  JP_TO_EN_PREFECTURE,
  type PosterPrefectureKey,
} from "../constants/poster-prefectures";
import {
  getArchivedPosterBoardsMinimal,
  getPosterBoardDetail,
  getPosterBoardsMinimal,
  getPosterBoardsMinimalByDistrict,
} from "../loaders/poster-boards-loaders";
import type {
  BoardStats,
  BoardStatus,
  PosterBoard,
  PosterBoardTotal,
  StatusHistory,
} from "../types/poster-types";
import {
  calculateProgressRate,
  getCompletedCount,
} from "../utils/poster-progress";

// Dynamic import to avoid SSR issues
const PosterMap = dynamic(() => import("./poster-map-with-cluster"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[600px] items-center justify-center">
      地図を読み込み中...
    </div>
  ),
});

import {
  getBoardStatusHistoryAction,
  getPosterBoardStatsAction,
  getPosterBoardStatsByDistrictAction,
  getUserEditedBoardIdsByDistrictAction,
  updateBoardStatusAction,
} from "../actions/poster-boards";

interface DetailedPosterMapClientProps {
  userId?: string;
  prefecture: string;
  prefectureName: string;
  center: [number, number];
  initialStats?: BoardStats;
  boardTotal?: PosterBoardTotal | null;
  userEditedBoardIds?: string[];
  defaultZoom?: number;
  isDistrict?: boolean;
  isArchive?: boolean;
  archiveElectionTerm?: string;
  archiveTermName?: string;
  /** trueなら掲示板読み込み後に全掲示板が収まる範囲へ自動ズームする */
  fitToBoards?: boolean;
  /** 見出しの上・報告画面に出す一文（空なら非表示） */
  subtitle?: string;
  /** 管理画面で設定した対象地域 */
  region?: SiteRegion | null;
}

// ログイン画面へ遷移する前に選んでいた掲示板を、戻ってきた後に開き直すためのキー
const PENDING_BOARD_ID_KEY = "selectedBoardId";
const PENDING_BOARD_AREA_KEY = "selectedBoardPrefecture";

export default function DetailedPosterMapClient({
  userId,
  prefecture,
  prefectureName,
  center,
  initialStats,
  boardTotal,
  userEditedBoardIds,
  defaultZoom,
  isDistrict = false,
  isArchive = false,
  archiveElectionTerm,
  archiveTermName,
  fitToBoards = false,
  subtitle = "",
  region = null,
}: DetailedPosterMapClientProps) {
  const [boards, setBoards] = useState<PosterBoard[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBoard, setSelectedBoard] = useState<PosterBoard | null>(null);
  const [isUpdateDialogOpen, setIsUpdateDialogOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<BoardStatus>("not_yet");
  const [updateNote, setUpdateNote] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [isLoginDialogOpen, setIsLoginDialogOpen] = useState(false);
  const [selectedBoardForLogin, setSelectedBoardForLogin] =
    useState<PosterBoard | null>(null);
  const [history, setHistory] = useState<StatusHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHelpDialog, setShowHelpDialog] = useState(false);
  const [stats, setStats] = useState(initialStats);
  const [_filters, setFilters] = useState({
    selectedStatuses: [
      "not_yet",
      "not_yet_dangerous",
      "reserved",
      "done",
      "error_wrong_place",
      "error_damaged",
      "error_wrong_poster",
      "other",
    ] as BoardStatus[],
    showOnlyMine: false,
  });
  const [userEditedBoardIdsSet, setUserEditedBoardIdsSet] = useState<
    Set<string>
  >(() => {
    return new Set(userEditedBoardIds || []);
  });
  const router = useRouter();

  const openUpdateDialog = useCallback(async (board: PosterBoard) => {
    // 詳細データを取得（対象外の区割りの掲示板は null が返る）
    const fullBoardData = await getPosterBoardDetail(board.id);
    if (!fullBoardData) {
      toast.error("掲示板の詳細情報の取得に失敗しました");
      return;
    }

    setSelectedBoard(fullBoardData);
    setUpdateStatus(fullBoardData.status);
    setUpdateNote("");
    setHistory([]);
    setIsUpdateDialogOpen(true);
  }, []);

  // ログイン後に、ログイン前に選んでいた掲示板の報告ダイアログを開き直す
  const hasRestoredPendingBoardRef = useRef(false);
  useEffect(() => {
    if (!userId || boards.length === 0 || hasRestoredPendingBoardRef.current)
      return;
    hasRestoredPendingBoardRef.current = true;
    let savedBoardId: string | null = null;
    let savedArea: string | null = null;
    try {
      savedBoardId = localStorage.getItem(PENDING_BOARD_ID_KEY);
      savedArea = localStorage.getItem(PENDING_BOARD_AREA_KEY);
      localStorage.removeItem(PENDING_BOARD_ID_KEY);
      localStorage.removeItem(PENDING_BOARD_AREA_KEY);
    } catch {
      return; // プライベートモード等で localStorage が使えない場合は何もしない
    }
    if (!savedBoardId || savedArea !== prefecture) return;

    const savedBoard = boards.find((board) => board.id === savedBoardId);
    if (savedBoard) {
      void openUpdateDialog(savedBoard);
    }
  }, [userId, boards, prefecture, openUpdateDialog]);

  // 報告ダイアログを開いたら、その掲示板の更新履歴を読み込む
  useEffect(() => {
    if (!isUpdateDialogOpen || !selectedBoard || !userId) return;
    let cancelled = false;
    setLoadingHistory(true);
    getBoardStatusHistoryAction(selectedBoard.id)
      .then((data) => {
        if (!cancelled) setHistory(data as unknown as StatusHistory[]);
      })
      .catch(() => {
        if (!cancelled) toast.error("履歴の読み込みに失敗しました");
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isUpdateDialogOpen, selectedBoard, userId]);

  // クリップボードにコピー
  const copyToClipboard = async (text: string, label = "内容") => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label}をコピーしました`);
    } catch (_error) {
      toast.error("コピーに失敗しました");
    }
  };

  const loadBoards = useCallback(async () => {
    try {
      // 最小限のデータのみ取得
      let data: Pick<
        PosterBoard,
        | "id"
        | "lat"
        | "long"
        | "status"
        | "name"
        | "address"
        | "city"
        | "number"
      >[];
      if (isArchive && archiveElectionTerm) {
        // アーカイブモードの場合
        data = await getArchivedPosterBoardsMinimal(
          archiveElectionTerm,
          prefecture,
        );
      } else if (isDistrict) {
        data = await getPosterBoardsMinimalByDistrict(prefecture);
      } else {
        data = await getPosterBoardsMinimal(prefecture);
      }
      setBoards(data as PosterBoard[]);

      // アーカイブモードでは統計情報は初期値のみ使用（再取得しない）
      if (!isArchive) {
        // 統計情報も更新
        const newStats = isDistrict
          ? await getPosterBoardStatsByDistrictAction(prefecture)
          : await getPosterBoardStatsAction(
              prefecture as Parameters<typeof getPosterBoardStatsAction>[0],
            );
        setStats(newStats);

        // 「自分が更新した掲示板」の表示・フィルター用IDを最新化する
        if (userId && isDistrict) {
          const editedIds = await getUserEditedBoardIdsByDistrictAction(
            prefecture,
            userId,
          );
          setUserEditedBoardIdsSet(new Set(editedIds));
        }
      }
    } catch (_error) {
      toast.error("ポスター掲示板の読み込みに失敗しました");
    } finally {
      setLoading(false);
    }
  }, [prefecture, isArchive, archiveElectionTerm, isDistrict, userId]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: ルート遷移時にコンポーネントが再マウントされるため、初回マウント時の単発実行で十分
  useEffect(() => {
    // 初回ロード時に全データをロード
    loadBoards();
  }, []);

  const handleBoardSelect = async (board: PosterBoard) => {
    // アーカイブモードの場合はクリックを無視
    if (isArchive) {
      toast.info("アーカイブデータは読み取り専用です");
      return;
    }

    if (!userId) {
      // ログイン後に同じ掲示板を開き直せるよう覚えておく
      try {
        localStorage.setItem(PENDING_BOARD_ID_KEY, board.id);
        localStorage.setItem(PENDING_BOARD_AREA_KEY, prefecture);
      } catch {
        // localStorage が使えなくてもログイン自体はできるので無視する
      }
      setSelectedBoardForLogin(board);
      setIsLoginDialogOpen(true);
      return;
    }

    await openUpdateDialog(board);
  };

  const handleStatusUpdate = async () => {
    if (!selectedBoard) return;

    setIsUpdating(true);
    try {
      const result = await updateBoardStatusAction(
        selectedBoard.id,
        updateStatus,
        updateNote,
      );
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("ステータスを更新しました");
      setIsUpdateDialogOpen(false);
      setSelectedBoard(null);
      await loadBoards();
    } catch (_error) {
      toast.error("ステータスの更新に失敗しました");
    } finally {
      setIsUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <div className="mb-4 text-lg">読み込み中...</div>
        </div>
      </div>
    );
  }

  // 統計情報を使用（初期値はサーバーから提供されたもの）
  const statusCounts = stats?.statusCounts || {
    not_yet: 0,
    not_yet_dangerous: 0,
    reserved: 0,
    done: 0,
    error_wrong_place: 0,
    error_damaged: 0,
    error_wrong_poster: 0,
    other: 0,
  };
  const registeredCount = stats?.totalCount || 0;
  const actualTotalCount = boardTotal?.total_count || 0;
  const totalCount = actualTotalCount > 0 ? actualTotalCount : registeredCount;
  const completedCount = getCompletedCount(statusCounts);
  const completionRate = calculateProgressRate(completedCount, registeredCount);

  // アーカイブモードの場合のバックリンク先
  const backLink =
    isArchive && archiveElectionTerm
      ? `/map/poster/archive/${archiveElectionTerm}`
      : "/map/poster";

  return (
    <div className="container mx-auto max-w-7xl space-y-3 p-3">
      {/* Archive Notice */}
      {isArchive && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <Archive className="h-5 w-5 text-amber-600" />
          <div>
            <p className="text-sm font-medium text-amber-800">
              アーカイブデータ{archiveTermName && ` - ${archiveTermName}`}
            </p>
            <p className="text-xs text-amber-700">
              このデータは読み取り専用です。ステータスの更新はできません。
            </p>
          </div>
        </div>
      )}

      {/* Header - コンパクト化 */}
      <div className="flex items-center gap-3">
        <Link href={backLink}>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex items-center gap-2 flex-1">
          <div>
            {subtitle && (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            )}
            <h1 className="text-lg font-bold">
              {prefectureName}のポスター掲示板
            </h1>
          </div>
          {!userId && !isArchive && (
            <p className="text-xs text-muted-foreground hidden sm:block">
              閲覧のみ（更新はログインが必要です）
            </p>
          )}
          {!isArchive && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => setShowHelpDialog(true)}
              title="使い方を見る"
            >
              <HelpCircle className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Map - 最優先表示 */}
      <div className="overflow-hidden rounded-lg border bg-card">
        <PosterMap
          boards={boards}
          onBoardClick={handleBoardSelect}
          center={center}
          prefectureKey={
            isDistrict
              ? undefined
              : (JP_TO_EN_PREFECTURE[prefectureName] as PosterPrefectureKey)
          }
          onFilterChange={setFilters}
          userEditedBoardIds={userEditedBoardIdsSet}
          defaultZoom={defaultZoom}
          fitToBoards={fitToBoards}
          region={region}
        />
      </div>

      {/* 統計情報とステータス - 統合版 */}
      <div className="rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* 主要統計 */}
          <div className="flex items-baseline gap-4">
            <div className="flex items-baseline gap-1">
              {actualTotalCount > 0 && (
                <span className="text-2xl font-bold">{registeredCount}</span>
              )}
              <span className="text-xs text-muted-foreground">総数</span>
              <span className="text-xs text-muted-foreground">
                (公表: {totalCount})
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold text-(--status-done)">
                {completedCount}
              </span>
              <span className="text-xs text-muted-foreground">完了</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold text-blue-600">
                {completionRate}%
              </span>
              <span className="text-xs text-muted-foreground">達成率</span>
            </div>
          </div>

          {/* 区切り線 */}
          <div className="hidden sm:block h-6 w-px bg-border" />

          {/* ステータス別内訳 */}
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {(
              [
                "not_yet",
                "not_yet_dangerous",
                "reserved",
                "done",
                "error_wrong_poster",
                "other",
              ] as BoardStatus[]
            ).map((status) => {
              const config = statusConfig[status];
              const count = statusCounts[status] || 0;
              return (
                <div key={status} className="flex items-center gap-1">
                  <div
                    className={`h-2.5 w-2.5 rounded-full shrink-0 ${config.color}`}
                  />
                  <span className="text-xs whitespace-nowrap">
                    {config.shortLabel || config.label}
                    <span className="ml-0.5 font-semibold">{count}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <Dialog open={isLoginDialogOpen} onOpenChange={setIsLoginDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ログインが必要です</DialogTitle>
            <DialogDescription>
              掲示板の状況を更新するにはログインしてください。
            </DialogDescription>
          </DialogHeader>
          {selectedBoardForLogin && (
            <div className="rounded-md bg-muted p-3 text-sm">
              <p className="font-medium">
                {selectedBoardForLogin.number &&
                  `#${selectedBoardForLogin.number} `}
                {selectedBoardForLogin.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {selectedBoardForLogin.city} {selectedBoardForLogin.address}
              </p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                // ログインしない場合は、後で勝手にダイアログが開かないよう保存分を消す
                try {
                  localStorage.removeItem(PENDING_BOARD_ID_KEY);
                  localStorage.removeItem(PENDING_BOARD_AREA_KEY);
                } catch {
                  // 無視
                }
                setIsLoginDialogOpen(false);
              }}
            >
              キャンセル
            </Button>
            <Button
              onClick={() => {
                const returnUrl = `${window.location.pathname}${window.location.search}`;
                router.push(
                  `/sign-in?returnUrl=${encodeURIComponent(returnUrl)}`,
                );
              }}
            >
              ログイン
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isUpdateDialogOpen}
        onOpenChange={(open) => {
          setIsUpdateDialogOpen(open);
          if (!open) setSelectedBoard(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ポスターの状況を報告</DialogTitle>
            <DialogDescription>
              {selectedBoard?.number && `#${selectedBoard.number} `}
              {selectedBoard?.name || selectedBoard?.address}
            </DialogDescription>
          </DialogHeader>
          {selectedBoard && (
            <div className="space-y-2 text-sm">
              {/* 他の区割りの掲示板と取り違えないよう、サブタイトルと区割りを明示する */}
              <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                {subtitle && <span className="font-semibold">{subtitle} </span>}
                「{selectedBoard.district ?? prefectureName}」の掲示場です
              </div>
              <div className="flex items-start justify-between gap-2">
                <p className="text-muted-foreground">
                  {selectedBoard.city} {selectedBoard.address}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 shrink-0 p-0"
                  onClick={() =>
                    copyToClipboard(
                      `${selectedBoard.city ?? ""}${selectedBoard.address ?? ""}`,
                      "住所",
                    )
                  }
                  title="住所をコピー"
                >
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            </div>
          )}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="poster-status">状態</Label>
              <Select
                value={updateStatus}
                onValueChange={(value) => setUpdateStatus(value as BoardStatus)}
              >
                <SelectTrigger id="poster-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(statusConfig).map(([status, config]) => (
                    <SelectItem key={status} value={status}>
                      {config.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="poster-note">メモ（任意）</Label>
              <Textarea
                id="poster-note"
                value={updateNote}
                onChange={(event) => setUpdateNote(event.target.value)}
                placeholder="「ポスターが破れていた」「他のポスターで隠れていた」など"
                rows={3}
              />
            </div>
          </div>
          {/* 更新履歴 */}
          <div className="max-h-48 overflow-y-auto border-t pt-4">
            <h3 className="mb-2 font-semibold">更新履歴</h3>
            {loadingHistory ? (
              <div className="text-sm text-muted-foreground">読み込み中...</div>
            ) : history.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                履歴がありません
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((item) => (
                  <div key={item.id} className="text-sm">
                    <div className="text-muted-foreground">
                      {statusConfig[item.previous_status as BoardStatus]
                        ?.label ||
                        item.previous_status ||
                        "—"}
                      →
                      {statusConfig[item.new_status as BoardStatus]?.label ||
                        item.new_status}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(item.created_at).toLocaleString("ja-JP")}
                      {item.user?.name && (
                        <span className="ml-2">by {item.user.name}</span>
                      )}
                      {item.note && (
                        <span className="ml-2">「{item.note}」</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setIsUpdateDialogOpen(false)}
              disabled={isUpdating}
            >
              キャンセル
            </Button>
            <Button onClick={handleStatusUpdate} disabled={isUpdating}>
              {isUpdating ? "更新中..." : "更新する"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Help Dialog */}
      <Dialog open={showHelpDialog} onOpenChange={setShowHelpDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>使い方</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <h4 className="font-semibold">地図の操作</h4>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                <li>地図をドラッグして移動できます</li>
                <li>ピンチ操作またはボタンでズームできます</li>
                <li>現在地ボタンで自分の位置を表示できます</li>
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-semibold">貼った状況を報告する</h4>
              <p className="text-sm text-muted-foreground">
                地図上のマーカーをタップすると、掲示板の番号・住所・更新履歴を確認し、状況を報告できます（ログインが必要です）。
                フィルターの「自分が更新した掲示板」で、自分が報告した掲示板だけを表示できます。
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="font-semibold">マーカーの色の意味</h4>
              <div className="space-y-2 text-sm">
                {Object.entries(statusConfig).map(([status, config]) => (
                  <div key={status} className="flex items-start gap-2">
                    <div
                      className={`h-3 w-3 rounded-full shrink-0 mt-0.5 ${config.color}`}
                    />
                    <span className="text-xs">{config.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setShowHelpDialog(false)}>閉じる</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
