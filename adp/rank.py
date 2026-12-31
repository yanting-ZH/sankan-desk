import json
import re

# Filled from the same catalog as products.md. No internal metrics or credentials.
CATALOG = []  # catalog

def main(params: dict) -> dict:
    analysis = str(params.get("analysis") or "").strip()
    source = params["title"] + " " + params["brief"]
    product = params.get("product") or "自动匹配"
    hits = str(params.get("hits") or "").split()
    reasons = {"SKIP_SENSITIVE":"敏感新闻", "SKIP_NO_DEMAND":"没有自然商品需求", "SKIP_INSUFFICIENT":"新闻信息不足"}
    reason = next((v for k, v in reasons.items() if k in analysis.upper()), "")
    if re.search("伤亡|遇难|遇害|空难|地震灾区|重大事故|死亡|恐袭", source):
        reason = "敏感新闻"
    if not reason and ("SKIP" in analysis.upper() or not analysis or len(analysis) > 90 or params["title"] == "未提供"):
        reason = "新闻信息不足"
    if reason:
        return {"route": "skip", "input": "无", "reason": reason}
    terms = [word for word in re.split(r"[\s,，、]+", analysis) if len(word)>1]
    def grams(text):
        return {text[i:i+2] for i in range(len(text)-1)}
    query = grams(source + " " + analysis)
    def score(p):
        name, detail = p["name"], p["category"] + " " + p["detail"]
        return (sum(10 for t in terms if t in name) + len(grams(name) & query)*3
                + len(grams(detail) & query) + ((5-hits.index(p["id"]))*0.1 if p["id"] in hits[:5] else 0))
    if product != "自动匹配":
        selected = [p for p in CATALOG if product in (p["id"], p["label"])]
    else:
        selected = [p for p in sorted(CATALOG,key=score,reverse=True) if score(p)>0][:5]
    if not selected:
        return {"route":"skip","input":"无","reason":"没有合适商品"}
    return {"route":"write","input":json.dumps(selected,ensure_ascii=False),"reason":"无"}
