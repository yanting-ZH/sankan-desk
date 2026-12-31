import json
import re

def main(params: dict) -> dict:
    choices = [p["label"] for p in json.loads(params["input"])]
    def validated(key):
        text = str(params.get(key) or "").replace("**","").strip()
        dec = re.search(r"(?m)^推荐决策[：:]\s*([^\n]+)", text)
        product = re.search(r"(?m)^推荐商品[：:]\s*([^\n]+)", text)
        if dec and dec.group(1).startswith("不推荐"):
            return "推荐决策：" + dec.group(1) + "\n推荐商品：无"
        if not dec or not dec.group(1).startswith("推荐") or not product or product.group(1).strip() not in choices:
            return "推荐决策：不推荐：商品或决策未通过校验\n推荐商品：无"
        if "-----" in text or "=====" in text:
            return "推荐决策：不推荐：渠道格式异常\n推荐商品：无"
        return text
    return {"weibo":validated("weibo"),"red":validated("red"),"video":validated("video")}
