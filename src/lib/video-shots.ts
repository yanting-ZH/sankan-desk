/**
 * 短视频分镜解析与 MiniMax 请求参数换算。
 *
 * 工作流的分镜不是稳定 JSON，而是一段多行文本。这里不依赖“一行正则”：
 * 先截取完整文本块，再按编号/时间轴切分镜头，最后解析每个镜头的字段。
 */

export interface VideoShot {
  num: number;
  timeRange: string;
  startSeconds: number;
  endSeconds: number;
  targetSeconds: number;
  visual: string;
  voiceover: string;
  subtitle: string;
  material: string;
  prompt: string;
  raw: string;
}

export const SHOT_START_LABELS = [
  "分镜脚本",
  "分镜头",
  "分镜",
  "视频脚本",
  "镜头脚本",
] as const;

export const SHOT_END_LABELS = [
  "完整口播稿",
  "封面文案",
  "发布文案",
  "话题标签",
  "音乐与节奏建议",
  "事实依据",
  "人工审核提醒",
] as const;

const TIME_RANGE_RE =
  /(\d+(?:\.\d+)?)\s*(?:-|–|—|至|~|～)\s*(\d+(?:\.\d+)?)\s*(?:秒|s(?:ec(?:ond)?s?)?)/i;

const EMPTY_VALUES = new Set([
  "无",
  "暂无",
  "没有",
  "无。",
  "无分镜",
  "none",
  "null",
  "n/a",
  "na",
  "-",
  "—",
  "--",
]);

export function isMeaningful(value: string | null | undefined): boolean {
  const trimmed = (value ?? "").replace(/\s+/g, " ").trim();
  if (!trimmed) return false;
  return !EMPTY_VALUES.has(trimmed.toLowerCase());
}

function stripOuterBrackets(value: string): string {
  return value
    .trim()
    .replace(/^[<《【\[]\s*/, "")
    .replace(/\s*[>》】\]]$/, "")
    .trim();
}

function parseShotNumber(value: string): { num?: number; rest: string } {
  const match = value.match(/^\s*(?:镜头\s*)?(\d{1,2})\s*[.、)）:：]\s*/);
  if (!match) return { rest: value.trim() };
  return {
    num: Number.parseInt(match[1], 10),
    rest: value.slice(match[0].length).trim(),
  };
}

function isShotStart(line: string): boolean {
  if (/^\s*(?:镜头\s*)?\d{1,2}\s*[.、)）:：]/.test(line)) return true;
  return TIME_RANGE_RE.test(line);
}

function splitSegments(value: string): string[] {
  return value
    .split(/[｜|]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function parseLabeledSegment(segment: string): {
  label: string;
  value: string;
} | null {
  const match = segment.match(
    /^(画面|口播|屏幕字幕|字幕|素材要求|运镜|镜头|时长|旁白)\s*[：:]\s*([\s\S]*)$/,
  );
  if (!match) return null;
  return { label: match[1], value: match[2].trim() };
}

function buildShotPrompt(input: {
  num: number;
  timeRange: string;
  visual: string;
  voiceover: string;
  material: string;
}): string {
  const parts = [
    `竖版 9:16 短视频分镜，第 ${input.num} 镜，时间范围 ${input.timeRange}。`,
    input.visual ? `画面：${input.visual}。` : "",
    input.voiceover ? `口播氛围：${input.voiceover}。` : "",
    input.material ? `素材参考：${input.material}。` : "",
    "编辑杂志感构图，自然光，色彩克制，高清，电影级质感，主体稳定，镜头运动连贯。",
    "画面中不要生成字幕、水印、品牌标识或无关文字；屏幕字幕和品牌信息由后期叠加。",
  ];
  return parts.filter(Boolean).join("").slice(0, 1900);
}

function parseShotChunk(chunk: string, fallbackNum: number): VideoShot | null {
  const raw = chunk.trim();
  if (!raw) return null;

  const { num, rest } = parseShotNumber(raw);
  const withoutBrackets = stripOuterBrackets(rest);
  const timeMatch = withoutBrackets.match(TIME_RANGE_RE);
  if (!timeMatch) return null;

  const startSeconds = Number.parseFloat(timeMatch[1]);
  const endSeconds = Number.parseFloat(timeMatch[2]);
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
    return null;
  }

  const segments = splitSegments(withoutBrackets);
  let visual = "";
  let voiceover = "";
  let subtitle = "";
  let material = "";
  const looseSegments: string[] = [];

  for (const segment of segments) {
    const labeled = parseLabeledSegment(segment);
    if (!labeled) {
      const loose = segment.replace(TIME_RANGE_RE, "").trim();
      if (loose) looseSegments.push(loose);
      continue;
    }
    switch (labeled.label) {
      case "画面":
        visual = visual || labeled.value;
        break;
      case "口播":
      case "旁白":
        voiceover = voiceover || labeled.value;
        break;
      case "屏幕字幕":
      case "字幕":
        subtitle = subtitle || labeled.value;
        break;
      case "素材要求":
      case "运镜":
      case "镜头":
      case "时长":
        material = material || labeled.value;
        break;
      default:
        break;
    }
  }

  // 兼容没有字段标签的工作流写法：
  // <0-3s｜画面描述｜口播｜屏幕字幕｜素材要求>
  if (!visual) visual = looseSegments[0] ?? "";
  if (!voiceover) voiceover = looseSegments[1] ?? "";
  if (!subtitle) subtitle = looseSegments[2] ?? "";
  if (!material) material = looseSegments[3] ?? "";

  const shotNum = num ?? fallbackNum;
  const duration = Math.max(0, endSeconds - startSeconds);
  const timeRange = timeMatch[0].replace(/\s+/g, "");
  const prompt = buildShotPrompt({
    num: shotNum,
    timeRange,
    visual,
    voiceover,
    material,
  });

  return {
    num: shotNum,
    timeRange,
    startSeconds,
    endSeconds,
    targetSeconds: duration,
    visual: visual.replace(/\s*\n\s*/g, " ").trim(),
    voiceover: voiceover.replace(/\s*\n\s*/g, " ").trim(),
    subtitle: subtitle.replace(/\s*\n\s*/g, " ").trim(),
    material: material.replace(/\s*\n\s*/g, " ").trim(),
    prompt,
    raw,
  };
}

/**
 * 解析“分镜脚本”到下一个固定字段之间的多行文本。
 * 支持 1. / 1、 / 1) 、全半角竖线、全半角冒号、0-3秒 / 0–3秒 / 0至3秒 / 0-3s。
 */
export function parseVideoShots(block: string): VideoShot[] {
  const normalized = block.replace(/\r\n?/g, "\n").trim();
  if (!isMeaningful(normalized)) return [];

  const lines = normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const line of lines) {
    if (chunks.length === 0 || isShotStart(line)) {
      chunks.push(line);
    } else {
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}\n${line}`;
    }
  }

  const shots = chunks
    .map((chunk, index) => parseShotChunk(chunk, index + 1))
    .filter((shot): shot is VideoShot => shot !== null)
    .sort((a, b) => a.num - b.num);

  // 极端情况下分镜没有编号、也没有时间轴：保留为一条可读的提示，避免静默丢失。
  if (shots.length === 0) {
    const fallback = lines.join(" ").slice(0, 1200);
    if (!isMeaningful(fallback)) return [];
    return [
      {
        num: 1,
        timeRange: "时长未标注",
        startSeconds: 0,
        endSeconds: 6,
        targetSeconds: 6,
        visual: fallback,
        voiceover: "",
        subtitle: "",
        material: "",
        prompt: buildShotPrompt({
          num: 1,
          timeRange: "约 6 秒",
          visual: fallback,
          voiceover: "",
          material: "",
        }),
        raw: block.trim(),
      },
    ];
  }

  return shots;
}

/**
 * 把多个分镜合并成一条连续视频提示词。
 *
 * MiniMax-Hailuo-2.3 单次最长 10 秒，因此把分镜压缩进一条 10 秒成片；
 * 提示词明确要求动作匹配、视线匹配、同方向运镜或光影过渡，避免四段独立视频。
 */
export function buildCombinedVideoPrompt(shots: VideoShot[]): string {
  const ordered = [...shots].sort((a, b) => a.num - b.num);
  if (ordered.length === 0) return "";

  const totalTarget = ordered.reduce(
    (sum, shot) => sum + Math.max(0, shot.targetSeconds),
    0,
  );
  const duration = videoDurationForShot(totalTarget);
  const shotLines = ordered
    .map((shot, index) => {
      const fields = [
        shot.visual ? `画面：${shot.visual}` : "",
        shot.voiceover ? `口播：${shot.voiceover}` : "",
        shot.subtitle ? `后期字幕：${shot.subtitle}` : "",
        shot.material ? `素材：${shot.material}` : "",
      ].filter(Boolean);
      return `${index + 1}. ${shot.timeRange}｜${fields.join("｜")}`;
    })
    .join("\n");

  return [
    `竖版 9:16 单一连续短视频，把 ${ordered.length} 个分镜压缩为一条 ${duration} 秒成片（原始分镜合计约 ${Math.round(totalTarget)} 秒）。`,
    "叙事必须连续，不要输出分段视频；镜头之间使用动作接动作、视线接视线、同方向运镜、前景遮挡或光影渐变自然过渡，禁止硬切、黑场、闪白、分屏和明显跳变。",
    shotLines,
    "全片统一色调、人物与商品外观；编辑杂志感、自然光、色彩克制、高清、真实质感，节奏紧凑。",
    "画面内不要生成字幕、水印、品牌标识或无关文字；屏幕字幕和品牌信息由后期叠加。",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 1850);
}

/** 生成一张“整片”虚拟镜头，用于单任务视频生成与轮询。 */
export function buildCombinedFilmShot(shots: VideoShot[]): VideoShot {
  const ordered = [...shots].sort((a, b) => a.num - b.num);
  const totalTarget = ordered.reduce(
    (sum, shot) => sum + Math.max(0, shot.targetSeconds),
    0,
  );
  const safeTotal = Math.max(1, Math.min(totalTarget, 600));
  const duration = videoDurationForShot(totalTarget);

  return {
    num: 0,
    timeRange: `完整视频 / ${ordered.length} 镜 / ${duration} 秒`,
    startSeconds: 0,
    endSeconds: safeTotal,
    targetSeconds: safeTotal,
    visual: ordered
      .map((shot, index) => `${index + 1}. ${shot.visual}`)
      .join(" → "),
    voiceover: ordered
      .map((shot) => shot.voiceover)
      .filter(Boolean)
      .join(" "),
    subtitle: "",
    material: "",
    prompt: buildCombinedVideoPrompt(ordered),
    raw: ordered.map((shot) => shot.raw).join("\n"),
  };
}

/** MiniMax-Hailuo-2.3 仅支持 6 秒或 10 秒；10 秒只能使用 768P。 */
export function videoDurationForShot(targetSeconds: number): 6 | 10 {
  return targetSeconds <= 6 ? 6 : 10;
}

export function videoResolutionForDuration(duration: 6 | 10): "768P" {
  return duration === 10 ? "768P" : "768P";
}

export function splitShotTimeRange(timeRange: string): {
  startSeconds: number;
  endSeconds: number;
} | null {
  const match = timeRange.match(TIME_RANGE_RE);
  if (!match) return null;
  const startSeconds = Number.parseFloat(match[1]);
  const endSeconds = Number.parseFloat(match[2]);
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
    return null;
  }
  return { startSeconds, endSeconds };
}
