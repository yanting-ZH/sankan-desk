"""Read the product worksheet without opening Excel or executing formulas."""
import json
import re
import sys
from collections import Counter
from decimal import Decimal
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

out = Path(__file__).resolve().parent / "private"
out.mkdir(exist_ok=True)
with ZipFile(sys.argv[1]) as z:
    def xml(file):
        return ET.fromstring(z.read("xl/" + file))
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        shared = ["".join(t.text or "" for t in s.findall(".//{*}t")) for s in xml("sharedStrings.xml")]
    rows = xml("worksheets/sheet1.xml").findall(".//{*}row")

def row_values(row):
    values = {}
    for c in row.findall("{*}c"):
        col = re.sub(r"\d", "", c.get("r"))
        value = c.findtext("{*}v") or ""
        if c.get("t") == "s":
            value = shared[int(value)]
        if c.get("t") == "inlineStr":
            value = "".join(c.itertext())
        values[col] = " ".join(value.split())
    return [values.get(c, "") for c in "ABCDEFG"]

headers = row_values(rows[0])
if headers[:4] != ["商品名称","价格","分类","详情"] or headers[5:] != ["退货率","毛利率"]:
    raise ValueError("请核对表头 A:D、F:G")
records = [(r.get("r"),row_values(r)) for r in rows[1:] if any(row_values(r))]
names = Counter(row[0] for _,row in records)
products, lines = [], []
for row, (name,price,category,detail,recent,returns,margin) in records:
    key = "P" + row.zfill(3)
    if not name or not category or not Decimal(price).is_finite() or Decimal(price)<0:
        raise ValueError("请核对第 " + row + " 行商品")
    label = name if names[name] == 1 else name + "（" + key + "）"
    item = dict(id=key,name=name,label=label,price=f"{Decimal(price):.2f}",category=category,detail=detail)
    lines.append(f"## {key} {label}\n\n商品名称：{name}，分类：{category}，参考价：{item['price']} 元，详情：{detail}。")
    item.update(recent=recent,period=headers[4],returns=returns,margin=margin)
    products.append(item)
if not products:
    raise ValueError("未找到商品")
(out / "catalog.json").write_text(json.dumps(products,ensure_ascii=False,indent=2),encoding="utf-8")
(out / "products.md").write_text("\n\n".join(lines)+"\n",encoding="utf-8")
print(len(products), "products,", len(names), "unique names")
