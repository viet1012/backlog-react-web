"""
Viền máy theo nét CAD của bản vẽ PDF (dùng trong update_layout.py).

Khung đang có chỉ dùng để chọn cụm nét nào thuộc máy; viền là bóng đặc của các cụm nét đó.
Chữ, tường, người, cột, đường kích thước bị loại theo layer. Cách làm lấy từ dự án F2 Fixed Asset
(scripts/buildFactoryMaps.py). Toạ độ vào / ra: pixel của ảnh layout đang dùng.
"""

from __future__ import annotations

import cv2
import numpy as np

UNIT = 0.7          # đơn vị đo của các ngưỡng dưới đây trên 1 px ảnh layout
Z = 2               # px raster trên 1 đơn vị
SCALE = UNIT * Z    # px raster trên 1 px ảnh layout
PAD = 140 * Z
MAX_STROKE = 620    # dài hơn: tường, ranh khu, trục
MAX_PART = 330      # cụm nét lớn hơn: kết cấu, không phải một máy
BUMP = (10, 27)     # px raster: gờ / khe nông hơn và ngắn hơn cỡ này là chữ hoặc chi tiết vụn, làm phẳng (~1,6 x 4,3 pt)
JOG = 6             # px raster: bậc thang nhỏ hơn thì nhập vào cạnh dài kế bên (~1 pt)
STRAIGHT = 0.05     # nghiêng ít hơn: coi là ngang / dọc
PEOPLE_LAYER = 'Cong nhan'
PERSON = 0.6        # giống ký hiệu người từng này thì bỏ
PERSON_SIZES = (1, 0.88)    # cỡ ký hiệu so với mẫu ở layer người
SKIP_LAYERS = {
    PEOPLE_LAYER, 'WALL', 'TUONG', 'TUONGDAM', 'CUA', 'COL', 'COT', 'COLUMN', 'dau cat', 'VIA HE', 'DIM', '0DIM', 'DIM2',
    'HATCH', 'HACTH', 'GRID', 'CHỮ', '0TEXT', 'T TÊN MÁY', 'STAIR', 'AM_5', 'cay-tret',
}


def ones(n: int) -> np.ndarray:
    return np.ones((n, n), np.uint8)


def filled(m: np.ndarray) -> np.ndarray:
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return cv2.drawContours(np.zeros_like(m), cs, -1, 1, -1)


def poly_mask(rings, roi, grow: int = 0) -> np.ndarray:
    x0, y0, x1, y1 = roi
    m = np.zeros((y1 - y0, x1 - x0), np.uint8)
    for r in rings:
        cv2.fillPoly(m, [np.int32(np.round(np.array(r) * SCALE - [x0, y0]))], 1)
    return cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow + 1,) * 2)) if grow else m


def draw_strokes(page, m: np.ndarray, shape) -> np.ndarray:
    """Nét máy của trang PDF. m: ma trận 2x3 từ pt của trang -> pixel ảnh layout."""
    h, w = shape
    ink = np.zeros((round(h * SCALE), round(w * SCALE)), np.uint8)
    people = np.zeros_like(ink)
    t = np.linspace(0, 1, 9)[:, None]
    layers = set()
    for d in page.get_cdrawings():
        layers.add(d.get('layer'))
        if d.get('layer') in SKIP_LAYERS and d.get('layer') != PEOPLE_LAYER:
            continue
        target = people if d.get('layer') == PEOPLE_LAYER else ink
        for it in d['items']:
            if it[0] == 'l':
                seg = np.array([it[1], it[2]], float)
            elif it[0] == 'c':
                a, b, c, e = (np.array(q) for q in it[1:5])
                seg = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e
            elif it[0] == 're':
                x0, y0, x1, y1 = it[1][:4]
                seg = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)], float)
            else:
                q = it[1]
                seg = np.array([q[0], q[1], q[3], q[2], q[0]], float)
            seg = (seg @ m[:, :2].T + m[:, 2]) * SCALE
            if (seg.max(0) - seg.min(0)).max() <= MAX_STROKE * Z:
                cv2.polylines(target, [np.int32(seg * 16)], False, 255, 1, cv2.LINE_8, 4)
    if not layers & SKIP_LAYERS:
        print('! PDF không có layer quen thuộc: không lọc được chữ, tường, người khỏi viền máy, cần soát kỹ')
    return erase_people(ink, people)


def erase_people(ink: np.ndarray, people: np.ndarray) -> np.ndarray:
    """Có bản vẽ đặt hình người chung layer với máy: lấy ký hiệu ở layer người làm mẫu để tìm và xoá các hình đó."""
    n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(people, ones(5)))
    symbol = next(((k, *st[k][:4]) for k in range(1, n) if 45 <= max(st[k][2:4]) <= 60 and min(st[k][2:4]) >= 32), None)
    if symbol is None:
        return ink
    k, x, y, w, h = symbol
    person = np.where(lab[y:y + h, x:x + w] == k, people[y:y + h, x:x + w], 0).astype(np.uint8)
    soft = lambda i: cv2.GaussianBlur((i > 0).astype(np.float32), (0, 0), 1.5)
    page, out = soft(ink), ink.copy()
    for size in PERSON_SIZES:
        for turns in range(4):
            t = np.ascontiguousarray(np.rot90(person, turns))
            fit = lambda i: cv2.resize(i, None, fx=size, fy=size, interpolation=cv2.INTER_AREA)
            look, body = fit(soft(t)), fit(filled(cv2.dilate(t, ones(5))).astype(np.float32)) > 0.5
            score = cv2.matchTemplate(page, look, cv2.TM_CCOEFF_NORMED)
            # vùng trắng trơn luôn được matchTemplate cho điểm 1
            score[cv2.matchTemplate(page, np.ones_like(look), cv2.TM_CCORR) < look.sum() / 2] = 0
            peaks = (score > PERSON) & (score == cv2.dilate(score, ones(25)))
            for py, px in zip(*np.nonzero(peaks)):
                out[py:py + body.shape[0], px:px + body.shape[1]][body] = 0
    return out


def columns_of(img: np.ndarray, smallest: int | None, shape) -> np.ndarray:
    """Ô vuông đen đặc = cột bê tông, không thuộc máy nào."""
    small = cv2.resize(img, None, fx=UNIT, fy=UNIT, interpolation=cv2.INTER_AREA)
    black = (small < 60).astype(np.uint8)
    out = np.zeros_like(black)
    if smallest:
        n, _, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(black, cv2.MORPH_OPEN, ones(13)))
        for x, y, w, h, a in st[1:n]:
            if a > 0.9 * w * h and max(w, h) < 46 and min(w, h) >= smallest:
                out[max(y - 1, 0):y + h + 1, max(x - 1, 0):x + w + 1] = 1
    return cv2.resize(out, shape[::-1], interpolation=cv2.INTER_NEAREST)


def trace(ink: np.ndarray, img: np.ndarray, column_min: int | None, seeds: list) -> list:
    """seeds: khung của MỌI máy trên bản vẽ (để chia nét giữa các máy sát nhau), mỗi khung là list đa giác.
    Trả về viền mới theo cùng thứ tự; None = không nhận ra nét của máy."""
    columns = columns_of(img, column_min, ink.shape)
    height, width = ink.shape
    _, lab, st, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    cache: dict[int, tuple] = {}

    def silhouette(k: int):
        if k not in cache:
            x, y, w, h, _ = st[k]
            cache[k] = (x, y, filled((lab[y:y + h, x:x + w] == k).astype(np.uint8)))
        return cache[k]

    # cụm nét -> [(phần nằm trong khung, máy)]
    claims: dict[int, list] = {}
    info = []
    for n, rings in enumerate(seeds):
        p = np.concatenate([np.array(q) for q in rings]) * SCALE
        x0, y0 = np.clip(np.floor(p.min(0)).astype(int) - 2, 0, [width - 1, height - 1])
        x1, y1 = np.clip(np.ceil(p.max(0)).astype(int) + 2, 1, [width, height])
        pm = poly_mask(rings, (x0, y0, x1, y1))
        info.append(((x0, y0, x1, y1), pm))
        for k in np.unique(lab[y0:y1, x0:x1][pm > 0]):
            if k == 0 or max(st[k][2], st[k][3]) > MAX_PART * Z or st[k][2] * st[k][3] < 30 * Z * Z:
                continue
            sx, sy, sm = silhouette(k)
            a0, b0, a1, b1 = max(sx, x0), max(sy, y0), min(sx + sm.shape[1], x1), min(sy + sm.shape[0], y1)
            ov = int((sm[b0 - sy:b1 - sy, a0 - sx:a1 - sx] & pm[b0 - y0:b1 - y0, a0 - x0:a1 - x0]).sum())
            if ov:
                claims.setdefault(int(k), []).append((ov / max(1, sm.sum()), n))
    parts: dict[int, list] = {}
    for k, cl in claims.items():
        for me, n in cl:
            parts.setdefault(n, []).append((k, me, max((v for v, o in cl if o != n), default=0)))

    out = []
    for n, rings in enumerate(seeds):
        roi, pm = info[n]
        x0, y0, x1, y1 = max(roi[0] - PAD, 0), max(roi[1] - PAD, 0), min(roi[2] + PAD, width), min(roi[3] + PAD, height)
        big, near = np.zeros((y1 - y0, x1 - x0), np.uint8), poly_mask(rings, (x0, y0, x1, y1), 3)
        inside, area = poly_mask(rings, (x0, y0, x1, y1)), max(1, int(pm.sum()))
        for k, me, other in parts.get(n, []):
            sx, sy, sm = silhouette(k)
            size = sm.sum()
            whole = (me >= 0.55 and other < 0.2) or (me >= 0.3 and other < 0.05 and size < 2.6 * area)
            if (me < 0.12 and size > 400) or (not whole and other > me and me < 0.3):
                continue
            a0, b0, a1, b1 = max(sx, x0), max(sy, y0), min(sx + sm.shape[1], x1), min(sy + sm.shape[0], y1)
            s = sm[b0 - sy:b1 - sy, a0 - sx:a1 - sx]
            dst = np.s_[b0 - y0:b1 - y0, a0 - x0:a1 - x0]
            big[dst] |= s if whole else s & near[dst]
        if (big & inside).sum() < 0.66 * area:  # nét dính vào kết cấu: cắt theo khung
            big |= filled(cv2.morphologyEx((ink[y0:y1, x0:x1] > 0).astype(np.uint8) & near, cv2.MORPH_CLOSE, ones(5)))
        cover = (big & inside).sum() / area
        big = filled(cv2.morphologyEx(cv2.copyMakeBorder(big, 6, 6, 6, 6, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, ones(7)))
        big = cv2.morphologyEx(big, cv2.MORPH_OPEN, ones(9))  # bỏ gờ do chữ để lại
        col = cv2.copyMakeBorder(columns[y0:y1, x0:x1], 6, 6, 6, 6, cv2.BORDER_CONSTANT)
        if (big & col).sum() > 200:
            big[col > 0] = 0
            big = cv2.morphologyEx(big, cv2.MORPH_OPEN, ones(9))
        cs, _ = cv2.findContours(big, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        areas = [cv2.contourArea(q) for q in cs]
        found = [(cv2.approxPolyDP(q, 1.1, True)[:, 0, :] + [x0 - 6, y0 - 6]) / SCALE
                 for q, a in zip(cs, areas) if a >= max(0.05 * sum(areas), 60)]
        found = [q for q in found if len(q) > 2]
        out.append(tidy(found) if found and cover >= 0.25 else None)
    return out


def flat_bumps(m: np.ndarray) -> np.ndarray:
    """Làm phẳng gờ và khe nhỏ, không đụng tới phần nhô thật của máy."""
    deep, long = BUMP
    for op in (cv2.MORPH_CLOSE, cv2.MORPH_OPEN):
        for k in (np.ones((1, long), np.uint8), np.ones((long, 1), np.uint8)):
            changed = cv2.morphologyEx(m, op, k) ^ m
            n, lab, st, _ = cv2.connectedComponentsWithStats(changed, connectivity=4)
            # đầy ô chữ nhật bao quanh = gờ; đầu cung cửa đầy ít hơn nên được giữ
            small = np.array([i > 0 and min(st[i][2:4]) <= deep and max(st[i][2:4]) <= long
                              and st[i][4] > 0.87 * st[i][2] * st[i][3] for i in range(n)])
            m = m ^ small[lab].astype(np.uint8)
    return m


def straighten(q: np.ndarray) -> np.ndarray:
    """Đa giác (px raster, đã xoay cho cạnh chính nằm ngang / dọc): cạnh gần thẳng thành thẳng hẳn, bỏ bậc thang nhỏ."""
    q = q.astype(float)
    for _ in range(40):
        n = len(q)
        if n < 5:
            break
        e = np.roll(q, -1, 0) - q
        size = np.hypot(*e.T)
        axis = np.where(np.abs(e[:, 1]) <= STRAIGHT * np.abs(e[:, 0]) + 1, 0, np.where(np.abs(e[:, 0]) <= STRAIGHT * np.abs(e[:, 1]) + 1, 1, -1))
        jog = [i for i in range(n) if size[i] < JOG and axis[i - 1] >= 0 and axis[i - 1] == axis[(i + 1) % n]
               and axis[i] == 1 - axis[i - 1] and e[i - 1] @ e[(i + 1) % n] > 0 and min(size[i - 1], size[(i + 1) % n]) > 1.5 * size[i]]
        if not jog:
            break
        i = min(jog, key=lambda k: size[k])
        a, b, across = (i - 1) % n, (i + 1) % n, 1 - axis[i - 1]
        level = q[i if size[a] >= size[b] else b][across]
        for k in (a, i, b, (b + 1) % n):
            q[k][across] = level
        q = np.delete(q, [i, b], 0)
    # cạnh gần ngang / dọc: đưa cả 2 đầu về cùng toạ độ
    for axis in (0, 1):
        n = len(q)
        e = np.roll(q, -1, 0) - q
        level = np.abs(e[:, 1 - axis]) <= np.minimum(STRAIGHT * np.abs(e[:, axis]) + 1, 4)
        level &= np.abs(e[:, axis]) > 2 * JOG
        for i in np.flatnonzero(level):
            j = (i + 1) % n
            q[i][1 - axis] = q[j][1 - axis] = (q[i][1 - axis] + q[j][1 - axis]) / 2
    return q


def tidy(rings: list) -> list:
    """Làm gọn viền (px ảnh layout): cạnh thẳng, góc rõ, không răng cưa. Lệch nhiều so với viền vào thì giữ nguyên."""
    pts = [np.array(r, float) * SCALE for r in rings]
    e = np.concatenate([np.roll(q, -1, 0) - q for q in pts])
    size, angle = np.hypot(*e.T), np.degrees(np.arctan2(e[:, 1], e[:, 0])) % 90
    near = lambda a: np.minimum(np.abs(angle - a), 90 - np.abs(angle - a))
    turn = max(np.arange(0, 90, 0.5), key=lambda a: (size * (near(a) < 1.5) * (1 - near(a) / 9)).sum())
    if min(turn, 90 - turn) < 2:
        turn = 0
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    rot = np.array([[c, -s], [s, c]])  # hàng x rot = xoay ngược góc nghiêng của máy
    pts = [q @ rot for q in pts]
    low = np.floor(np.concatenate(pts).min(0)) - 40
    w, h = (np.ceil(np.concatenate(pts).max(0) - low) + 40).astype(int)
    m = np.zeros((h, w), np.uint8)
    for q in pts:
        cv2.fillPoly(m, [np.int32(np.round(q - low))], 1)
    cs, _ = cv2.findContours(flat_bumps(m), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    biggest = max(cv2.contourArea(q) for q in cs)
    out = []
    for q in sorted(cs, key=lambda q: -cv2.contourArea(q)):
        if cv2.contourArea(q) < max(0.03 * biggest, 60):
            continue
        q = straighten(cv2.approxPolyDP(q, 1.5, True)[:, 0, :])
        q = cv2.approxPolyDP(np.float32(q), 0.4, True)[:, 0, :]
        if len(q) > 2:
            out.append((q + low) @ rot.T / SCALE)
    return out if out and similarity(rings, out) >= 0.93 else rings


def similarity(a, b) -> float:
    """Phần trùng trên phần chung của 2 hình (list đa giác, px ảnh layout)."""
    p = np.concatenate([np.array(r) for r in (*a, *b)]) * SCALE
    x0, y0 = np.floor(p.min(0)).astype(int) - 1
    x1, y1 = np.ceil(p.max(0)).astype(int) + 2
    ma, mb = poly_mask(a, (x0, y0, x1, y1)), poly_mask(b, (x0, y0, x1, y1))
    return float((ma & mb).sum() / max(1, (ma | mb).sum()))
