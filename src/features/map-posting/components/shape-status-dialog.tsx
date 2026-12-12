"use client";

import { useEffect, useMemo, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateShapeStatus } from "../actions/posting-shapes-actions";
import {
  type PostingShapeStatus,
  postingStatusBadgeColors,
  postingStatusConfig,
} from "../config/status-config";
import { MAX_POSTING_COUNT } from "../constants/posting";
import type { MapShape } from "../types/posting-types";
import { unwrapActionResult } from "../utils/action-result";

interface ShapeStatusDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  shape: MapShape | null;
  currentUserId: string;
  isAdmin: boolean;
  isEventActive: boolean;
  onStatusUpdated: (
    id: string,
    newStatus: PostingShapeStatus,
    newMemo: string | null,
    postingCount?: number | null,
  ) => void;
  onDelete?: (id: string) => Promise<void>;
}

export function ShapeStatusDialog({
  isOpen,
  onOpenChange,
  shape,
  currentUserId,
  isAdmin,
  isEventActive,
  onStatusUpdated,
  onDelete,
}: ShapeStatusDialogProps) {
  // Check if the current user owns this shape
  const isOwner = shape?.user_id === currentUserId;
  // Allow edit if user is owner or admin, AND event is active
  const canEdit = (isOwner || isAdmin) && isEventActive;
  const [selectedStatus, setSelectedStatus] =
    useState<PostingShapeStatus>("planned");
  const [postingCount, setPostingCount] = useState<number | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [memo, setMemo] = useState<string>("");
  const [isDeleting, setIsDeleting] = useState(false);

  // ダイアログを開いたら、図形の現在の値をフォームに反映する
  useEffect(() => {
    if (shape?.id && isOpen) {
      setSelectedStatus(shape.status || "planned");
      setMemo(shape.memo || "");
      setPostingCount(shape.posting_count ?? null);
    }
  }, [shape, isOpen]);

  const isCompleted = selectedStatus === "completed";
  const isPostingCountValid =
    postingCount !== null &&
    Number.isInteger(postingCount) &&
    postingCount > 0 &&
    postingCount <= MAX_POSTING_COUNT;

  // 配布完了にするときは配布枚数が必須
  const canSubmit = useMemo(
    () => !isCompleted || isPostingCountValid,
    [isCompleted, isPostingCountValid],
  );

  const handleStatusUpdate = async () => {
    if (!shape?.id) return;

    setIsUpdating(true);
    try {
      const count = isCompleted ? postingCount : null;
      unwrapActionResult(
        await updateShapeStatus(shape.id, selectedStatus, memo || null, count),
      );
      toast.success("ステータスを更新しました");
      onStatusUpdated(shape.id, selectedStatus, memo || null, count);
      onOpenChange(false);
    } catch (error) {
      console.error("Failed to update status:", error);
      toast.error(
        error instanceof Error ? error.message : "更新に失敗しました",
      );
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!shape?.id || !onDelete) return;

    const confirmed = window.confirm(
      "この図形を削除しますか？\n削除すると元に戻せません。",
    );
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      await onDelete(shape.id);
      toast.success("図形を削除しました");
      onOpenChange(false);
    } catch (error) {
      console.error("Failed to delete shape:", error);
      toast.error(
        error instanceof Error ? error.message : "削除に失敗しました",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>配布ステータス{canEdit ? "の変更" : ""}</DialogTitle>
          <DialogDescription>
            {!isEventActive
              ? "このイベントは終了しているため、変更できません"
              : canEdit
                ? "選択した図形の配布ステータスを変更します"
                : "この図形は他のメンバーが作成したため、変更できません"}
            {isAdmin && !isOwner && isEventActive && (
              <span className="mt-1 block text-orange-400">
                管理者として編集中
              </span>
            )}
          </DialogDescription>
        </DialogHeader>
        {/* 作成者情報 */}
        {shape?.user_display_name && (
          <div className="text-muted-foreground text-sm">
            作成者: {shape.user_display_name}
          </div>
        )}
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="status">配布ステータス</Label>
            <Select
              value={selectedStatus}
              onValueChange={(value) =>
                setSelectedStatus(value as PostingShapeStatus)
              }
              disabled={!canEdit}
            >
              <SelectTrigger id="status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(postingStatusConfig).map(([status, config]) => (
                  <SelectItem key={status} value={status}>
                    <div className="flex items-center gap-2">
                      <div
                        className={`h-3 w-3 rounded-full ${postingStatusBadgeColors[status as PostingShapeStatus]}`}
                      />
                      <span>{config.label}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isCompleted &&
            (canEdit ? (
              <div className="space-y-2">
                <Label htmlFor="postingCount">
                  配布枚数 <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="postingCount"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_POSTING_COUNT}
                  value={postingCount ?? ""}
                  onChange={(e) =>
                    setPostingCount(
                      e.target.value ? Number(e.target.value) : null,
                    )
                  }
                  placeholder="配布した枚数を入力"
                />
                {postingCount !== null && !isPostingCountValid && (
                  <p className="text-sm text-red-500">
                    配布枚数は1〜{MAX_POSTING_COUNT}枚で入力してください
                  </p>
                )}
              </div>
            ) : (
              shape?.posting_count != null && (
                <div className="text-muted-foreground text-sm">
                  配布枚数: {shape.posting_count}枚
                </div>
              )
            ))}

          <div className="space-y-2">
            <Label htmlFor="memo">メモ</Label>
            <Textarea
              id="memo"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="地域の特性などを記録"
              rows={3}
              disabled={!canEdit}
            />
          </div>
        </div>
        <DialogFooter className="flex-row justify-between sm:justify-between">
          {canEdit && onDelete ? (
            <Button
              variant="link"
              onClick={handleDelete}
              disabled={isUpdating || isDeleting}
              className="text-gray-600 hover:text-red-600"
            >
              {isDeleting ? "削除中..." : "削除"}
            </Button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isUpdating || isDeleting}
            >
              {canEdit ? "キャンセル" : "閉じる"}
            </Button>
            {canEdit && (
              <Button
                onClick={handleStatusUpdate}
                disabled={isUpdating || isDeleting || !canSubmit}
              >
                {isUpdating ? "更新中..." : "更新する"}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
