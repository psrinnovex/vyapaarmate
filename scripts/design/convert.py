"""Turns approved design boards (HTML fragments from the review canvas) into React screens.

    python3 scripts/design/convert.py [board ...]   # all boards when none are given

For each board it writes screens/<area>/<board>.tsx (the screen, markup kept as designed) and
app/<route>/page.tsx (the route). Fake form controls in the designs become real ones: text fields,
switches, ticks, code boxes, segmented choices and filter chips. Links to other boards become routes.
Hand-edited screens are protected: a screen whose first line is not the generated marker is skipped.
"""
import json, os, re, sys, pathlib
from bs4 import BeautifulSoup, NavigableString, Comment, Tag

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from routes import ROUTES, href_for  # noqa: E402

REPO = pathlib.Path(__file__).resolve().parents[2]
DESIGNS = pathlib.Path(os.environ.get("VM_DESIGNS", "/home/claude/designs"))
FRAG = DESIGNS / "frag"
BOARDS = {b["file"][:-8]: b for b in json.loads((DESIGNS / "boards.json").read_text())}
MARK = "// Generated from the approved design by scripts/design/convert.py. Edit freely; delete this line to keep your edits."

VOID = {"br", "img", "hr", "input", "meta", "link", "source", "col", "wbr"}
INLINE = {"span", "a", "b", "strong", "i", "em", "small", "img", "svg", "code", "label", "u", "s", "sup", "sub", "br"}
ATTR_MAP = {
    "class": "className", "for": "htmlFor", "tabindex": "tabIndex", "colspan": "colSpan", "rowspan": "rowSpan",
    "readonly": "readOnly", "maxlength": "maxLength", "autocomplete": "autoComplete", "inputmode": "inputMode",
    "viewbox": "viewBox", "preserveaspectratio": "preserveAspectRatio", "stroke-width": "strokeWidth",
    "stroke-linecap": "strokeLinecap", "stroke-linejoin": "strokeLinejoin", "stroke-dasharray": "strokeDasharray",
    "fill-rule": "fillRule", "clip-rule": "clipRule", "shape-rendering": "shapeRendering", "text-anchor": "textAnchor",
    "font-size": "fontSize", "font-weight": "fontWeight", "stop-color": "stopColor", "xlink:href": "xlinkHref",
    "srcset": "srcSet", "crossorigin": "crossOrigin", "datetime": "dateTime", "enterkeyhint": "enterKeyHint",
}
ICON_RE = re.compile(r"%%I:(\w+)(?::(\d+))?%%")
FOCUS_PROPS = ("border: 2px solid #06702a", "box-shadow: 0 0 0 3px rgba(6,112,42,.18)")


class Ctx:
    def __init__(self, board, area):
        self.board, self.area = board, area
        self.imports = set()
        self.warn = []

    def use(self, name):
        self.imports.add(name)


# ---------- small helpers ----------
def camel(prop):
    if prop.startswith("--"):
        return prop
    if prop.startswith("-"):
        prop = prop[1:]
        parts = prop.split("-")
        return parts[0].capitalize() + "".join(p.capitalize() for p in parts[1:])
    parts = prop.split("-")
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


def split_decls(style):
    out, depth, cur, quote = [], 0, "", None
    for ch in style:
        if quote:
            cur += ch
            if ch == quote:
                quote = None
            continue
        if ch in "'\"":
            quote = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif ch == ";" and depth == 0:
            out.append(cur)
            cur = ""
            continue
        cur += ch
    out.append(cur)
    return [d.strip() for d in out if d.strip()]


def parse_style(style):
    decls = []
    for d in split_decls(style or ""):
        if ":" not in d:
            continue
        k, v = d.split(":", 1)
        decls.append((k.strip().lower(), v.strip()))
    return decls


def style_obj(decls):
    if not decls:
        return None
    return "{" + ", ".join(f"{json.dumps(camel(k)) if camel(k).startswith('--') else camel(k)}: {json.dumps(v)}" for k, v in decls) + "}"


def without(decls, *props):
    return [(k, v) for k, v in decls if k not in props]


def get(decls, prop):
    for k, v in decls:
        if k == prop:
            return v
    return None


def strval(v):
    return json.dumps(v, ensure_ascii=False)


def esc_text(t):
    return t.replace("&", "&amp;").replace("{", "&#123;").replace("}", "&#125;").replace("<", "&lt;").replace(">", "&gt;")


def comp_name(board):
    name = re.sub(r"[^0-9a-zA-Z]+", " ", board).title().replace(" ", "")
    return "Screen" + name


def text_of(node):
    return re.sub(r"\s+", " ", node.get_text(" ")).strip() if node else ""


def classes(tag):
    return tag.get("class") or []


# ---------- text ----------
def emit_text(s, ctx, node):
    if not s:
        return ""
    if s.strip() == "":
        prev, nxt = node.previous_sibling, node.next_sibling
        parent = node.parent
        pdisp = get(parse_style(parent.get("style")), "display") if isinstance(parent, Tag) else None
        if pdisp and ("flex" in pdisp or "grid" in pdisp):
            return ""
        inline_prev = isinstance(prev, Tag) and prev.name in INLINE or isinstance(prev, NavigableString)
        inline_next = isinstance(nxt, Tag) and nxt.name in INLINE or isinstance(nxt, NavigableString)
        return '{" "}' if inline_prev and inline_next else ""
    s = re.sub(r"\s+", " ", s)
    out = []
    pos = 0
    for m in ICON_RE.finditer(s):
        out.append(("t", s[pos:m.start()]))
        out.append(("i", m.group(1), m.group(2)))
        pos = m.end()
    out.append(("t", s[pos:]))
    res = ""
    for i, part in enumerate(out):
        if part[0] == "i":
            ctx.use("Icon")
            size = f" size={{{part[2]}}}" if part[2] else ""
            res += f'<Icon name="{part[1]}"{size} />'
            continue
        t = part[1]
        if not t:
            continue
        lead = t[0] == " "
        trail = t[-1] == " " and len(t) > 1
        core = t.strip()
        if lead and (i > 0 or node.previous_sibling is not None):
            res += '{" "}'
        if core:
            res += esc_text(core)
        if trail and (i < len(out) - 1 or node.next_sibling is not None):
            res += '{" "}'
    return res


# ---------- attributes ----------
def attrs_jsx(tag, ctx, skip=(), override=None):
    parts = []
    override = override or {}
    for k, v in tag.attrs.items():
        if k in skip:
            continue
        key = ATTR_MAP.get(k, k)
        if k == "class":
            v = " ".join(v) if isinstance(v, list) else v
            if not v.strip():
                continue
        if k == "style":
            obj = style_obj(parse_style(v))
            if obj:
                parts.append(f"style={{{obj}}}")
            continue
        if isinstance(v, list):
            v = " ".join(v)
        if k == "src" and isinstance(v, str):
            if v == "%%LOGO%%":
                v = "/brand/mark-on-light.webp"
            elif v == "%%LOGO_DARK%%":
                v = "/brand/mark-on-dark.webp"
            elif v.startswith("clay/"):
                v = "/" + v
        if v == "" and k not in ("alt", "value", "href", "content"):
            parts.append(key)
            continue
        parts.append(f"{key}={strval(v)}")
    for k, v in override.items():
        parts.append(f"{k}={v}")
    return (" " + " ".join(parts)) if parts else ""


# ---------- element ----------
def children_jsx(tag, ctx):
    return "".join(node_jsx(c, ctx) for c in tag.children)


def node_jsx(node, ctx):
    if isinstance(node, Comment):
        return ""
    if isinstance(node, NavigableString):
        s = str(node)
        if "%%QR_" in s:
            kind = "shop" if "%%QR_SHOP%%" in s else "pay"
            ctx.use("Qr")
            return f'<Qr kind="{kind}" />'
        if "%%SIDE:" in s or "%%ASIDE:" in s:
            return ""
        return emit_text(s, ctx, node)
    if not isinstance(node, Tag):
        return ""
    for special in (as_input, as_switch, as_tick, as_otp, as_seg, as_chips, as_tabbar):
        out = special(node, ctx)
        if out is not None:
            return out
    return element(node, ctx)


def element(tag, ctx, extra_override=None):
    name = tag.name
    override = dict(extra_override or {})
    skip = ()
    if name == "a":
        href = tag.get("href", "")
        cls = classes(tag)
        if href == "#" or href == "":
            if "btn" in cls:
                name = "button"
                skip = ("href",)
                override["type"] = '"button"'
            else:
                ctx.use("Act")
                name = "Act"
                skip = ("href",)
        elif ".dc.html" in href:
            board, _, anchor = href.partition(".dc.html")
            route = href_for(board)
            if route is None:
                ctx.warn.append(f"no route for link {href}")
                route = "#"
            target = route + (anchor if anchor else "")
            ctx.use("Link")
            name = "Link"
            skip = ("href",)
            override["href"] = strval(target)
            back = tag.get("aria-label", "").lower() in ("back", "close") or "back" in text_of(tag).lower()[:8]
            if ctx.area in ("shop", "join", "console", "admin", "console-bare", "admin-bare"):
                override["transitionTypes"] = "{[\"nav-back\"]}" if back else "{[\"nav-forward\"]}"
    attrs = attrs_jsx(tag, ctx, skip=skip, override=override)
    if name in VOID:
        return f"<{name}{attrs} />"
    inner = children_jsx(tag, ctx)
    return f"<{name}{attrs}>{inner}</{name}>"


# ---------- form controls ----------
def guess_type(label, value):
    l = (label or "").lower()
    if "password" in l:
        return 'type="password" autoComplete="current-password"'
    if "email" in l:
        return 'type="email" inputMode="email" autoComplete="email"'
    if any(w in l for w in ("phone", "mobile", "whatsapp number")) or re.fullmatch(r"(\+91 )?[6-9]\d{4} ?\d{5}", (value or "").strip()):
        return 'type="tel" inputMode="tel" autoComplete="tel"'
    if "pin" in l and "pincode" not in l:
        return 'type="password" inputMode="numeric"'
    if "pincode" in l or "pin code" in l:
        return 'inputMode="numeric" autoComplete="postal-code"'
    if "name" in l and "shop" not in l and "item" not in l and "business" not in l:
        return 'autoComplete="name"'
    if (value or "").strip().startswith("₹") or "price" in l or "amount" in l or "fee" in l:
        return 'inputMode="decimal"'
    if "search" in l:
        return 'type="search" enterKeyHint="search"'
    return 'type="text"'


def as_input(tag, ctx):
    if tag.name != "span" or "inp" not in classes(tag):
        return None
    decls = parse_style(tag.get("style"))
    muted = get(decls, "color") == "#5b6259"
    multiline = get(decls, "align-items") == "flex-start"
    kids = [c for c in tag.children if not (isinstance(c, NavigableString) and not str(c).strip())]
    value_idx = None
    for i, c in enumerate(kids):
        if isinstance(c, Tag) and c.name == "span" and get(parse_style(c.get("style")), "flex") == "1":
            value_idx = i
            break
    if value_idx is None:
        for i, c in enumerate(kids):
            if isinstance(c, NavigableString) and ICON_RE.sub("", str(c)).strip():
                value_idx = i
                break
    pre, post, value = [], [], ""
    for i, c in enumerate(kids):
        if value_idx is None or i < value_idx:
            if isinstance(c, NavigableString):
                m = ICON_RE.match(str(c).strip())
                if m:
                    pre.append(c)
                    rest = ICON_RE.sub("", str(c)).strip()
                    if rest and value_idx is None:
                        value = rest
                    continue
            pre.append(c)
        elif i == value_idx:
            if isinstance(c, NavigableString):
                s = str(c)
                for m in ICON_RE.finditer(s):
                    ctx.use("Icon")
                s_clean = ICON_RE.sub("", s).strip()
                icons = ICON_RE.findall(s)
                if icons:
                    pre.append(NavigableString("".join(f"%%I:{a}:{b}%%" if b else f"%%I:{a}%%" for a, b in icons)))
                value = s_clean
            else:
                value = text_of(c)
                if get(parse_style(c.get("style")), "color") == "#5b6259":
                    muted = True
        else:
            post.append(c)
    label_tag = tag.find_parent("label")
    label = ""
    if label_tag is not None:
        label = "".join(str(s) for s in label_tag.contents if isinstance(s, NavigableString)).strip()
    if not label:
        label = tag.get("aria-label", "") or (value if muted else "")
    if any(w in value.lower() for w in ("search", "token, name", "find ")) and muted:
        label = label or value
    decls = without(decls, "color")
    decls = [(k, v) for k, v in decls if f"{k}: {v}" not in FOCUS_PROPS]
    if multiline:
        decls = without(decls, "padding-top")
    ctx.use("Inp")
    vprop = f"placeholder={strval(value)}" if muted else (f"defaultValue={strval(value)}" if value else "")
    if value and set(value) <= set("•●·* "):
        vprop = 'placeholder="••••••••"'
    typ = guess_type(label, value)
    pre_j = "".join(node_jsx(c, ctx) for c in pre)
    post_j = "".join(node_jsx(c, ctx) for c in post)
    props = [vprop, "multiline" if multiline else typ]
    if not label_tag and label:
        props.append(f"aria-label={strval(label)}")
    st = style_obj(decls)
    if st:
        props.append(f"style={{{st}}}")
    other = [c for c in classes(tag) if c != "inp"]
    if other:
        props.append(f'className={strval(" ".join(other))}')
    if pre_j:
        props.append(f"pre={{<>{pre_j}</>}}")
    if post_j:
        props.append(f"post={{<>{post_j}</>}}")
    return "<Inp " + " ".join(p for p in props if p) + " />"


def as_switch(tag, ctx):
    if tag.name != "span" or "sw" not in classes(tag):
        return None
    ctx.use("Switch")
    row = tag.find_parent(lambda t: t.name in ("div", "a") and "flex" in (get(parse_style(t.get("style")), "display") or ""))
    label = text_of(row.find("b")) if row is not None and row.find("b") else ""
    on = "on" in classes(tag)
    return f"<Switch{' defaultOn' if on else ''}{' label=' + strval(label) if label else ''} />"


def as_tick(tag, ctx):
    if tag.name != "p" or "tick" not in classes(tag):
        return None
    box = tag.find("span", class_="box")
    if box is None:
        return None
    on = "on" in classes(box)
    ctx.use("Tick")
    rest = [c for c in tag.children if c is not box]
    inner = "".join(node_jsx(c, ctx) for c in rest)
    st = style_obj(parse_style(tag.get("style")))
    return f"<Tick{' defaultOn' if on else ''}{' style={' + st + '}' if st else ''}>{inner}</Tick>"


def as_otp(tag, ctx):
    if tag.name != "div":
        return None
    decls = parse_style(tag.get("style"))
    cols = get(decls, "grid-template-columns") or ""
    m = re.match(r"repeat\((\d+),", cols)
    if not m:
        return None
    kids = [c for c in tag.children if isinstance(c, Tag)]
    n = int(m.group(1))
    if len(kids) != n or n < 4 or n > 8:
        return None
    if not all(c.name == "span" and "border" in (c.get("style") or "") and re.search(r"height: (5[2-9]|6\d)px", c.get("style") or "") for c in kids):
        return None
    digits = "".join(text_of(c) for c in kids)
    h = re.search(r"height: (\d+)px", kids[0].get("style")).group(1)
    fs = re.search(r"font-size: (\d+)px", " ".join(c.get("style") for c in kids))
    ctx.use("Otp")
    mt = get(decls, "margin-top")
    label = tag.get("aria-label") or f"{n}-digit code"
    st = f' style={{{{marginTop: "{mt}"}}}}' if mt else ""
    return f'<Otp length={{{n}}} defaultValue={strval(digits)} height={{{h}}} fontSize={{{fs.group(1) if fs else 28}}} label={strval(label)}{st} />'


def as_seg(tag, ctx):
    if tag.get("role") != "radiogroup":
        return None
    items = [c for c in tag.children if isinstance(c, Tag)]
    if not items or not all(c.name == "a" and c.get("href", "#") == "#" for c in items):
        return None
    active = 0
    for i, c in enumerate(items):
        st = c.get("style") or ""
        if c.get("aria-checked") == "true" or ("background: #fff" in st and "font-weight: 700" in st):
            active = i
            break
    on_style = parse_style(items[active].get("style"))
    off = next((c for i, c in enumerate(items) if i != active), None)
    off_style = parse_style(off.get("style")) if off is not None else on_style
    ctx.use("Seg")
    ctx.use("Fragment")
    labels = ", ".join(f"<Fragment key={{{i}}}>" + children_jsx(c, ctx) + "</Fragment>" for i, c in enumerate(items))
    st = style_obj(parse_style(tag.get("style")))
    lab = tag.get("aria-label")
    return (f"<Seg{' label=' + strval(lab) if lab else ''} defaultIndex={{{active}}} style={{{st or '{}'}}} "
            f"onStyle={{{style_obj(on_style) or '{}'}}} offStyle={{{style_obj(off_style) or '{}'}}} items={{[{labels}]}} />")


def as_chips(tag, ctx):
    if tag.name != "div":
        return None
    kids = [c for c in tag.children if isinstance(c, Tag)]
    if len(kids) < 2 or not all(c.name == "span" and "chip" in classes(c) for c in kids):
        return None
    inks = [i for i, c in enumerate(kids) if "ink" in classes(c)]
    if len(inks) != 1:
        return None
    ctx.use("ChipFilter")
    items = ", ".join(json.dumps({"label": text_of(c), "tone": " ".join(x for x in classes(c) if x not in ("chip", "ink"))}, ensure_ascii=False) for c in kids)
    st = style_obj(parse_style(tag.get("style")))
    return f"<ChipFilter defaultIndex={{{inks[0]}}} items={{[{items}]}}{' style={' + st + '}' if st else ''} />"


def as_tabbar(tag, ctx):
    if tag.name != "nav" or "tabbar" not in classes(tag):
        return None
    on = tag.find("a", class_="on")
    href = on.get("href", "") if on else ""
    board = href.split(".dc.html")[0]
    if ctx.area == "shop":
        ctx.use("CustomerTabs")
        active = {"C21-my-orders": "orders", "C22-my-bookings": "orders", "C24-account": "account"}.get(board, "shops")
        return f'<CustomerTabs active="{active}" />'
    return ""  # business tabs come from the console shell


# ---------- screen shapes ----------
def is_abs_bottom(tag):
    d = parse_style(tag.get("style"))
    return get(d, "position") == "absolute" and get(d, "bottom") is not None and get(d, "top") is None


def phone_screen(root, ctx):
    decls = parse_style(root.get("style"))
    night = "night" in classes(root)
    bg = get(decls, "background")
    body_parts, bottom_parts, tabs = [], [], ""
    own = without(decls, "width", "height", "position", "overflow", "background")
    for c in root.children:
        if isinstance(c, Tag) and c.name == "nav" and "tabbar" in classes(c):
            tabs = node_jsx(c, ctx)
        elif isinstance(c, Tag) and is_abs_bottom(c):
            d = without(parse_style(c.get("style")), "position", "left", "right", "bottom")
            c["style"] = "; ".join(f"{k}: {v}" for k, v in d)
            bottom_parts.append(c)
        else:
            body_parts.append(c)
    # A single padded wrapper div holds the content.
    inner_pad = None
    blocks = [b for b in body_parts if isinstance(b, Tag)]
    if len(blocks) == 1 and blocks[0].name == "div" and list(parse_style(blocks[0].get("style"))) and all(k == "padding" for k, _ in parse_style(blocks[0].get("style"))):
        inner_pad = get(parse_style(blocks[0].get("style")), "padding")
        body = children_jsx(blocks[0], ctx)
    else:
        body = "".join(node_jsx(b, ctx) for b in body_parts)
    bottom = "".join(element(b, ctx) if b.name != "a" else node_jsx(b, ctx) for b in bottom_parts)
    ctx.use("PhoneScreen")
    props = [f'area="{ctx.area}"']
    if night:
        props.append("night")
    if bg:
        props.append(f"bg={strval(bg)}")
    if inner_pad:
        props.append(f"pad={strval(inner_pad)}")
    st = style_obj(own)
    if st:
        props.append(f"style={{{st}}}")
    if bottom:
        props.append(f"bottom={{<>{bottom}</>}}")
    if tabs:
        props.append(f"tabs={{{tabs}}}")
    return f"<PhoneScreen {' '.join(props)}>{body}</PhoneScreen>"


def sheet_screen(root, ctx):
    under_div, sheet_div = None, None
    for c in root.children:
        if isinstance(c, Tag):
            st = c.get("style") or ""
            if "opacity: .35" in st:
                under_div = c
            elif "border-radius: 22px 22px 0 0" in st:
                sheet_div = c
    if sheet_div is None:
        return None
    kids = [c for c in sheet_div.children if isinstance(c, Tag)]
    if kids and "width: 44px; height: 5px" in (kids[0].get("style") or ""):
        kids[0].decompose()
    under = children_jsx(under_div, ctx) if under_div is not None else ""
    body = children_jsx(sheet_div, ctx)
    ctx.use("SheetScreen")
    return f'<SheetScreen area="{ctx.area}" under={{<>{under}</>}}>{body}</SheetScreen>'


def console_screen(root, ctx):
    main = root.find("main")
    ctx.use("ConsoleMain")
    admin = "%%ASIDE:" in str(root)
    st = style_obj(without(parse_style(main.get("style")), "flex", "min-width"))
    inner = children_jsx(main, ctx)
    return f'<ConsoleMain{" admin" if admin else ""}{" style={" + st + "}" if st else ""}>{inner}</ConsoleMain>'


def site_screen(root, ctx):
    parts = [c for c in root.children if not (isinstance(c, Tag) and c.name in ("header", "footer"))]
    ctx.use("SitePage")
    return "<SitePage>" + "".join(node_jsx(c, ctx) for c in parts) + "</SitePage>"


def screen_jsx(board, html, ctx):
    soup = BeautifulSoup(html, "html.parser")
    root = next(c for c in soup.children if isinstance(c, Tag))
    decls = parse_style(root.get("style"))
    if "%%SIDE:" in html or "%%ASIDE:" in html:
        return console_screen(root, ctx)
    if root.find("header", recursive=False) is not None and root.find("footer", recursive=False) is not None:
        return site_screen(root, ctx)
    if get(decls, "background") == "#5b6259":
        out = sheet_screen(root, ctx)
        if out:
            return out
    if get(decls, "width") == "390px":
        return phone_screen(root, ctx)
    # Full screens (kitchen, waiting room, sign-in pages): keep the board, let it fill the window.
    d = [(k, v) for k, v in decls if not (k == "width" and v.endswith("px"))]
    if get(d, "min-height") is None and get(d, "height"):
        d = [("min-height", "100dvh") if k == "height" else (k, v) for k, v in d]
    root["style"] = "; ".join(f"{k}: {v}" for k, v in d)
    ctx.use("Screen")
    return f"<Screen>{element(root, ctx)}</Screen>"


IMPORTS = {
    "Link": 'import Link from "next/link";',
}
VM = ["Icon", "Qr", "Act", "Inp", "Switch", "Tick", "Otp", "Seg", "ChipFilter", "CustomerTabs", "PhoneScreen", "SheetScreen", "ConsoleMain", "SitePage", "Screen"]


def convert(board):
    meta = BOARDS[board]
    route, area = ROUTES[board]
    ctx = Ctx(board, area)
    html = (FRAG / f"{board}.html").read_text()
    body = screen_jsx(board, html, ctx)
    lines = [MARK]
    if "Link" in ctx.imports:
        lines.append(IMPORTS["Link"])
    if "Fragment" in ctx.imports:
        lines.append('import { Fragment } from "react";')
    vm = [n for n in VM if n in ctx.imports]
    if vm:
        lines.append(f'import {{ {", ".join(vm)} }} from "@/ui/vm";')
    title = re.sub(r"^[A-Z]+\d+[a-z]? ", "", meta["title"])
    lines.append("")
    lines.append(f"/** {meta['title']} */")
    lines.append(f"export default function {comp_name(board)}() {{")
    lines.append(f"  return (\n    {body}\n  );")
    lines.append("}")
    lines.append("")
    lines.append(f"export const title = {strval(title)};")
    return "\n".join(lines) + "\n", ctx


AREA_DIR = {"site": "site", "shop": "shop", "join": "join", "console": "console", "console-bare": "console",
            "admin": "admin", "admin-bare": "admin", "bare": "bare"}
ROUTE_GROUP = {"site": "(site)", "shop": "(shop)", "join": "(join)", "console": "console/(main)",
               "console-bare": "console/(bare)", "admin": "admin/(main)", "admin-bare": "admin/(bare)", "bare": "(bare)"}
SKIP_PAGES = {"W24-not-found", "W25-error"}  # become not-found.tsx and error.tsx
PAIRED = {"W01-home-phone": "W01-home", "B14-counter-phone": "B14-counter-desktop"}


def page_path(board):
    route, area = ROUTES[board]
    group = ROUTE_GROUP[area]
    parts = [p for p in route.split("/") if p]
    if group.startswith("console/") or group.startswith("admin/"):
        parts = parts[1:]
        base = REPO / "app" / group.split("/")[0] / group.split("/")[1]
    else:
        base = REPO / "app" / group
    for i, p in enumerate(parts):
        parts[i] = dyn(route, p, i)
    return base.joinpath(*parts, "page.tsx")


def dyn(route, seg, i):
    """Concrete demo ids in routes become dynamic segments."""
    if route.startswith("/s/") and i == 1:
        return "[shop]"
    if route.startswith("/o/") and i == 1:
        return "[order]"
    if route.startswith("/booking/") and i == 1:
        return "[booking]"
    if route.startswith("/for/") and i == 1:
        return "[kind]"
    if route.startswith("/help/") and i == 1:
        return "[article]"
    if re.fullmatch(r"\d{3}|o_s_\w+|p_o_\w+|BK-\d+|T-\d+|UPI-\d+|s_new_1|masala-dosa|ramesh-kumar|haircut", seg):
        return {"masala-dosa": "[item]", "haircut": "[service]", "ramesh-kumar": "[customer]"}.get(seg, "[id]")
    if route.startswith("/admin/shops/") and seg == "sri-sai-tiffins":
        return "[shop]"
    return seg


def write_page(board, protect=True):
    path = page_path(board)
    area = ROUTES[board][1]
    folder = AREA_DIR[area]
    imp = f"@/screens/{folder}/{board}"
    if board in PAIRED.values():
        twin = [k for k, v in PAIRED.items() if v == board][0]
        body = (f'import type {{ Metadata }} from "next";\nimport Wide, {{ title }} from "{imp}";\nimport Narrow from "@/screens/{folder}/{twin}";\n'
                f'import {{ Responsive }} from "@/ui/vm";\n\nexport const metadata: Metadata = {{ title }};\n\n'
                f"export default function Page() {{\n  return <Responsive wide={{<Wide />}} narrow={{<Narrow />}} />;\n}}\n")
    else:
        body = (f'import type {{ Metadata }} from "next";\nimport Screen, {{ title }} from "{imp}";\n\n'
                f"export const metadata: Metadata = {{ title }};\n\nexport default function Page() {{\n  return <Screen />;\n}}\n")
    if path.exists() and protect and not path.read_text().startswith("import type { Metadata }"):
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(body)


def main(names):
    warnings = []
    for board in names:
        if board not in ROUTES:
            continue
        folder = AREA_DIR[ROUTES[board][1]]
        out = REPO / "screens" / folder / f"{board}.tsx"
        if out.exists() and not out.read_text().startswith(MARK):
            print("kept hand-edited", out.relative_to(REPO))
        else:
            src, ctx = convert(board)
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(src)
            warnings += [f"{board}: {w}" for w in ctx.warn]
        if board not in SKIP_PAGES and board not in PAIRED:
            write_page(board)
    for w in sorted(set(warnings)):
        print("warning", w)


if __name__ == "__main__":
    main(sys.argv[1:] or [b for b in BOARDS if b in ROUTES])
