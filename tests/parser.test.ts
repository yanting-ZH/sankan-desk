import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseContentCard,
  parseDecision,
  parseFieldMap,
  parseNumberedList,
  parseWorkflowOutput,
} from "../src/lib/workflow-output.ts";
import {
  buildCombinedFilmShot,
  buildCombinedVideoPrompt,
  parseVideoShots,
  splitShotTimeRange,
  videoDurationForShot,
} from "../src/lib/video-shots.ts";
import { MAX_XHS_IMAGE_PROMPTS } from "../src/lib/media-types.ts";
import { miniMaxHttpError } from "../src/lib/upstream-errors.ts";

interface CardOptions {
  title?: string;
  weiboDecision?: string;
  xhsDecision?: string;
  videoDecision?: string;
  shots?: string;
  fullScript?: string;
  imageSuggestions?: string[];
}

function makeCard(options: CardOptions = {}): string {
  const {
    title = "云南保山咖啡进入采收期",
    weiboDecision = "推荐，产区话题相关",
    xhsDecision = "推荐，适合图文笔记",
    videoDecision = "推荐，适合竖屏叙事",
    shots = [
      "1. <0-3秒｜画面：清晨咖啡园，红果挂枝｜口播：你喝的咖啡可能来自云南。｜屏幕字幕：云南保山｜素材要求：晨光实拍>",
      "2. <3-15秒｜画面：农户采摘咖啡果，竹篮特写｜口播：昼夜温差把甜感攒进豆子。｜屏幕字幕：人工采摘｜素材要求：手部特写>",
      "3. <15-30秒｜画面：烘焙机滚筒转动，豆子变色｜口播：中浅烘保留柑橘和红糖甜感。｜屏幕字幕：中浅烘｜素材要求：烘焙特写>",
      "4. <30-45秒｜画面：窗边手冲，热水绕圈注入｜口播：给自己冲一杯。｜屏幕字幕：15g / 240g｜素材要求：自然光>",
    ].join("\n"),
    fullScript = "你喝的咖啡可能来自云南。昼夜温差把甜感攒进豆子。给自己冲一杯。",
    imageSuggestions = [
      "商品包装正面特写，米白背景",
      "咖啡豆原料平铺特写",
      "咖啡产区地形图拼贴",
      "窗边手冲咖啡场景",
    ],
  } = options;

  return `===== 多平台内容卡片 =====
新闻标题：${title}
新闻链接：https://example.com/coffee

----- 微博发布包 -----
推荐决策：${weiboDecision}
推荐商品：保山小粒咖啡豆
商品依据：产地直采
经营指标：客单价 69 元
微博文案：保山的咖啡果开始红了，冲出来是红糖与柑橘的尾韵。
人工审核提醒：复核新闻来源

----- 小红书发布包 -----
平台：小红书
推荐决策：${xhsDecision}
推荐商品：保山小粒咖啡豆
笔记标题：
1. 云南保山咖啡红了
2. 一杯手冲里的红糖与柑橘
3. 咖啡豆怎么选
封面文案：保山咖啡红了
正文：第一次认真喝保山的小粒咖啡，是在一个下雨的下午。豆子磨开有很清楚的柑橘香。
配图建议：
${imageSuggestions.map((item, index) => `${index + 1}. ${item}`).join("\n")}
话题标签：#云南咖啡 #手冲
评论区引导：你喜欢柑橘调还是坚果调？
事实依据：保山产区公开资料
人工审核提醒：冲煮参数需品牌复核

----- 短视频发布包 -----
平台：短视频
推荐决策：${videoDecision}
推荐商品：保山小粒咖啡豆
视频定位：产地溯源 + 手冲教程
建议时长：45秒
视频标题：
1. 云南咖啡到底什么味
2. 45 秒学会一杯手冲
3. 咖啡豆包装上的产区为什么重要
开场钩子：你每天喝的那杯咖啡，豆子可能来自云南保山。
分镜脚本：
${shots}
完整口播稿：${fullScript}
封面文案：云南咖啡红了
发布文案：从保山咖啡园到你的手冲壶。
话题标签：#云南咖啡 #手冲咖啡
音乐与节奏建议：轻快原声吉他
事实依据：保山产区公开资料
人工审核提醒：不得作功效承诺

----- 统一审核清单 -----
1. 新闻来源可核验
2. 商品价格与库存一致
3. 不使用功效化表达
4. 配图不含未授权品牌标识`;
}

describe("决策判断", () => {
  it("只把明确的跳过词视为跳过，不因“不推荐”包含“推荐”而误判", () => {
    assert.equal(parseDecision("推荐，适合日常").status, "recommended");
    assert.equal(parseDecision("不推荐，库存不足").status, "skipped");
    assert.equal(parseDecision("不推荐：品牌调性不符").status, "skipped");
    assert.equal(parseDecision("skip").status, "skipped");
    assert.equal(parseDecision("skipped - no stock").status, "skipped");
    assert.equal(parseDecision("跳过").status, "skipped");
    assert.equal(parseDecision("待定").status, "undecided");
  });

  it("保留不推荐的具体原因", () => {
    const decision = parseDecision("不推荐，办公场景与户外主推内容不匹配");
    assert.equal(decision.status, "skipped");
    assert.ok(decision.reason.includes("办公场景与户外主推内容不匹配"));
  });
});

describe("多平台内容卡片解析", () => {
  it("解析微博、小红书、短视频与审核清单", () => {
    const card = parseContentCard(makeCard());
    assert.ok(card.newsTitle.includes("保山"));
    assert.ok(card.weibo.copy.includes("咖啡果"));
    assert.equal(card.xiaohongshu.titles.length, 3);
    assert.equal(card.xiaohongshu.imageSuggestions.length, 4);
    assert.equal(card.video.shots.length, 4);
    assert.ok(card.video.fullScript.includes("云南"));
    assert.equal(card.checklist.length, 4);
    assert.deepEqual(
      card.video.shots.map((shot) => shot.num),
      [1, 2, 3, 4],
    );
  });

  it("四行分镜完整解析，且按编号升序排列", () => {
    const outOfOrder = [
      "3. <15-30秒｜画面：烘焙机｜口播：中浅烘｜屏幕字幕：烘焙｜素材要求：特写>",
      "1. <0-3秒｜画面：咖啡园｜口播：来自云南｜屏幕字幕：保山｜素材要求：晨光>",
      "4. <30-45秒｜画面：手冲｜口播：冲一杯｜屏幕字幕：15g｜素材要求：窗边>",
      "2. <3-15秒｜画面：采摘｜口播：红果｜屏幕字幕：采摘｜素材要求：竹篮>",
    ].join("\n");
    const card = parseContentCard(makeCard({ shots: outOfOrder }));
    assert.deepEqual(
      card.video.shots.map((shot) => shot.num),
      [1, 2, 3, 4],
    );
    assert.ok(card.video.shots[2].visual.includes("烘焙机"));
    assert.equal(card.video.shots[2].timeRange, "15-30秒");
  });

  it("兼容全角/半角冒号、竖线与 s 秒单位", () => {
    const shots = parseVideoShots(
      [
        "1、<0–3s｜画面：咖啡园全景｜口播：来自云南｜屏幕字幕：保山｜素材要求：晨光>",
        "2） 3至15秒 | 画面: 农户采摘 | 口播: 红果成熟 | 屏幕字幕: 采摘 | 素材要求: 手部",
      ].join("\n"),
    );
    assert.equal(shots.length, 2);
    assert.equal(shots[0].visual, "咖啡园全景");
    assert.equal(shots[1].voiceover, "红果成熟");
    assert.equal(shots[1].startSeconds, 3);
    assert.equal(shots[1].endSeconds, 15);
  });

  it("兼容没有字段标签、仅用竖线分隔的镜头格式", () => {
    const shots = parseVideoShots(
      [
        "1. <0-3s｜手冲咖啡油脂特写，热气升腾｜爱喝咖啡的别划走！｜咖啡党必入｜实拍冲泡特写>",
        "2. <3-12s｜桌上进口咖啡豆包装袋，主播拿起展示｜最近很多人问我在喝什么豆｜精选进口咖啡豆｜实拍商品>",
      ].join("\n"),
    );
    assert.equal(shots.length, 2);
    assert.equal(shots[0].visual, "手冲咖啡油脂特写，热气升腾");
    assert.equal(shots[0].voiceover, "爱喝咖啡的别划走！");
    assert.equal(shots[0].subtitle, "咖啡党必入");
    assert.equal(shots[0].material, "实拍冲泡特写");
    assert.equal(shots[1].voiceover, "最近很多人问我在喝什么豆");
  });

  it("分镜脚本为“无”时不伪造镜头，也不当作推荐", () => {
    const card = parseContentCard(makeCard({ shots: "无", fullScript: "" }));
    assert.equal(card.video.shots.length, 0);
    assert.equal(card.video.hasContent, false);
    assert.equal(card.video.decision.status, "recommended");
  });

  it("小红书正文与封面都为空时视为无内容，其余渠道不受影响", () => {
    const card = parseContentCard(
      makeCard().replace(
        /封面文案：保山咖啡红了\n正文：[^\n]+/,
        "封面文案：\n正文：",
      ),
    );
    assert.equal(card.xiaohongshu.hasContent, false);
    assert.equal(card.weibo.hasContent, true);
    assert.equal(card.video.hasContent, true);
  });

  it("把图片建议拆成独立 Prompt，而不是合并成一张", () => {
    const card = parseContentCard(makeCard());
    assert.deepEqual(card.xiaohongshu.imageSuggestions, [
      "商品包装正面特写，米白背景",
      "咖啡豆原料平铺特写",
      "咖啡产区地形图拼贴",
      "窗边手冲咖啡场景",
    ]);
  });

  it("推荐与不推荐混合时各渠道独立判断", () => {
    const card = parseContentCard(
      makeCard({
        weiboDecision: "不推荐，品牌调性不符",
        xhsDecision: "推荐，适合图文",
        videoDecision: "skip，缺少授权素材",
      }),
    );
    assert.equal(card.weibo.decision.status, "skipped");
    assert.ok(card.weibo.decision.reason.includes("品牌调性不符"));
    assert.equal(card.xiaohongshu.decision.status, "recommended");
    assert.equal(card.video.decision.status, "skipped");
    assert.equal(card.weibo.hasContent, true);
  });
});

describe("Coze 多层包装", () => {
  it("结构一：直接 output 数组", () => {
    const result = parseWorkflowOutput({ output: [makeCard()] });
    assert.equal(result.cards.length, 1);
  });

  it("结构二：Output 包裹内层 JSON 字符串", () => {
    const wrapped = {
      Output: JSON.stringify({ output: [makeCard()] }),
      node_status: "{}",
    };
    const result = parseWorkflowOutput(wrapped);
    assert.equal(result.cards.length, 1);
    assert.ok(result.cards[0].weibo.copy.includes("红糖"));
  });

  it("结构三：outputList", () => {
    const result = parseWorkflowOutput({ outputList: [makeCard()] });
    assert.equal(result.cards.length, 1);
  });

  it("结构四：嵌套 data/result/output", () => {
    const result = parseWorkflowOutput({
      data: { result: { output: [makeCard()] } },
    });
    assert.equal(result.cards.length, 1);
  });

  it("字段名大小写不敏感", () => {
    const result = parseWorkflowOutput({
      DATA: { RESULT: { OutputList: [makeCard()] } },
    });
    assert.equal(result.cards.length, 1);
  });

  it("多张卡片各自成为一个变体，并按内容去重", () => {
    const result = parseWorkflowOutput({
      output: [
        makeCard({ title: "卡片一" }),
        makeCard({ title: "卡片二" }),
        makeCard({ title: "卡片一" }),
      ],
    });
    assert.equal(result.cards.length, 2);
    assert.deepEqual(
      result.cards.map((card) => card.index),
      [1, 2],
    );
  });

  it("不会把外层 JSON 包装误判成一张卡片", () => {
    const result = parseWorkflowOutput({
      output: [{ some: "没有卡片标记的 JSON" }],
      data: { result: "{}" },
    });
    assert.equal(result.cards.length, 0);
    assert.ok(result.warnings.length > 0);
  });

  it("兼容没有卡片大标题但三渠道段落齐全的输出", () => {
    const cardWithoutMarker = makeCard().replace(
      "===== 多平台内容卡片 =====\n",
      "",
    );
    const result = parseWorkflowOutput({ output: [cardWithoutMarker] });
    assert.equal(result.cards.length, 1);
  });
});

describe("字段与时长工具", () => {
  it("字段提取支持跨行正文", () => {
    const fields = parseFieldMap(
      "正文：第一行\n第二行\n人工审核提醒：复核",
      ["正文", "人工审核提醒"],
    );
    assert.equal(fields.get("正文"), "第一行\n第二行");
    assert.equal(fields.get("人工审核提醒"), "复核");
  });

  it("编号列表支持多种前缀并去重", () => {
    assert.deepEqual(parseNumberedList("1. 甲\n2、乙\n3) 丙\n1、甲"), [
      "甲",
      "乙",
      "丙",
    ]);
  });

  it("一行内用中文分号分隔的编号列表也能拆开", () => {
    assert.deepEqual(
      parseNumberedList(
        "1. 第一张：咖啡园实拍；2. 第二张：商品白底图；3. 第三张：手冲过程；4. 第四张：成品展示",
      ),
      [
        "第一张：咖啡园实拍",
        "第二张：商品白底图",
        "第三张：手冲过程",
        "第四张：成品展示",
      ],
    );
  });

  it("按分镜时长选择 MiniMax 支持的 6 秒或 10 秒", () => {
    assert.equal(videoDurationForShot(3), 6);
    assert.equal(videoDurationForShot(6), 6);
    assert.equal(videoDurationForShot(12), 10);
    assert.equal(videoDurationForShot(15), 10);
    assert.deepEqual(splitShotTimeRange("30-45秒"), {
      startSeconds: 30,
      endSeconds: 45,
    });
  });

  it("把多个分镜合并为一条 10 秒连续视频，并在提示词中要求自然转场", () => {
    const card = parseContentCard(makeCard());
    const film = buildCombinedFilmShot(card.video.shots);
    const prompt = buildCombinedVideoPrompt(card.video.shots);

    assert.equal(card.video.shots.length, 4);
    assert.equal(film.num, 0);
    assert.equal(Math.round(film.targetSeconds), 45);
    assert.equal(videoDurationForShot(film.targetSeconds), 10);
    assert.ok(prompt.includes("一条 10 秒成片"));
    assert.ok(prompt.includes("自然过渡"));
    assert.ok(prompt.includes("禁止硬切"));
    assert.ok(prompt.includes("1. 0-3秒"));
    assert.ok(prompt.includes("4. 30-45秒"));
    assert.ok(prompt.length <= 1850);
  });

  it("每篇笔记的配图上限为 3 张", () => {
    assert.equal(MAX_XHS_IMAGE_PROMPTS, 3);
  });

  it("把 MiniMax 1033 系统繁忙映射为可重试的用户提示", () => {
    const friendly = miniMaxHttpError(200, 1033, "image");
    assert.equal(friendly.code, "MINIMAX_SYSTEM_BUSY");
    assert.ok(friendly.msg.includes("繁忙"));
  });
});
