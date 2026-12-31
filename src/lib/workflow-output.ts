import {
  isMeaningful,
  parseVideoShots,
  SHOT_START_LABELS,
  type VideoShot,
} from "./video-shots.ts";

export type { VideoShot } from "./video-shots.ts";

export type DecisionStatus = "recommended" | "skipped" | "undecided";

export interface ChannelDecision {
  status: DecisionStatus;
  raw: string;
  reason: string;
}

export interface WeiboPackage {
  decision: ChannelDecision;
  product: string;
  basis: string;
  metrics: string;
  copy: string;
  reviewNote: string;
  hasContent: boolean;
}

export interface XiaohongshuPackage {
  decision: ChannelDecision;
  product: string;
  titles: string[];
  coverCopy: string;
  body: string;
  imageSuggestions: string[];
  hashtags: string;
  commentGuide: string;
  factBasis: string;
  reviewNote: string;
  hasContent: boolean;
}

export interface VideoPackage {
  decision: ChannelDecision;
  product: string;
  positioning: string;
  suggestedDuration: string;
  titles: string[];
  hook: string;
  shots: VideoShot[];
  fullScript: string;
  coverCopy: string;
  publishCopy: string;
  hashtags: string;
  music: string;
  factBasis: string;
  reviewNote: string;
  hasContent: boolean;
}

export interface ContentCard {
  id: string;
  index: number;
  newsTitle: string;
  newsLink: string;
  weibo: WeiboPackage;
  xiaohongshu: XiaohongshuPackage;
  video: VideoPackage;
  checklist: string[];
  raw: string;
  sections: {
    weibo: string;
    xiaohongshu: string;
    video: string;
    checklist: string;
  };
}

export interface ParseWorkflowResult {
  cards: ContentCard[];
  warnings: string[];
}

const CARD_MARKER = /={3,}[\t ]*多平台内容卡片[\t ]*={3,}/g;
const CARD_MARKER_TEST = /={3,}[\t ]*多平台内容卡片[\t ]*={3,}/;
const CARD_MARKER_TEXT = "===== 多平台内容卡片 =====";
const SECTION_SHAPE_TEST =
  /[-=]{3,}[ \t]*微博发布包[ \t]*[-=]{3,}[\s\S]*[-=]{3,}[ \t]*小红书发布包[ \t]*[-=]{3,}[\s\S]*[-=]{3,}[ \t]*短视频发布包[ \t]*[-=]{3,}/;

const SECTION_RE =
  /^[ \t]*[-=]{3,}[ \t]*(微博发布包|小红书发布包|短视频发布包|统一审核清单)[ \t]*[-=]{3,}[ \t]*$/gm;

const SECTION_FIELD_LABELS = [
  "平台",
  "推荐决策",
  "推荐商品",
  "商品依据",
  "经营指标",
  "微博文案",
  "笔记标题",
  "封面文案",
  "正文",
  "配图建议",
  "话题标签",
  "评论区引导",
  "事实依据",
  "视频定位",
  "建议时长",
  "视频标题",
  "开场钩子",
  "分镜脚本",
  "分镜头",
  "分镜",
  "视频脚本",
  "镜头脚本",
  "完整口播稿",
  "发布文案",
  "音乐与节奏建议",
  "人工审核提醒",
] as const;

const HEADER_FIELD_LABELS = ["新闻标题", "新闻链接"] as const;

const SKIP_DECISIONS = new Set(["不推荐", "skip", "skipped", "跳过"]);
const RECOMMEND_DECISION = "推荐";

function normalizeText(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function labelRegExp(labels: readonly string[]): RegExp {
  const alternatives = [...labels]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  return new RegExp(
    `^[\\t ]*(${alternatives})[\\t ]*(?:[：:][\\t ]*([\\s\\S]*))?$`,
  );
}

/**
 * 按已知字段名逐行提取。字段值可以跨行，直到遇见下一个已知字段。
 */
export function parseFieldMap(
  text: string,
  labels: readonly string[],
): Map<string, string> {
  const map = new Map<string, string>();
  const matcher = labelRegExp(labels);
  let current: string | null = null;

  for (const line of normalizeText(text).split("\n")) {
    const match = line.match(matcher);
    if (match) {
      current = match[1];
      const value = (match[2] ?? "").trim();
      if (!map.has(current)) {
        map.set(current, value);
      } else if (!(map.get(current) ?? "").trim() && value) {
        map.set(current, value);
      }
      continue;
    }

    if (current) {
      const existing = map.get(current) ?? "";
      map.set(current, existing ? `${existing}\n${line}` : line);
    }
  }

  for (const [key, value] of map) {
    map.set(key, value.trim());
  }
  return map;
}

function firstField(
  fields: Map<string, string>,
  labels: readonly string[],
): string {
  for (const label of labels) {
    const value = fields.get(label);
    if (value && value.trim()) return value.trim();
  }
  return "";
}

/**
 * 只把明确写出的“不推荐 / skip / skipped / 跳过”视为跳过。
 * 先按分隔符切出状态词，再做全等比较，避免“不推荐”命中“推荐”的子串。
 */
export function parseDecision(value: string | null | undefined): ChannelDecision {
  const raw = normalizeText(value ?? "");
  if (!raw) {
    return { status: "undecided", raw: "", reason: "" };
  }

  const firstLine = raw.split("\n").find((line) => line.trim()) ?? "";
  const content = firstLine
    .replace(/^\s*推荐决策\s*[：:]\s*/, "")
    .trim();
  const statusPart = content.split(/[：:,，;；|｜\-—]/)[0]?.trim() ?? "";
  const cleanStatus = statusPart
    .replace(/[（(].*$/s, "")
    .replace(/[。.!！?？].*$/s, "")
    .trim();
  const normalizedStatus = cleanStatus.toLowerCase();

  let status: DecisionStatus = "undecided";
  if (SKIP_DECISIONS.has(normalizedStatus)) {
    status = "skipped";
  } else if (normalizedStatus === RECOMMEND_DECISION) {
    status = "recommended";
  }

  let remainder = content;
  if (cleanStatus) {
    remainder = remainder.replace(
      new RegExp(`^\\s*${escapeRegExp(cleanStatus)}`, "i"),
      "",
    );
  }
  remainder = remainder
    .replace(/^\s*(?:[：:,，;；|｜\-—]|[（(])\s*/, "")
    .replace(/\s*[）)]\s*$/, "")
    .trim();

  return {
    status,
    raw: content,
    reason: remainder,
  };
}

/** 把 1. / 1、 / 1) / 全角编号列表拆成独立条目。 */
export function parseNumberedList(value: string | null | undefined): string[] {
  const normalized = normalizeText(value ?? "");
  if (!isMeaningful(normalized)) return [];

  const withLineBreaks = normalized
    .replace(
      /([；;。])\s*(?=(?:\d{1,2}|[一二三四五六七八九十]{1,3}|[①②③④⑤⑥⑦⑧⑨⑩])\s*[.、)）:：])/g,
      "\n",
    )
    .replace(
      /[ \t]+(?=(?:\d{1,2}|[一二三四五六七八九十]{1,3}|[①②③④⑤⑥⑦⑧⑨⑩])\s*[.、)）:：])/g,
      "\n",
    );

  const items: string[] = [];
  for (const rawLine of withLineBreaks.split("\n")) {
    let line = rawLine.trim();
    if (!line) continue;
    line = line
      .replace(
        /^(?:[-*•·]|(?:\d{1,2}|[一二三四五六七八九十]{1,3}|[①②③④⑤⑥⑦⑧⑨⑩])\s*[.、)）:：])\s*/,
        "",
      )
      .trim();
    if (!isMeaningful(line)) continue;
    items.push(line);
  }

  return [...new Set(items)];
}

function splitSections(text: string): {
  header: string;
  weibo: string;
  xiaohongshu: string;
  video: string;
  checklist: string;
} {
  const normalized = normalizeText(text);
  const matches = [...normalized.matchAll(SECTION_RE)];
  const result = {
    header: normalized,
    weibo: "",
    xiaohongshu: "",
    video: "",
    checklist: "",
  };
  if (matches.length === 0) return result;

  result.header = normalized.slice(0, matches[0].index ?? 0);
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const label = match[1];
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? normalized.length;
    const body = normalized.slice(start, end).trim();
    if (label === "微博发布包") result.weibo = body;
    if (label === "小红书发布包") result.xiaohongshu = body;
    if (label === "短视频发布包") result.video = body;
    if (label === "统一审核清单") result.checklist = body;
  }
  return result;
}

function parseWeibo(section: string): WeiboPackage {
  const fields = parseFieldMap(section, SECTION_FIELD_LABELS);
  const copy = fields.get("微博文案")?.trim() ?? "";
  return {
    decision: parseDecision(fields.get("推荐决策")),
    product: fields.get("推荐商品")?.trim() ?? "",
    basis: fields.get("商品依据")?.trim() ?? "",
    metrics: fields.get("经营指标")?.trim() ?? "",
    copy,
    reviewNote: fields.get("人工审核提醒")?.trim() ?? "",
    hasContent: isMeaningful(copy),
  };
}

function parseXiaohongshu(section: string): XiaohongshuPackage {
  const fields = parseFieldMap(section, SECTION_FIELD_LABELS);
  const coverCopy = fields.get("封面文案")?.trim() ?? "";
  const body = fields.get("正文")?.trim() ?? "";
  return {
    decision: parseDecision(fields.get("推荐决策")),
    product: fields.get("推荐商品")?.trim() ?? "",
    titles: parseNumberedList(fields.get("笔记标题")),
    coverCopy,
    body,
    imageSuggestions: parseNumberedList(fields.get("配图建议")),
    hashtags: fields.get("话题标签")?.trim() ?? "",
    commentGuide: fields.get("评论区引导")?.trim() ?? "",
    factBasis: fields.get("事实依据")?.trim() ?? "",
    reviewNote: fields.get("人工审核提醒")?.trim() ?? "",
    hasContent: isMeaningful(coverCopy) || isMeaningful(body),
  };
}

function parseVideo(section: string): VideoPackage {
  const fields = parseFieldMap(section, SECTION_FIELD_LABELS);
  const shotBlock = firstField(fields, SHOT_START_LABELS);
  const shots = parseVideoShots(shotBlock);
  const fullScript = fields.get("完整口播稿")?.trim() ?? "";

  return {
    decision: parseDecision(fields.get("推荐决策")),
    product: fields.get("推荐商品")?.trim() ?? "",
    positioning: fields.get("视频定位")?.trim() ?? "",
    suggestedDuration: fields.get("建议时长")?.trim() ?? "",
    titles: parseNumberedList(fields.get("视频标题")),
    hook: fields.get("开场钩子")?.trim() ?? "",
    shots,
    fullScript,
    coverCopy: fields.get("封面文案")?.trim() ?? "",
    publishCopy: fields.get("发布文案")?.trim() ?? "",
    hashtags: fields.get("话题标签")?.trim() ?? "",
    music: fields.get("音乐与节奏建议")?.trim() ?? "",
    factBasis: fields.get("事实依据")?.trim() ?? "",
    reviewNote: fields.get("人工审核提醒")?.trim() ?? "",
    hasContent: shots.length > 0 || isMeaningful(fullScript),
  };
}

/** 解析单张内容卡片。导出用于单元测试和 Mock 数据复用。 */
export function parseContentCard(text: string, index = 0): ContentCard {
  const normalized = normalizeText(text);
  const sections = splitSections(normalized);
  const header = parseFieldMap(sections.header, HEADER_FIELD_LABELS);
  const newsTitle =
    header.get("新闻标题")?.trim() ||
    normalized
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line && !CARD_MARKER_TEST.test(line)) ||
    "未命名选题";
  const newsLink = header.get("新闻链接")?.trim() ?? "";

  return {
    id: `card-${String(index + 1).padStart(2, "0")}`,
    index: index + 1,
    newsTitle,
    newsLink,
    weibo: parseWeibo(sections.weibo),
    xiaohongshu: parseXiaohongshu(sections.xiaohongshu),
    video: parseVideo(sections.video),
    checklist: parseNumberedList(sections.checklist),
    raw: normalized,
    sections: {
      weibo: sections.weibo,
      xiaohongshu: sections.xiaohongshu,
      video: sections.video,
      checklist: sections.checklist,
    },
  };
}

function dedupeKey(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function collectPayloadStrings(
  value: unknown,
  depth: number,
  output: string[],
  seen: Set<object>,
): void {
  if (depth > 8 || value === null || value === undefined) return;

  if (typeof value === "string") {
    const text = normalizeText(value);
    if (!text) return;

    // 先拆 JSON 字符串，避免把含转义换行的外层 JSON 误当成一张卡片。
    const first = text[0];
    if (first === "{" || first === "[" || first === '"') {
      try {
        const parsed: unknown = JSON.parse(text);
        collectPayloadStrings(parsed, depth + 1, output, seen);
        return;
      } catch {
        // 不是合法 JSON，继续按普通文本处理。
      }
    }

    if (CARD_MARKER_TEST.test(text) || SECTION_SHAPE_TEST.test(text)) {
      output.push(text);
    }
    return;
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) return;
    seen.add(value);
    for (const item of value) {
      collectPayloadStrings(item, depth + 1, output, seen);
    }
    return;
  }

  if (typeof value === "object") {
    if (seen.has(value)) return;
    seen.add(value);
    const priority = [
      "output",
      "outputlist",
      "output_list",
      "result",
      "results",
      "data",
    ];
    const entries = Object.entries(value as Record<string, unknown>);
    entries.sort(([a], [b]) => {
      const ai = priority.indexOf(a.toLowerCase());
      const bi = priority.indexOf(b.toLowerCase());
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
    for (const [, child] of entries) {
      collectPayloadStrings(child, depth + 1, output, seen);
    }
  }
}

/** 从任意深度的 Coze 包装中提取所有卡片正文。 */
export function extractCardTexts(payload: unknown): {
  texts: string[];
  warnings: string[];
} {
  const candidates: string[] = [];
  collectPayloadStrings(payload, 0, candidates, new Set<object>());
  const texts: string[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];

  for (const candidate of candidates) {
    const normalizedCandidate = normalizeText(candidate);
    const matches = [...normalizedCandidate.matchAll(CARD_MARKER)];
    const slices: string[] = [];

    if (matches.length > 0) {
      for (let index = 0; index < matches.length; index += 1) {
        const start = matches[index].index ?? 0;
        const end = matches[index + 1]?.index ?? normalizedCandidate.length;
        slices.push(normalizedCandidate.slice(start, end).trim());
      }
    } else if (
      /[-=]{3,}[ \t]*微博发布包[ \t]*[-=]{3,}/.test(normalizedCandidate) &&
      /[-=]{3,}[ \t]*小红书发布包[ \t]*[-=]{3,}/.test(normalizedCandidate) &&
      /[-=]{3,}[ \t]*短视频发布包[ \t]*[-=]{3,}/.test(normalizedCandidate)
    ) {
      // 兼容未打印卡片大标题、但三段齐全的工作流输出。
      slices.push(`${CARD_MARKER_TEXT}\n${normalizedCandidate}`);
    }

    for (const slice of slices) {
      const key = dedupeKey(slice);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      texts.push(slice);
    }
  }

  if (candidates.length > 0 && texts.length === 0) {
    warnings.push(
      "已收到工作流输出，但没有找到“===== 多平台内容卡片 =====”标记。",
    );
  }

  return { texts, warnings };
}

/**
 * 递归解析 Coze 输出。支持字符串、数组、对象、多层 JSON 字符串，
 * 字段名大小写不敏感，最多下钻 8 层。
 */
export function parseWorkflowOutput(payload: unknown): ParseWorkflowResult {
  const { texts, warnings } = extractCardTexts(payload);
  const cards = texts.map((text, index) => parseContentCard(text, index));

  if (cards.length === 0 && warnings.length === 0) {
    warnings.push("工作流输出为空，或输出中没有可识别的内容卡片。");
  }

  return { cards, warnings };
}
