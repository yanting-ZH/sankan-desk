export type ImageSlotStatus = "idle" | "loading" | "success" | "error";

/** 小红书每篇笔记最多生成 3 张配图，控制调用次数与失败面。 */
export const MAX_XHS_IMAGE_PROMPTS = 3;

export interface ImageSlot {
  status: ImageSlotStatus;
  url?: string;
  error?: string;
  model?: string;
  prompt?: string;
}

export type ShotSlotStatus =
  | "idle"
  | "creating"
  | "polling"
  | "success"
  | "error"
  | "timeout";

export interface ShotSlot {
  status: ShotSlotStatus;
  taskId?: string;
  videoUrl?: string;
  duration?: number;
  resolution?: string;
  error?: string;
  warning?: string;
  rawStatus?: string;
  startedAt?: number;
  width?: number | null;
  height?: number | null;
}
