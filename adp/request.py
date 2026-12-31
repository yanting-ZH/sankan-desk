import json

def main(params: dict) -> dict:
    raw = str(params.get("q") or "").strip()
    try:
        data = json.loads(raw)
    except ValueError:
        data = None
    if not isinstance(data, dict):
        data = {"title": raw}
    def clean(key, length):
        return " ".join(str(data.get(key) or "").split())[:length]
    url = clean("url", 600)
    return {"title": clean("title", 180) or "未提供",
            "brief": clean("brief", 600) or "未提供",
            "url": url if url.startswith(("https://", "http://")) else "未提供",
            "product": clean("product", 100) or "自动匹配",
            "hits": clean("hits", 100) or "无"}
