"""
Extract real glyph outlines (quadratic Bézier segments + control points) and
generate lightweight WOFF2 webfont subsets from installed MapleMonoNFGenSen TTFs.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

FONTS_DIR = Path(r"C:\Users\seraphwu\AppData\Local\Microsoft\Windows\Fonts")
PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUT_DATA = PROJECT_ROOT / "public" / "data" / "glyph-outlines.json"
OUT_FONTS = PROJECT_ROOT / "public" / "fonts"

# All 16 styles matching the repo's exact weight table
STYLES = [
    ("Thin", 100, False),
    ("ThinItalic", 100, True),
    ("ExtraLight", 200, False),
    ("ExtraLightItalic", 200, True),
    ("Light", 300, False),
    ("LightItalic", 300, True),
    ("Regular", 400, False),
    ("Italic", 400, True),
    ("Medium", 500, False),
    ("MediumItalic", 500, True),
    ("SemiBold", 600, False),
    ("SemiBoldItalic", 600, True),
    ("Bold", 700, False),
    ("BoldItalic", 700, True),
    ("ExtraBold", 800, False),
    ("ExtraBoldItalic", 800, True),
]

CORE_WEB_STYLES = {"Regular", "Italic", "Bold", "BoldItalic"}

# Curated matrix glyphs showcasing all 4 DNA categories of Maple Mono NF GenSen
MATRIX_LATIN = list("MapleNF01279gQfkR&@#{}[]()/\\$%:+*")
MATRIX_CJK = list("楓泉圓等寬字體框線對齊臺灣繁中斜重程式碼註解骨直真次冰令啟畫為點源流石樣雲明")
MATRIX_PUNCT = list("「」『』，。、？！⋯（）【】《》")
MATRIX_BOPOMOFO = list("ㄅㄆㄇㄈㄉㄊㄋㄌ")

# Candidate Nerd Font codepoints (filtered by actual cmap presence)
NF_CANDIDATES = [
    (0xE0A0, "branch", "Git Branch"),
    (0xE702, "git", "Git"),
    (0xE795, "terminal", "Terminal"),
    (0xF120, "prompt", "CLI Prompt"),
    (0xF121, "code", "Code"),
    (0xF07B, "folder", "Folder"),
    (0xF013, "gear", "Config"),
    (0xF408, "github", "GitHub"),
    (0xF0E7, "bolt", "Fast"),
    (0xF00C, "check", "Verified"),
    (0xE62B, "neovim", "Editor"),
    (0xF489, "term-box", "Shell"),
]

# Candidate ligature glyph name patterns in Maple Mono
LIGATURE_TARGETS = [
    ("=>", ["equal_greater.liga", "equal_greater"]),
    ("!==", ["exclam_equal_equal.liga", "exclam_equal_equal"]),
    ("===", ["equal_equal_equal.liga", "equal_equal_equal"]),
    ("->", ["hyphen_greater.liga", "hyphen_greater"]),
    ("<-", ["less_hyphen.liga", "less_hyphen"]),
    ("|>", ["bar_greater.liga", "bar_greater"]),
    ("<=", ["less_equal.liga", "less_equal"]),
    ("::", ["colon_colon.liga", "colon_colon"]),
]

# Hero inspection glyphs for the Anatomy Inspector (exported across multiple weights + 10° italic)
ANATOMY_SPECS = [
    {"id": "cjk-maple", "ch": "楓", "category": "cjk", "title": "楓 · 源泉圓體 月（TW）", "note": "全形 1200 單位精確等於 2 個歐文字格，筆畫末端採圓角收尾，與 Maple Mono 歐文圓角無縫融合。"},
    {"id": "cjk-spring", "ch": "泉", "category": "cjk", "title": "泉 · 圓潤曲線結構", "note": "從 CFF 三次貝茲經 Cu2QuPen 單趟轉為 TrueType 二次貝茲輪廓，保留柔和折角與均勻布白。"},
    {"id": "cjk-bone", "ch": "骨", "category": "cjk", "title": "骨 · 台灣月版通俗字形", "note": "採用 ButTaiwan 源泉圓體 月（GenSenRounded2TW）台灣現代數位通俗寫法，區別於傳承字形的丹版（TC）與簡體新字形。"},
    {"id": "punct-quote", "ch": "「", "category": "punct", "title": "「 · 全形格中心定位", "note": "縮放與平移以原始全形格中心（而非字形外框中心）為基準，確保括號與引號靠邊位置完全精準。"},
    {"id": "punct-comma", "ch": "，", "category": "punct", "title": "， · 台灣居中標點", "note": "台灣正體標準居中 2 格寬標點，在 1200 單位格子內置中對齊，告別靠左下角的簡中標點視覺落差。"},
    {"id": "punct-ellipsis", "ch": "⋯", "category": "punct", "title": "⋯ · 台灣居中刪節號", "note": "U+22EF 台灣居中刪節號鎖定 2 格寬居中；終端機模糊字元 U+2026（…）預設保留 1 格防吃字。"},
    {"id": "bopo-bo", "ch": "ㄅ", "category": "bopomofo", "title": "ㄅ · 完整注音收錄", "note": "完整收錄台灣注音符號與 2,688 個 CJK Ext-B 以上罕用字，總計超過 34,190 個源泉字形。"},
    {"id": "latin-g", "ch": "g", "category": "latin", "title": "g · Maple 圓角歐文", "note": "Maple Mono 招牌圓角等寬 600 單位（1 格），斜體 10° 錯切時轉為手寫體風格，層次極高。"},
    {"id": "latin-zero", "ch": "0", "category": "latin", "title": "0 · 辨識度優先", "note": "內建斜線/點狀區分 0 與 O、1 與 l，在密集程式碼與終端機日誌中一眼辨識不混淆。"},
    {"id": "liga-arrow", "ch": "=>", "category": "ligature", "title": "=> · 原生 GSUB 連字", "note": "採直接輪廓注入而非破壞性 merge，完整保留 Maple Mono v7.9 所有複雜 GSUB 程式碼連字。"},
    {"id": "liga-neq", "ch": "!==", "category": "ligature", "title": "!== · 三字格連字", "note": "三個歐文字格（1800 單位）無縫合成嚴格不等運算子，閱讀條件判斷更直覺。"},
    {"id": "nf-git", "ch": "\ue0a0", "category": "nf", "title": "NF · 終端機圖示", "note": "原生內建 Nerd Font 開發者圖示（Git、終端機、資料夾等），與中文字混排於 Prompt 零破版。"},
]

ANATOMY_WEIGHTS = ["Thin", "Light", "Regular", "Italic", "Medium", "Bold", "ExtraBold"]


def decompose_glyph_to_segments(font: TTFont, glyph_name: str) -> dict[str, Any] | None:
    glyph_set = font.getGlyphSet()
    if glyph_name not in glyph_set:
        return None

    pen = DecomposingRecordingPen(glyph_set)
    glyph_set[glyph_name].draw(pen)

    contours: list[list[list[Any]]] = []
    current: list[list[Any]] = []
    on_curve_count = 0
    off_curve_count = 0

    min_x, min_y = float("inf"), float("inf")
    max_x, max_y = float("-inf"), float("-inf")

    def track(pt: tuple[float, float]) -> tuple[float, float]:
        nonlocal min_x, min_y, max_x, max_y
        x, y = round(pt[0], 1), round(pt[1], 1)
        if x < min_x:
            min_x = x
        if x > max_x:
            max_x = x
        if y < min_y:
            min_y = y
        if y > max_y:
            max_y = y
        return x, y

    for op, args in pen.value:
        if op == "moveTo":
            if current:
                contours.append(current)
                current = []
            x, y = track(args[0])
            current.append(["M", x, y])
            on_curve_count += 1
        elif op == "lineTo":
            x, y = track(args[0])
            current.append(["L", x, y])
            on_curve_count += 1
        elif op == "qCurveTo":
            pts = list(args)
            if not pts:
                continue
            # Handle TrueType implied on-curve midpoints between consecutive off-curve points
            if pts[-1] is None:
                # Closed all-off-curve contour: start at midpoint between last and first off-curve
                off_pts = pts[:-1]
                n = len(off_pts)
                if n >= 2:
                    sx = (off_pts[-1][0] + off_pts[0][0]) / 2.0
                    sy = (off_pts[-1][1] + off_pts[0][1]) / 2.0
                    sx, sy = track((sx, sy))
                    current = [["M", sx, sy]]
                    for i in range(n):
                        c = track(off_pts[i])
                        nxt = off_pts[(i + 1) % n]
                        ex = (off_pts[i][0] + nxt[0]) / 2.0
                        ey = (off_pts[i][1] + nxt[1]) / 2.0
                        e = track((ex, ey))
                        current.append(["Q", c[0], c[1], e[0], e[1]])
                        off_curve_count += 1
            else:
                end_pt = pts[-1]
                off_pts = pts[:-1]
                if not off_pts:
                    ex, ey = track(end_pt)
                    current.append(["L", ex, ey])
                    on_curve_count += 1
                else:
                    for i, cp in enumerate(off_pts):
                        c = track(cp)
                        off_curve_count += 1
                        if i < len(off_pts) - 1:
                            nxt = off_pts[i + 1]
                            mx = (cp[0] + nxt[0]) / 2.0
                            my = (cp[1] + nxt[1]) / 2.0
                            m = track((mx, my))
                            current.append(["Q", c[0], c[1], m[0], m[1]])
                        else:
                            e = track(end_pt)
                            current.append(["Q", c[0], c[1], e[0], e[1]])
                            on_curve_count += 1
        elif op == "curveTo":
            # Fallback if any cubic curve appears
            c1 = track(args[0])
            c2 = track(args[1])
            e = track(args[2])
            current.append(["C", c1[0], c1[1], c2[0], c2[1], e[0], e[1]])
            off_curve_count += 2
            on_curve_count += 1
        elif op in ("closePath", "endPath"):
            if current:
                current.append(["Z"])
                contours.append(current)
                current = []

    if current:
        current.append(["Z"])
        contours.append(current)

    if not contours:
        return None

    width, lsb = font["hmtx"][glyph_name]
    bbox = [min_x, min_y, max_x, max_y] if min_x < float("inf") else [0, 0, width, 0]

    return {
        "glyphName": glyph_name,
        "width": int(width),
        "lsb": int(lsb),
        "cells": max(1, round(width / 600)),
        "bbox": bbox,
        "contours": contours,
        "stats": {
            "contours": len(contours),
            "onCurve": on_curve_count,
            "offCurve": off_curve_count,
        },
    }


def find_ligature_glyph(font: TTFont, candidates: list[str]) -> str | None:
    glyph_order = set(font.getGlyphOrder())
    for name in candidates:
        if name in glyph_order:
            return name
    # Also scan for partial match with .liga suffix
    base = candidates[0].replace(".liga", "")
    for g in font.getGlyphOrder():
        if g.startswith(base) and "liga" in g:
            return g
    return None


def build_subset_woff2(src_ttf: Path, dst_woff2: Path, text: str, unicodes: list[int]) -> int:
    font = TTFont(src_ttf)
    options = Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.glyph_names = False
    options.symbol_cmap = True
    options.name_IDs = [1, 2, 4, 6, 16, 17]
    options.drop_tables += ["DSIG"]

    subsetter = Subsetter(options=options)
    subsetter.populate(text=text, unicodes=unicodes)
    subsetter.subset(font)
    dst_woff2.parent.mkdir(parents=True, exist_ok=True)
    font.save(dst_woff2)
    font.close()
    return dst_woff2.stat().st_size


def main() -> None:
    regular_path = FONTS_DIR / "MapleMonoNFGenSen-Regular.ttf"
    if not regular_path.exists():
        raise FileNotFoundError(f"Font not found: {regular_path}")

    reg_font = TTFont(regular_path)
    cmap = reg_font.getBestCmap()

    metrics = {
        "upm": int(reg_font["head"].unitsPerEm),
        "ascender": int(reg_font["hhea"].ascent),
        "descender": int(reg_font["hhea"].descent),
        "xHeight": int(getattr(reg_font["OS/2"], "sxHeight", 520)),
        "capHeight": int(getattr(reg_font["OS/2"], "sCapHeight", 730)),
        "latinWidth": 600,
        "cjkWidth": 1200,
        "italicAngle": 10,
        "totalGlyphs": len(reg_font.getGlyphOrder()),
    }

    matrix_glyphs: list[dict[str, Any]] = []

    def add_char_glyph(ch: str, category: str, display_label: str | None = None) -> None:
        cp = ord(ch)
        gname = cmap.get(cp)
        if not gname:
            return
        data = decompose_glyph_to_segments(reg_font, gname)
        if not data:
            return
        data["ch"] = ch
        data["codepoint"] = f"U+{cp:04X}"
        data["category"] = category
        data["label"] = display_label or ch
        matrix_glyphs.append(data)

    for ch in MATRIX_LATIN:
        add_char_glyph(ch, "latin")
    for ch in MATRIX_CJK:
        add_char_glyph(ch, "cjk")
    for ch in MATRIX_PUNCT:
        add_char_glyph(ch, "punct")
    for ch in MATRIX_BOPOMOFO:
        add_char_glyph(ch, "bopomofo")

    nf_found_codepoints: list[int] = []
    for cp, short, label in NF_CANDIDATES:
        if cp in cmap:
            nf_found_codepoints.append(cp)
            add_char_glyph(chr(cp), "nf", f"NF {label}")

    ligature_glyph_map: dict[str, str] = {}
    for seq, candidates in LIGATURE_TARGETS:
        gname = find_ligature_glyph(reg_font, candidates)
        if gname:
            ligature_glyph_map[seq] = gname
            data = decompose_glyph_to_segments(reg_font, gname)
            if data:
                # Maple Mono ligatures often have width == 600 * len(seq) or 600 with spacer glyphs
                data["ch"] = seq
                data["codepoint"] = "GSUB.liga"
                data["category"] = "ligature"
                data["label"] = seq
                # Normalize cell width to actual ligature length if font uses spacer pattern
                expected_w = 600 * len(seq)
                if data["width"] < expected_w:
                    data["width"] = expected_w
                    data["cells"] = len(seq)
                matrix_glyphs.append(data)

    # Load anatomy weights for multi-weight / italic outline inspection
    weight_fonts: dict[str, TTFont] = {"Regular": reg_font}
    for wname in ANATOMY_WEIGHTS:
        if wname == "Regular":
            continue
        p = FONTS_DIR / f"MapleMonoNFGenSen-{wname}.ttf"
        if p.exists():
            weight_fonts[wname] = TTFont(p)

    anatomy_items: list[dict[str, Any]] = []
    for spec in ANATOMY_SPECS:
        ch = spec["ch"]
        cat = spec["category"]
        variants: dict[str, Any] = {}
        for wname, wf in weight_fonts.items():
            wcmap = wf.getBestCmap()
            gname = None
            if cat == "ligature":
                gname = ligature_glyph_map.get(ch)
                if gname and gname not in wf.getGlyphSet():
                    gname = find_ligature_glyph(wf, [gname])
            else:
                gname = wcmap.get(ord(ch))
            if not gname:
                continue
            d = decompose_glyph_to_segments(wf, gname)
            if d:
                if cat == "ligature":
                    expected_w = 600 * len(ch)
                    if d["width"] < expected_w:
                        d["width"] = expected_w
                        d["cells"] = len(ch)
                variants[wname] = d

        if variants:
            anatomy_items.append(
                {
                    "id": spec["id"],
                    "ch": ch,
                    "codepoint": "GSUB.liga" if cat == "ligature" else f"U+{ord(ch):04X}",
                    "category": cat,
                    "title": spec["title"],
                    "note": spec["note"],
                    "variants": variants,
                }
            )

    for wname, wf in weight_fonts.items():
        if wname != "Regular":
            wf.close()
    reg_font.close()

    OUT_DATA.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "metrics": metrics,
        "matrixGlyphs": matrix_glyphs,
        "anatomy": anatomy_items,
    }
    OUT_DATA.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[OK] Wrote {OUT_DATA} ({OUT_DATA.stat().st_size / 1024:.1f} KB), {len(matrix_glyphs)} matrix glyphs, {len(anatomy_items)} anatomy items")

    # Build lightweight WOFF2 webfont subsets for live playground & staircase
    ascii_chars = "".join(chr(c) for c in range(0x20, 0x7F))
    tw_punct = "，。、；：？！「」『』（）【】《》〈〉～⋯‥—…·•‧「」『』　"
    bopo = "ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦˊˇˋ˙"
    # Rich Traditional Chinese text covering UI, code comments, Markdown tables, Taiwan glyph showcases, and common typing
    common_tw = (
        "台灣臺灣繁體中文正體字形源泉圓體源石黑體源樣明體源流源雲楓葉等寬嚴格對齊"
        "程式碼連字終端機標點居中刪節號注音符號罕用字全套字重斜體正體傾斜錯切輪廓"
        "轉換注入保留原生圖示開發者編輯器設定下載安裝壓縮檔版本發佈最新推薦方法一行"
        "指令複製已複製成功失敗測試驗證像素級自動建置專案結構授權致謝說明文件範例"
        "歡迎來到打造專為使用者體驗閱讀長期寫作排版不跑版零破版重疊吃字模糊寬度預設"
        "一鍵覆寫切換開關顯示隱藏輔助格線紅線基準線控制點節點貝茲曲線二次三次幾何"
        "中心錨點縮放平移比例微調色彩系統深色淺色模式藍圖鑄字廠活字印刷標本解剖室"
        "試打台即時編輯預覽字級行高間距粗細輕量標準中等半粗粗體特粗骨直真次冰令戶"
        "啟畫為點線面體空間深度互動滑鼠捲動鏡頭旋轉平緩動態減弱偏好無障礙鍵盤操作"
        "的功能特色比較差異說明如下表項目名稱數值狀態通過完成進行等待錯誤警告資訊"
        "資料庫伺服器網路連線請求回應函式變數常數類別介面模組套件相依環境設定檔路徑"
        "今天天氣很好寫程式真開心這是一段繁體中文測試文字用來檢查中英文是否完美切齊"
        "一二三四五六七八九十百千萬億零甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥"
        "我你他她它們的了是在有和就不人都一個上也很到說要去會著沒有看好多小大中上下"
        "左右前後內外高低長短快慢新舊好壞美醜真假對錯是非黑白紅橘黃綠藍紫灰金銀水火"
        "木金土風雲雨雪山川海湖日月星辰春夏秋冬晨昏晝夜時間分秒年月週期開始結束繼續"
        "新增修改刪除查詢儲存取消確認送出返回首頁關於聯絡我們隱私條款版權所有開源社群"
        "效能穩定安全優雅簡潔俐落清楚自然柔和圓潤精密準確無縫銜接靈活擴充客製化工具"
    )
    box_drawing = "─│┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬╭╮╯╰▸▾●○◆◇★☆✓✕→←↑↓⇒⇐⇔"

    core_text = ascii_chars + tw_punct + bopo + common_tw + box_drawing
    staircase_text = (
        ascii_chars
        + "，。、「」⋯·"
        + "台灣繁體中文嚴格等寬圓角字體源泉楓葉月標點程式碼連字斜體正體骨直真對齊不跑版"
    )

    nf_unicodes = sorted(set(nf_found_codepoints + [0xE0B0, 0xE0B2, 0xE0A0, 0xE702, 0xF120, 0xF121, 0xF07B, 0xF00C, 0xF013, 0xF408]))

    total_woff2 = 0
    for style_name, weight, is_italic in STYLES:
        src = FONTS_DIR / f"MapleMonoNFGenSen-{style_name}.ttf"
        if not src.exists():
            continue
        dst = OUT_FONTS / f"MapleMonoNFGenSen-{style_name}.woff2"
        txt = core_text if style_name in CORE_WEB_STYLES else staircase_text
        sz = build_subset_woff2(src, dst, txt, nf_unicodes)
        total_woff2 += sz
        print(f"  [WOFF2] {dst.name:40s} {sz / 1024:6.1f} KB")

    print(f"[OK] Total WOFF2 across 16 styles: {total_woff2 / 1024:.1f} KB")


if __name__ == "__main__":
    main()
