"""Makes src/wiz/fontdata.ts: the large lettering of the fx-580VN X and fx-880BTG screens.

    python3 make-fonts.py <DejaVuSansMono-Bold.ttf> <DejaVuSansMono.ttf> <Go-Mono.ttf>

Letters come from two free typefaces, turned into dots 16 pixels high: Go Mono (Bigelow & Holmes) for
the fx-580VN X and DejaVu Sans Mono Bold for the fx-880BTG. Their licences are in ../FONTS.md. Zeros,
italics, symbols and Vietnamese accents were drawn for this project. Needs Pillow.
"""
import pathlib
import sys
import unicodedata

from PIL import Image, ImageDraw, ImageFont

BOLD, BOOK, GO = sys.argv[1:4]
W, H = 11, 16
BASE = 13  # Rows above the base line: capitals take rows 1 to 12.

PLAIN = "!\"#$%&'()*+,-./123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]_abcdefghijklmnopqrstuvwxyz{|}~^·×÷ΠΣΦΩΔαβγεθλμπσφΛ•−√∠∫≤≥≠∞→ℓħı"
VIET = 'ÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴĐ'
VIET += VIET.lower()

# Drawn by hand: top row first; ink is #.
HAND = {
    'fx-880BTG': {
        '0': '..#####../.#######./###...###/##.....##/##.....##/##.....##/##.....##/##.....##/##.....##/###...###/.#######./..#####..@1',
        '𝑥': '..###..##/.#####.##/.#..####./....##.../...###.../...##..../.####..#./##.#####./##..###..@4',
        '𝑦': '.##...##/###...##/.##...##/.##..##./.##..##./.##.###./.#####../..####../....##../.#.##.../.####.../..##....@4',
        '𝑧': '..##..##/.#######/.#...##./....##../...##.../..##..../.##...#./#######./##..##..@4',
        '𝑒': '...####../..######./.##...##./##...##../######.../##......./##....##./.#######./..####...@4',
        '𝑖': '....##/....##/....../..###./.####./#..##./...##./..##../..##../..##.#/..####/...##.@1',
        '⌟': '.....##/.....##/.....##/.....##/#######/#######@7',
        '×': '#......#/##....##/.##..##./..####../...##.../..####../.##..##./##....##/#......#@3',
        '∫': '.....####/....####./....##.../....##.../....##.../....##.../....##.../....##.../....##.../....##.../....##.../..####.../.####....@1',
        'ı': '.####../.####../...##../...##../...##../...##../...##../.######/.######@4',
    },
    'fx-580VN X': {
        '0': '..####../.##..##./.#....#./##....##/##....##/##....##/##....##/##....##/##....##/.#....#./.##..##./..####..@1',
        '𝑥': '..##..##/.#.##.##/...###../...##.../...##.../...##.../..###.../##.##.#./##..##..@4',
        '𝑦': '.##...#/#.#...#/..##.##/..##.#./...###./...##../...##../...#.../..##.../..#..../##...../##.....@4',
        '𝑧': '.#######/.#...##./....##../...##.../..##..../..#...../.##...../##....#./#######.@4',
        '𝑒': '...###./..#..##/.##..##/##..##./#####../##...../##...../##...#./.####..@4',
        '𝑖': '...##/...##/...../..##./.###./#.##./..##./.##../.##../.##../.##.#/..##.@1',
        '⌟': '......#/......#/......#/......#/......#/#######@7',
        '-': '..#####@7',
        '×': '.#....#./.##..##./..####../...##.../..####../.##..##./.#....#.@4',
        '∫': '.....###./....#..#./....#..../....#..../....#..../....#..../....#..../....#..../....#..../....#..../....#..../.#..#..../..###....@1',
        'ı': '.###../...#../...#../...#../...#../...#../...#../...#../.#####@4',
    },
}
BOTH = {
    '▸': '.##...../.####.../.######./.#######/.######./.####.../.##.....@4',
    '▶': '#......../###....../#####..../#######../#########/#######../#####..../###....../#........@2',
    '◀': '........#/......###/....#####/..#######/#########/..#######/....#####/......###/........#@2',
    '▲': '....#..../...###.../...###.../..#####../..#####../.#######./.#######./#########@3',
    '▼': '#########/.#######./.#######./..#####../..#####../...###.../...###.../....#....@4',
    '●': '...###.../..#####../.#######./.#######./.#######./..#####../...###...@4',
    '○': '...###.../..#...#../.#.....#./.#.....#./.#.....#./..#...#../...###...@4',
    '□': '.#######./.#.....#./.#.....#./.#.....#./.#.....#./.#.....#./.#.....#./.#.....#./.#.....#./.#.....#./.#######.@2',
    'ℓ': '...###./..##.##/..##.##/..##.##/..##.##/..####./..###../..##.../.###.../.###..#/#.###.#/...###.@1',
    '✓': '........#/.......##/......##./#....##../##..##.../.####..../..##.....@4',
    '°': '..##../.#..#./.#..#./..##..@1',
    '′': '...##./...##./..##../..#...@1',
    '″': '.##.##./.##.##./##.##../#..#...@1',
}

MARK = {
    '\u0301': ['..##', '.##.', '##..'], '\u0300': ['##..', '.##.', '..##'], '\u0309': ['.##.', '...#', '..#.'], '\u0303': ['.##..#', '#..##.'],
    '\u0302': ['..##..', '.#..#.'], '\u0306': ['#....#', '.####.'], '\u0323': ['##', '##'],
}
SMALL = {'\u0301': ['..#', '.#.', '#..'], '\u0300': ['#..', '.#.', '..#'], '\u0309': ['##.', '..#', '.#.'], '\u0303': ['.#.#', '#.#.']}


def blank():
    return [[0] * W for _ in range(H)]


def drawn(art):
    rows, top = art.split('@')
    g = blank()
    for y, r in enumerate(rows.split('/')):
        for x, c in enumerate(r):
            if c == '#' and y + int(top) < H:
                g[y + int(top)][x] = 1
    return g


def raster(font, ch, dx=0):
    im = Image.new('1', (W + 8, H), 0)
    d = ImageDraw.Draw(im)
    d.fontmode = '1'
    d.text((4 + dx, BASE), ch, font=font, fill=1, anchor='ls')
    ink = [(x - 4, y) for y in range(H) for x in range(W + 8) if im.getpixel((x, y))]
    if not ink:
        return blank()
    lo, hi = min(x for x, _ in ink), max(x for x, _ in ink)
    # Keep one empty column on the right.
    move = max(0, -lo) or min(0, W - 2 - hi)
    g = blank()
    for x, y in ink:
        if 0 <= x + move < W:
            g[y][x + move] = 1
    return g


def stamp(g, rows, x, y):
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c == '#' and 0 <= y + j < H and 0 <= x + i < W:
                g[y + j][x + i] = 1


def span(g, rows=range(H)):
    xs = [x for y in rows for x in range(W) if g[y][x]]
    return min(xs), max(xs)


def viet(font, hand, ch):
    letter, *marks = unicodedata.normalize('NFD', ch)
    upper = letter.isupper() or letter == 'Đ'
    if letter in 'đĐ':
        g = raster(font, 'd' if letter == 'đ' else 'D')
        x0, x1 = span(g)
        for x in range(x1 - 5, min(W, x1 + 3)) if letter == 'đ' else range(0, 6):
            g[3 if letter == 'đ' else 7][x] = 1
        return g
    g = [r[:] for r in hand['ı']] if letter == 'i' else raster(font, letter)
    top = [m for m in marks if m in MARK and m != '\u0323' and m != '\u031b']
    if upper and top:
        # Capitals lose two rows to make room.
        for y in (8, 4):
            del g[y]
            g.insert(0, [0] * W)
    x0, x1 = span(g, range(4, 13))
    mid = (x0 + x1 + 1) / 2
    first = 3 if upper else 4
    if '\u031b' in marks:
        # The horn of ơ and ư.
        x = min(W - 2, x1 - (1 if letter in 'oO' else 0))
        stamp(g, ['.##', '..#', '##.'], x - 1 if x + 2 > W else x, first - 2 if not upper else first - 1)
    if '\u0323' in marks:
        stamp(g, MARK['\u0323'], round(mid - 1), 14)
    base = [m for m in top if m in '\u0302\u0306']
    tone = [m for m in top if m in SMALL]
    if base and tone:
        m = MARK[base[0]]
        x = max(0, round(mid - len(m[0]) / 2) - 1)
        stamp(g, m, x, first - 3)
        t = SMALL[tone[0]]
        stamp(g, t, min(W - len(t[0]), x + 6), first - 4 if not upper else 0)
    elif top:
        m = MARK[top[0]]
        stamp(g, m, round(mid - len(m[0]) / 2), first - 1 - len(m) if not upper else 0)
    return g


def accent(g, rows, y):
    x0, x1 = span(g)
    g = [r[:] for r in g]
    stamp(g, rows, round((x0 + x1 + 1) / 2 - len(rows[0]) / 2), y)
    return g


CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'


def pack(g):
    out = ''
    for r in g:
        v = sum(b << x for x, b in enumerate(r))
        out += CODE[v >> 6] + CODE[v & 63]
    # Leave out empty rows at the end.
    while out.endswith('AA'):
        out = out[:-2]
    return out


def font_of(name, main, rest):
    primary = ImageFont.truetype(main, 16, layout_engine=ImageFont.Layout.BASIC)
    spare = ImageFont.truetype(rest, 16, layout_engine=ImageFont.Layout.BASIC)
    missing = primary.getmask('\uFFFE').getbbox(), bytes(primary.getmask('\uFFFE'))
    hand = {**{k: drawn(v) for k, v in BOTH.items()}, **{k: drawn(v) for k, v in HAND[name].items()}}
    out = dict(hand)
    for ch in PLAIN:
        if ch in out:
            continue
        m = primary.getmask(ch)
        use = spare if (m.getbbox(), bytes(m)) == missing else primary
        if use is spare:
            print(name, 'takes', ch, 'from the spare font')
        out[ch] = raster(use, ch)
    for ch in VIET:
        out[ch] = viet(primary, hand, ch)
    # Statistics symbols: x and y with a bar or a hat.
    for code, letter, m in (('\uE001', 'x', ['######']), ('\uE002', 'y', ['######']), ('\uE003', 'x', ['..##..', '.#..#.']), ('\uE004', 'y', ['..##..', '.#..#.'])):
        out[code] = accent(raster(primary, letter), m, 2 if len(m) == 1 else 1)
    return out


fonts = {'fx-580VN X': font_of('fx-580VN X', GO, BOOK), 'fx-880BTG': font_of('fx-880BTG', BOLD, BOLD)}
target = pathlib.Path(__file__).parent.parent / 'src/wiz/fontdata.ts'
with target.open('w', encoding='utf8') as f:
    f.write('/**\n * Large lettering of the newer models, 11×16 dots. Made by tools/make-fonts.py; do not edit by hand.\n'
            ' * Contains bitmaps of Go Mono, copyright 2016 Bigelow & Holmes Inc., and of DejaVu Sans Mono Bold,\n'
            ' * copyright 2003 Bitstream, Inc. The licences are in FONTS.md.\n */\n')
    for const, name in (('TYPEWRITER', 'fx-580VN X'), ('SANS', 'fx-880BTG')):
        f.write(f'export const {const} = {{\n')
        for ch, g in sorted(fonts[name].items()):
            key = ch if ch not in "'\\" else '\\' + ch
            key = f'\\u{ord(ch):04X}' if 0xE000 <= ord(ch) < 0xF900 else key
            f.write(f"  '{key}': '{pack(g)}',\n")
        f.write('} as Record<string, string>\n')

if len(sys.argv) > 4:
    # A picture of everything, for looking it over.
    text = [PLAIN[i:i + 34] for i in range(0, len(PLAIN), 34)] + [VIET[i:i + 34] for i in range(0, len(VIET), 34)] + ['0𝑥𝑦𝑧𝑒𝑖⌟▸▶◀▲▼●○□✓°′″\uE001\uE002\uE003\uE004', 'Phương trình Bảng giá trị Hệ cơ số', 'Phân số Tỉ lệ thức Đã đặt lại! Vận', 'Statistics Calc 1.234567890×10 A=0', 'max(𝑥)−min(𝑥) 5÷R2 20𝑥+30𝑦 f(𝑥)=𝑒']
    im = Image.new('1', (34 * W + 4, len(text) * 17 * 2 + 10), 1)
    for k, name in enumerate(fonts):
        for j, line in enumerate(text):
            for i, ch in enumerate(line):
                g = fonts[name].get(ch)
                if g:
                    for y in range(H):
                        for x in range(W):
                            if g[y][x]:
                                im.putpixel((2 + i * W + x, 2 + (k * len(text) + j) * 17 + y), 0)
    im.resize((im.width * 3, im.height * 3), 0).save(sys.argv[4])
