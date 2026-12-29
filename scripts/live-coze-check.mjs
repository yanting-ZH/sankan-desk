import { writeFileSync } from "node:fs";

const base = "http://127.0.0.1:3100";

const runResponse = await fetch(`${base}/api/workflow/run`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ keyword: "咖啡豆" }),
});
const run = await runResponse.json();
console.log("submit", {
  http: runResponse.status,
  ok: run.ok,
  code: run.code,
  msg: run.msg,
  executeId: run.executeId ? `${run.executeId.slice(0, 8)}…` : undefined,
});

if (!run.ok || !run.executeId) process.exit(2);

const started = Date.now();
for (let i = 0; i < 120; i += 1) {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  const response = await fetch(
    `${base}/api/workflow/status?execute_id=${encodeURIComponent(run.executeId)}`,
  );
  const payload = await response.json().catch(() => null);
  const elapsed = Math.round((Date.now() - started) / 1000);
  console.log("poll", {
    elapsed: `${elapsed}s`,
    http: response.status,
    ok: payload?.ok,
    status: payload?.status,
    rawStatus: payload?.rawStatus,
    code: payload?.code,
    msg: payload?.msg,
    cards: payload?.cards?.length,
    warnings: payload?.warnings,
  });

  if (payload?.ok && payload.status === "success") {
    writeFileSync(
      "live-last-result.json",
      JSON.stringify(
        {
          executeId: run.executeId,
          keyword: "咖啡豆",
          finishedAt: new Date().toISOString(),
          payload,
        },
        null,
        2,
      ),
      "utf8",
    );
    for (const card of payload.cards ?? []) {
      console.log("card", {
        id: card.id,
        title: card.newsTitle,
        weibo: card.weibo.decision.status,
        xhs: card.xiaohongshu.decision.status,
        video: card.video.decision.status,
        shots: card.video.shots.length,
        imageSuggestions: card.xiaohongshu.imageSuggestions.length,
        checklist: card.checklist.length,
      });
    }
    break;
  }
  if (payload?.ok === false) break;
}
