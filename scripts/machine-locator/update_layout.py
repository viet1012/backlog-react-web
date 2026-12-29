"""
Cập nhật layout Machine Locator khi có bản vẽ PDF mới (chữ trong PDF đã thành nét vẽ vẫn dùng được).

    python scripts/machine-locator/update_layout.py \
        --pdf A="<Fac A mới>.pdf" --pdf B="<Fac B mới>.pdf" --pdf C="<Fac C mới>.pdf" \
        --out <thư mục kết quả>

        [--old-pdf A="<Fac A bản trước>.pdf" ...] [--data <thư mục Xuất JSON>] [--apply-images]
        [--redraw-outlines]

Đưa đủ các xưởng trong một lần chạy thì tìm được cả máy chuyển từ xưởng này sang xưởng kia.

1. Căn bản vẽ mới vào ảnh đang dùng (public/assets/machine-locator) rồi render vào ĐÚNG khung cũ:
   cùng crop / ppp / số pixel. Máy không đổi chỗ giữ nguyên toạ độ, kể cả khung đã chỉnh tay;
   dữ liệu trên server, Machine Monitor, S-Patrol và tab 3D không phải quy đổi.
2. So nét vẽ trong từng khung máy. Khung mất nét thì tìm hình máy đó (cả 4 hướng xoay)
   ở những chỗ có nét mới.
3. Có --old-pdf (bản vẽ của ảnh đang dùng) thì so thêm từng đoạn nét để tìm máy chỉ đổi mã:
   hình máy y nguyên nên so ảnh không thấy. Nên luôn truyền.
4. Lấy viền theo nét CAD (cad_outline.py) cho máy mới và máy có hình khác trước. Máy còn lại giữ viền đang có.
5. Ghi ra --out:
     layout-update.json      danh sách thay đổi, nạp ở nút "Nhập JSON" của Machine Locator để soát rồi áp dụng
     factory-<x>-f1.png      ảnh nền mới
     review-<x>.png          từng thay đổi: cũ | mới cùng chỗ | mới ở chỗ tìm được
     outline-<x>.png         toàn xưởng sau khi áp dụng, để soát viền
     diff-<x>.png            đỏ: nét chỉ có ở bản cũ, xanh: nét chỉ có ở bản mới

--apply-images: chép ảnh nền mới vào public/assets/machine-locator.
--images <thư mục>: ảnh nền ứng với dữ liệu đang có, mặc định public/assets/machine-locator.
    Đã --apply-images mà muốn chạy lại thì trỏ vào bản ảnh trước đó.
--redraw-outlines: vẽ lại viền của mọi máy, thay cả viền đã chỉnh tay (vẫn bỏ chọn được từng máy khi soát).
--data <thư mục>: chứa file "Xuất JSON" của từng xưởng, tức dữ liệu đang có trên server (nên dùng).
    Không truyền thì lấy src/data/machineLocator.

Script không ghi lên server.  Cài đặt: pip install pymupdf numpy opencv-python scipy
"""

from __future__ import annotations

import argparse
import ctypes
import json
import os
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

# mỗi tiến trình con không cần thêm luồng BLAS (mỗi luồng giữ sẵn hàng chục MB)
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')

try:
    import cad_outline
    import cv2
    import numpy as np
    import pymupdf as fitz
    from scipy.spatial import cKDTree
except ImportError as e:  # pragma: no cover
    sys.exit(f'Thiếu thư viện ({e.name}): pip install pymupdf numpy opencv-python scipy')

ROOT = Path(__file__).resolve().parents[2]
IMAGES = ROOT / 'public/assets/machine-locator'

INK_OLD = 140        # nét rõ ở bản cũ
INK_ANY = 225        # nét ở bản mới (kể cả nhạt)
SLACK = 7            # px: lệch chừng này vẫn coi là cùng nét
KEEP = 0.88          # còn từng này nét thì coi là máy vẫn ở đó
BETTER = 0.12        # chỗ tìm được phải khớp ở bản mới hơn bản cũ từng này (loại máy cùng loại đang đứng yên)
MATCH = 0.72         # điểm khớp tối thiểu để đề xuất
SURE = 0.86          # từ đây coi là chắc
SAME_TEXT = 0.95     # chữ mã còn giống từng này thì coi là không đổi
SAME_OUTLINE = 0.95  # viền mới trùng viền cũ từng này thì giữ viền cũ
MAX_ALIGN_ERROR = 4  # px
GB_PER_FLOOR = 1.5   # bộ nhớ cao nhất khi xử lý 1 xưởng


def bounds(rings):
    p = np.concatenate([np.array(r) for r in rings])
    (x0, y0), (x1, y1) = p.min(0), p.max(0)
    return [round(float(v), 1) for v in (x0, y0, x1 - x0, y1 - y0)]


def rect_ring(b):
    x, y, w, h = b
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]


def read_gray(path: Path) -> np.ndarray:
    img = cv2.imdecode(np.fromfile(path, np.uint8), cv2.IMREAD_GRAYSCALE)
    if img is None:
        sys.exit(f'Không đọc được ảnh: {path}')
    return img


def write_png(path: Path, img: np.ndarray) -> None:
    cv2.imencode('.png', img)[1].tofile(path)


def render(page, zoom: float) -> np.ndarray:
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), colorspace=fitz.csGRAY, alpha=False)
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.stride)[:, :pix.w].copy()


def align(page, old: np.ndarray, name: str) -> np.ndarray:
    """Ma trận 2x3: pt trên trang mới -> pixel ảnh cũ."""
    small = cv2.resize(old, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
    zoom = 2.2222 * 1191 / max(page.rect.width, page.rect.height)
    new = render(page, zoom)

    sift = cv2.SIFT_create(15000)
    k_old, d_old = sift.detectAndCompute(small, None)
    k_new, d_new = sift.detectAndCompute(new, None)
    pairs = cv2.FlannBasedMatcher(dict(algorithm=1, trees=5), dict(checks=80)).knnMatch(d_new, d_old, k=2)
    good = [p[0] for p in pairs if len(p) == 2 and p[0].distance < .75 * p[1].distance]
    if len(good) < 50:
        sys.exit(f'{name}: bản vẽ mới không giống ảnh đang dùng ({len(good)} điểm chung). Kiểm tra lại file.')

    src = np.float32([k_new[g.queryIdx].pt for g in good]) / zoom
    dst = np.float32([k_old[g.trainIdx].pt for g in good]) * 2
    cv2.setRNGSeed(1)
    m, inliers = cv2.estimateAffinePartial2D(src, dst, ransacReprojThreshold=3)
    ok = inliers.ravel() > 0
    err = np.percentile(np.linalg.norm(src[ok] @ m[:, :2].T + m[:, 2] - dst[ok], axis=1), 95)
    print(f'{name}: căn theo {ok.sum()} điểm chung, 95% lệch dưới {err:.1f} px')
    if ok.sum() < 200 or err > MAX_ALIGN_ERROR:
        sys.exit(f'{name}: căn chưa đủ tin cậy, dừng lại.')
    return m


def render_into(page, m: np.ndarray, old: np.ndarray) -> np.ndarray:
    """Render trang mới vào đúng khung pixel của ảnh cũ, độ đậm nét gần với ảnh cũ."""
    zoom = float(np.hypot(*m[:, 0]))
    shift = np.float32(np.c_[m[:, :2] / zoom, m[:, 2]])
    h, w = old.shape

    # Bản in khổ lớn có nét mảnh hơn hẳn: thử vài độ dày tối thiểu trên một phần bản vẽ,
    # lấy độ dày có lượng mực gần ảnh cũ nhất
    x0, y0, x1, y1 = round(w * .35), round(h * .35), round(w * .65), round(h * .65)
    corner = ((np.array([x0, y0]) - m[:, 2]) / zoom, (np.array([x1, y1]) - m[:, 2]) / zoom)
    clip = fitz.Rect(*corner[0], *corner[1])
    target = (old[y0:y1, x0:x1] < 160).mean()

    def ink(width):
        fitz.TOOLS.set_graphics_min_line_width(width)
        pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), clip=clip, colorspace=fitz.csGRAY, alpha=False)
        return (np.frombuffer(pix.samples, np.uint8) < 160).mean()

    width = min((0, 1, 1.5, 2, 2.5, 3), key=lambda v: abs(ink(v) - target))
    fitz.TOOLS.set_graphics_min_line_width(width)
    img = cv2.warpAffine(render(page, zoom), shift, (w, h), borderValue=255)
    fitz.TOOLS.set_graphics_min_line_width(0)
    return img


def segments(page, m: np.ndarray, shape) -> np.ndarray:
    """Mọi đoạn nét của trang, theo pixel của ảnh cũ: x0, y0, x1, y1."""
    out = []
    for d in page.get_drawings():
        for item in d['items']:
            if item[0] == 'l':
                out.append((*item[1], *item[2]))
            elif item[0] == 'c':
                out.append((*item[1], *item[4]))
    s = np.array(out, float).reshape(-1, 4)
    s = np.c_[s[:, :2] @ m[:, :2].T + m[:, 2], s[:, 2:] @ m[:, :2].T + m[:, 2]]
    x, y = s[:, [0, 2]].mean(1), s[:, [1, 3]].mean(1)
    return s[(x > 0) & (x < shape[1]) & (y > 0) & (y < shape[0])]


def text_changes(old_page, new_page, m_new, old, new):
    """Chỗ có cụm nét ngắn vừa mất vừa thêm (cỡ một mã máy), tính theo pixel."""
    a = segments(old_page, align(old_page, old, 'Bản trước'), old.shape)
    b = segments(new_page, m_new, old.shape)

    def heat(p, q):
        tree = cKDTree(np.r_[q, q[:, [2, 3, 0, 1]]])
        s = p[tree.query(p, distance_upper_bound=3.2)[0] > 3.2]
        s = s[np.hypot(s[:, 0] - s[:, 2], s[:, 1] - s[:, 3]) < 60]
        h = np.zeros(old.shape, np.float32)
        np.add.at(h, (s[:, [1, 3]].mean(1).astype(int), s[:, [0, 2]].mean(1).astype(int)), 1)
        return h, cv2.boxFilter(h, -1, (61, 41), normalize=False)

    (gone, near_gone), (fresh, near_fresh) = heat(a, b), heat(b, a)
    changed = gone + fresh
    score = np.minimum(near_gone, near_fresh)
    found = []
    while True:
        _, v, _, (x, y) = cv2.minMaxLoc(score)
        if v < 8:
            return found
        score[max(0, y - 40):y + 40, max(0, x - 70):x + 70] = 0
        # đỉnh là cả một vùng bằng nhau: lấy trọng tâm các nét đã đổi quanh đó
        for _ in range(3):
            y0, x0 = max(0, y - 30), max(0, x - 45)
            yy, xx = np.nonzero(changed[y0:y + 31, x0:x + 46])
            if len(yy):
                y, x = y0 + int(round(yy.mean())), x0 + int(round(xx.mean()))
        # nét đứt, cung cửa in lại hơi khác cũng tạo đoạn mới: chỉ giữ chỗ nhìn khác thật
        y0, x0 = max(6, y - 25), max(6, x - 45)
        ink = [cv2.GaussianBlur((i < 190).astype(np.float32), (0, 0), 1) for i in (old, new)]
        part = ink[0][y0:y + 25, x0:x + 45]
        area = ink[1][y0 - 4:y + 29, x0 - 4:x + 49]
        if min(part.shape) < 20 or area.shape[0] < part.shape[0] or area.shape[1] < part.shape[1]:
            continue
        same = cv2.matchTemplate(area, part, cv2.TM_CCOEFF_NORMED).max()
        found.append((x, y, float(same)))


def soft(ink: np.ndarray) -> np.ndarray:
    half = cv2.resize(ink.astype(np.float32), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
    return cv2.GaussianBlur(half, (0, 0), 1.2)


def window_sum(img: np.ndarray, h: int, w: int) -> np.ndarray:
    s = cv2.integral(img)
    return s[h:, w:] - s[:-h, w:] - s[h:, :-w] + s[:-h, :-w]


def load_machines(folder: Path, key: str, floor_id: str) -> dict:
    """Dữ liệu máy của 1 xưởng: file "Xuất JSON" mới nhất trong thư mục, không có thì factoryX-f1.json."""
    for path in sorted(folder.glob('*.json'), key=lambda f: -f.stat().st_mtime):
        doc = json.loads(path.read_text(encoding='utf-8-sig'))
        image = doc.get('layout', {}).get('image') if isinstance(doc.get('layout'), dict) else None
        if not image or image.get('file') != f'{floor_id}.png':
            continue
        c = image['crop_pt']
        print(f'Fac {key}: dữ liệu máy lấy từ {path.name}')
        return dict(crop=[c['x'], c['y'], c['w'], c['h']], m={
            v['code']: dict(b=[[b['x'], b['y'], b['w'], b['h']] for b in v['locations']],
                            p=[b.get('p') for b in v['locations']])
            for v in doc['machines']
        })
    print(f'! Fac {key}: không có file "Xuất JSON" trong {folder}, dùng factory{key}-f1.json (có thể cũ hơn server)')
    return json.loads((folder / f'factory{key}-f1.json').read_text(encoding='utf-8'))


class Floor:
    def __init__(self, key: str, pdf: Path, data_dir: Path, images: Path, old_pdf: Path | None):
        self.key = key
        self.id = f'factory-{key.lower()}-f1'
        self.old = read_gray(images / f'{self.id}.png')
        self.data = load_machines(data_dir, key, self.id)
        page = fitz.open(pdf)[0]
        m = align(page, self.old, f'Fac {key}')
        self.new = render_into(page, m, self.old)
        self.strokes = cad_outline.draw_strokes(page, m, self.old.shape)
        self.texts = text_changes(fitz.open(old_pdf)[0], page, m, self.old, self.new) if old_pdf else []

        h, w = self.old.shape
        self.cx, self.cy, cw, ch = self.data['crop']
        # ảnh được kéo vừa khít vùng crop, giống cách trang Machine Locator hiển thị
        self.sx, self.sy = w / cw, h / ch

        kernel = np.ones((SLACK, SLACK), np.uint8)
        self.near_new = cv2.dilate((self.new < INK_ANY).astype(np.uint8), kernel)
        near_old = cv2.dilate((self.old < INK_ANY).astype(np.uint8), kernel)
        self.fresh = ((self.new < 170) & (near_old == 0)).astype(np.uint8)
        self.gone = ((self.old < INK_OLD) & (self.near_new == 0)).astype(np.uint8)
        self.soft_new = soft(self.new < INK_ANY)
        self.soft_old = soft(self.old < INK_ANY)

    def to_px(self, b):
        h, w = self.old.shape
        x0, y0 = (b[0] - self.cx) * self.sx, (b[1] - self.cy) * self.sy
        x1, y1 = x0 + b[2] * self.sx, y0 + b[3] * self.sy
        return max(0, round(x0)), max(0, round(y0)), min(w, round(x1)), min(h, round(y1))

    def to_pt(self, x, y):
        return x / self.sx + self.cx, y / self.sy + self.cy

    def rings_px(self, rings):
        return [(np.array(r) - [self.cx, self.cy]) * [self.sx, self.sy] for r in rings]

    def rings_pt(self, rings):
        return [np.round(np.array(r) / [self.sx, self.sy] + [self.cx, self.cy], 1).tolist() for r in rings]

    def frame(self, code, i):
        """Khung đang có trên server (list đa giác, pt)."""
        m = self.data['m'][code]
        polys = m.get('p') or []
        return (polys[i] if i < len(polys) else None) or [rect_ring(m['b'][i])]

    def lost_boxes(self):
        for code, m in self.data['m'].items():
            for i, b in enumerate(m['b']):
                x0, y0, x1, y1 = self.to_px(b)
                ink = self.old[y0:y1, x0:x1] < INK_OLD
                if ink.sum() < 50:
                    continue
                kept = (ink & (self.near_new[y0:y1, x0:x1] > 0)).sum() / ink.sum()
                if kept < KEEP:
                    yield dict(floor=self, code=code, index=i, box=b, px=(x0, y0, x1, y1), kept=float(kept))

    def refine(self, ink, turns, x, y):
        """So lại ở độ phân giải đầy đủ: máy cùng loại chỉ khác nhau ở chữ mã máy."""
        h, w = ink.shape
        x0, y0 = max(0, x - 5), max(0, y - 5)
        area = (self.new[y0:y + h + 6, x0:x + w + 6] < INK_ANY).astype(np.float32)
        if area.shape[0] < h or area.shape[1] < w:
            return 0.0, turns, x, y, w, h
        blur = [cv2.GaussianBlur(np.ascontiguousarray(i), (0, 0), 1.2) for i in (area, ink)]
        _, score, _, (dx, dy) = cv2.minMaxLoc(cv2.matchTemplate(blur[0], blur[1], cv2.TM_CCOEFF_NORMED))
        return float(score), turns, x0 + dx, y0 + dy, w, h

    def find(self, item):
        """Các chỗ có thể là máy này trên bản mới của xưởng này: (điểm, số lần xoay 90°, x, y, w, h)."""
        src = item['floor']
        x0, y0, x1, y1 = item['px']
        ink = (src.old[y0:y1, x0:x1] < INK_ANY).astype(np.float32)
        # xưởng khác tỷ lệ pt -> px khác nhau: quy về cùng tỷ lệ mét
        scale = METRE_PER_PX[src.key] / METRE_PER_PX[self.key]
        if abs(scale - 1) > .002:
            ink = cv2.resize(ink, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

        for turns in range(4):
            t = soft(np.rot90(ink, turns))
            h, w = t.shape
            if h < 8 or w < 8 or h >= self.soft_new.shape[0] or w >= self.soft_new.shape[1]:
                continue
            q = cv2.matchTemplate(self.soft_new, t, cv2.TM_CCOEFF_NORMED)
            q[window_sum(self.soft_new, h, w) < .5 * t.sum()] = -1
            q[q < cv2.matchTemplate(self.soft_old, t, cv2.TM_CCOEFF_NORMED) + BETTER] = -1
            for _ in range(6):
                _, score, _, (px, py) = cv2.minMaxLoc(q)
                if score < MATCH:
                    break
                yield self.refine(np.rot90(ink, turns), turns, px * 2, py * 2)
                q[max(0, py - h // 2):py + h // 2, max(0, px - w // 2):px + w // 2] = -1


# cạnh nhỏ nhất của ô vuông đen được coi là cột; Fac B: ô vuông đen là chi tiết của máy
COLUMN_MIN = {'A': 19, 'B': None, 'C': 22}

# mét trên 1 pixel, đo theo kích thước ghi trên bản vẽ (giống dữ liệu tab 3D)
METRE_PER_PX = {'A': .0181, 'B': .01735, 'C': .018557}


def overlap(a, b) -> float:
    w = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])
    h = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
    return max(0, w) * max(0, h) / min(a[2] * a[3], b[2] * b[3])


def assign(floors, lost):
    """Ghép từ cặp khớp nhất trở xuống; mỗi chỗ trên bản mới chỉ nhận một máy."""
    jobs = [(n, f) for n in range(len(lost)) for f in floors]
    with ThreadPoolExecutor(4) as pool:
        hits = pool.map(lambda job: list(job[1].find(lost[job[0]])), jobs)
        pairs = [(*hit, n, f) for (n, f), found in zip(jobs, hits) for hit in found]
    used = []
    for score, turns, x, y, w, h, n, f in sorted(pairs, key=lambda p: -p[0]):
        item = lost[n]
        if score < MATCH:
            break
        if 'to' in item or any(g is f and overlap((x, y, w, h), r) > .4 for g, r in used):
            continue
        used.append((f, (x, y, w, h)))
        item['to'] = dict(floor=f, score=score, turns=turns, rect=(x, y, w, h))


def turn_point(p, turns):
    """np.rot90: xoay ngược chiều kim đồng hồ (trục y hướng xuống)."""
    x, y = p
    return [(x, y), (y, -x), (-x, -y), (-y, x)][turns]


def move_geometry(item):
    """Khung + đường bao CAD của máy sau khi dời, theo pt của xưởng đích."""
    src, to = item['floor'], item['to']
    dst = to['floor']
    x0, y0, x1, y1 = item['px']
    ox, oy = (x0 + x1) / 2, (y0 + y1) / 2
    tx, ty, tw, th = to['rect']
    nx, ny = tx + tw / 2, ty + th / 2
    scale = METRE_PER_PX[src.key] / METRE_PER_PX[dst.key]

    def go(pt):
        px, py = (pt[0] - src.cx) * src.sx, (pt[1] - src.cy) * src.sy
        dx, dy = turn_point((px - ox, py - oy), to['turns'])
        return dst.to_pt(nx + dx * scale, ny + dy * scale)

    b = item['box']
    (ax, ay), (bx, by) = go((b[0], b[1])), go((b[0] + b[2], b[1] + b[3]))
    box = [round(v, 1) for v in (min(ax, bx), min(ay, by), abs(bx - ax), abs(by - ay))]
    polys = (src.data['m'][item['code']].get('p') or [])
    poly = polys[item['index']] if item['index'] < len(polys) else None
    return box, [[[round(v, 1) for v in go(p)] for p in ring] for ring in poly] if poly else None


def new_regions(floor: Floor, taken):
    """Cụm nét mới chưa giải thích được bằng máy đã dời: máy mới hoặc đổi hình -> người dùng xem."""
    ink = floor.fresh.copy()
    for x, y, w, h in taken:
        m = 25
        ink[max(0, y - m):y + h + m, max(0, x - m):x + w + m] = 0
    blobs = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, np.ones((75, 75), np.uint8))
    _, _, stats, _ = cv2.connectedComponentsWithStats(blobs)
    height, width = ink.shape
    for x, y, w, h, _ in stats[1:]:
        # nét lẻ, hoặc phần ngoài nhà bị cắt ở mép ảnh
        edge = x < 5 or y < 5 or x + w > width - 5 or y + h > height - 5
        if not edge and min(w, h) > 45 and ink[y:y + h, x:x + w].sum() > 600:
            yield int(x), int(y), int(w), int(h)


def relabelled(floor, lost, taken):
    """Máy đứng yên nhưng chữ mã bên cạnh đã khác: script không đọc được chữ, người dùng gõ mã mới."""
    busy = [i['px'] for i in lost if i['floor'] is floor]
    busy += [(x, y, x + w, y + h) for x, y, w, h in taken]
    moved = {(i['code'], i['index']) for i in lost if i['floor'] is floor}
    seen = set()

    def gap(r, x, y):
        return float(np.hypot(max(0, r[0] - x, x - r[2]), max(0, r[1] - y, y - r[3])))

    def far(r, x, y):
        # mã ghi phía trên hoặc trong máy: giữa hai máy xếp dọc thì là mã của máy dưới
        return gap(r, x, y) + (10 if r[3] <= y else 0)

    for x, y, same in floor.texts:
        if same > SAME_TEXT or any(gap(r, x, y) < 40 for r in busy):
            continue
        near = min((far(floor.to_px(b), x, y), code, i, b)
                   for code, m in floor.data['m'].items() for i, b in enumerate(m['b']) if (code, i) not in moved)
        if near[0] < 50 and near[1:3] not in seen:
            seen.add(near[1:3])
            yield dict(type='label', code=near[1], index=near[2], from_=near[3], label='', score=round(same, 2))


def build(floors, lost):
    out = {f.id: [] for f in floors}
    notes = []
    for item in lost:
        src, to = item['floor'], item.get('to')
        base = dict(code=item['code'], index=item['index'], from_=item['box'])
        if not to:
            out[src.id].append({**base, 'type': 'remove'})
            continue
        box, poly = move_geometry(item)
        dst = to['floor']
        extra = dict(to=box, sure=to['score'] >= SURE, score=round(to['score'], 2), **({'p': poly} if poly else {}))
        if dst is src:
            out[src.id].append({**base, 'type': 'move', 'turns': to['turns'], **extra})
        else:
            out[src.id].append({**base, 'type': 'remove', 'other': dst.id, 'sure': extra['sure']})
            out[dst.id].append({'type': 'add', 'code': item['code'], 'other': src.id, **extra})
    for f in floors:
        taken = [i['to']['rect'] for i in lost if 'to' in i and i['to']['floor'] is f]
        regions = list(new_regions(f, taken))
        out[f.id] += relabelled(f, lost, taken + regions)
        for x, y, w, h in regions:
            (ax, ay), (bx, by) = f.to_pt(x, y), f.to_pt(x + w, y + h)
            out[f.id].append(dict(type='look', to=[round(v, 1) for v in (ax, ay, bx - ax, by - ay)]))
            notes.append((f, (x, y, w, h)))
    return out, notes


def outlines(floor, rows, redraw):
    """Thêm viền theo nét CAD vào các dòng của xưởng; trả về (dòng, viền của mọi máy sau khi áp dụng)."""
    at = {(r['code'], r['index']): r for r in rows if r['type'] in ('move', 'label', 'remove')}
    items = []  # (dòng hoặc None, mã, khung, đa giác theo pt)
    for code, m in floor.data['m'].items():
        for i, b in enumerate(m['b']):
            row = at.get((code, i))
            if row is None or row['type'] == 'label':
                items.append((row, code, b, floor.frame(code, i)))
            elif row['type'] == 'move':
                items.append((row, code, row['to'], row.get('p') or [rect_ring(row['to'])]))
    items += [(r, r.get('code', ''), r['to'], r.get('p') or [rect_ring(r['to'])]) for r in rows if r['type'] in ('add', 'look')]

    seeds = [floor.rings_px(rings) for *_, rings in items]
    after = []
    for (row, code, box, rings), seed, found in zip(
            items, seeds, cad_outline.trace(floor.strokes, floor.new, COLUMN_MIN[floor.key], seeds)):
        kind = row['type'] if row else 'keep'
        # máy đang có: hình gần như cũ thì giữ viền đang dùng, kể cả viền chỉnh tay
        limit = 0 if found is None else 1 if kind == 'look' else SAME_OUTLINE if redraw or kind in ('move', 'add') else 0
        if limit and (limit == 1 or cad_outline.similarity(seed, found) < limit):
            rings = floor.rings_pt(found)
            if row is None:
                rows.append(dict(type='outline', code=code, to=box, outline=rings))
            else:
                row['outline'] = rings
                if kind == 'look':
                    row['to'] = bounds(rings)
        after.append(rings)
    return rows, after


def outline_image(floor, after, path):
    img = cv2.cvtColor(255 - (255 - floor.new) // 2, cv2.COLOR_GRAY2BGR)
    for rings in after:
        cv2.polylines(img, [np.int32(np.round(r)) for r in floor.rings_px(rings)], True, (40, 140, 0), 4, cv2.LINE_AA)
    write_png(path, cv2.resize(img, None, fx=.6, fy=.6, interpolation=cv2.INTER_AREA))


def sheet(floor, lost, notes, path):
    rows = [(i['code'], i['floor'], i['px'], i.get('to')) for i in lost
            if i['floor'] is floor or ('to' in i and i['to']['floor'] is floor)]
    size, cols = 300, 3
    cells = [*rows, *[('?', floor, (x, y, x + w, y + h), None) for f, (x, y, w, h) in notes if f is floor]]
    img = np.full((max(1, len(cells)) * (size + 24), size * cols), 255, np.uint8)

    def put(src, box, r, c):
        m = 30
        x0, y0, x1, y1 = box
        part = src[max(0, y0 - m):y1 + m, max(0, x0 - m):x1 + m]
        z = (size - 8) / max(part.shape)
        part = cv2.resize(part, None, fx=z, fy=z, interpolation=cv2.INTER_AREA if z < 1 else cv2.INTER_CUBIC)
        y, x = r * (size + 24) + 22, c * size + 2
        img[y:y + part.shape[0], x:x + part.shape[1]] = part

    for r, (code, src, px, to) in enumerate(cells):
        put(src.old, px, r, 0)
        put(src.new, px, r, 1)
        label = f'{code} {src.id}: cu | moi cung cho'
        if to:
            x, y, w, h = to['rect']
            put(to['floor'].new, (x, y, x + w, y + h), r, 2)
            label += f" | tim thay o {to['floor'].id} ({to['score']:.2f}, xoay {to['turns'] * 90})"
        cv2.putText(img, label, (4, r * (size + 24) + 16), 0, .5, 0, 1)
        cv2.line(img, (0, r * (size + 24)), (size * cols, r * (size + 24)), 150, 1)
    write_png(path, img)


def diff_image(floor, path):
    faded = 255 - (255 - cv2.cvtColor(floor.old, cv2.COLOR_GRAY2BGR)) // 4
    k = np.ones((7, 7), np.uint8)
    faded[cv2.dilate(floor.gone, k) > 0] = (0, 0, 220)
    faded[cv2.dilate(floor.fresh, k) > 0] = (200, 90, 0)
    write_png(path, cv2.resize(faded, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))


def workers(wanted: int) -> int:
    """Số tiến trình chạy cùng lúc theo bộ nhớ còn trống, để không làm treo máy đang mở nhiều ứng dụng."""
    if sys.platform != 'win32':
        return wanted

    class Status(ctypes.Structure):
        _fields_ = [('size', ctypes.c_ulong), ('load', ctypes.c_ulong)] + [
            (n, ctypes.c_ulonglong) for n in ('phys', 'free_phys', 'page', 'free_page', 'virt', 'free_virt', 'ext')]

    status = Status(size=ctypes.sizeof(Status))
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status))
    fit = int(min(status.free_page, status.free_phys * 2) / 2 ** 30 / GB_PER_FLOOR)
    if fit < wanted:
        print(f'! Bộ nhớ trống ít, chạy {max(1, fit)} xưởng một lúc (chậm hơn). Đóng bớt ứng dụng để chạy nhanh hơn.')
    return max(1, min(wanted, fit))


def init_process():
    # console Windows mặc định cp1252, không in được tiếng Việt
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding='utf-8')
    cv2.setNumThreads(2)


def main():
    init_process()

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--pdf', required=True, action='append', metavar='A=file.pdf')
    ap.add_argument('--old-pdf', action='append', default=[], metavar='A=file.pdf')
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--data', type=Path, default=ROOT / 'src/data/machineLocator')
    ap.add_argument('--images', type=Path, default=IMAGES)
    ap.add_argument('--apply-images', action='store_true')
    ap.add_argument('--redraw-outlines', action='store_true')
    args = ap.parse_args()

    old_pdfs = {}
    for arg in args.old_pdf:
        key, _, pdf = arg.partition('=')
        if not Path(pdf).is_file():
            sys.exit(f'--old-pdf {arg}: không thấy file')
        old_pdfs[key.strip().upper()] = Path(pdf)

    jobs = []
    for arg in args.pdf:
        key, _, pdf = arg.partition('=')
        key = key.strip().upper()
        if key not in METRE_PER_PX or not Path(pdf).is_file():
            sys.exit(f'--pdf {arg}: cần dạng A=<file.pdf> và file phải có thật')
        jobs.append((key, Path(pdf), args.data, args.images, old_pdfs.get(key)))

    with ProcessPoolExecutor(workers(len(jobs)), initializer=init_process) as pool:
        floors = list(pool.map(Floor, *zip(*jobs)))

    lost = [item for f in floors for item in f.lost_boxes()]
    assign(floors, lost)
    changes, notes = build(floors, lost)
    with ProcessPoolExecutor(workers(len(floors)), initializer=init_process) as pool:
        traced = list(pool.map(outlines, floors, [changes[f.id] for f in floors], [args.redraw_outlines] * len(floors)))

    args.out.mkdir(parents=True, exist_ok=True)
    for f, (rows, after) in zip(floors, traced):
        write_png(args.out / f'{f.id}.png', f.new)
        outline_image(f, after, args.out / f'outline-{f.key}.png')
        sheet(f, lost, notes, args.out / f'review-{f.key}.png')
        diff_image(f, args.out / f'diff-{f.key}.png')
        changes[f.id] = rows
        total = sum(len(m['b']) for m in f.data['m'].values())
        print(f'\n{f.id}: {total} khung, {total - sum(1 for i in lost if i["floor"] is f)} giữ nguyên')
        for r in rows:
            if r['type'] == 'outline':
                continue
            extra = ' '.join(str(v) for v in (r.get('score', ''), r.get('other', ''), f"xoay {r['turns'] * 90}" if r.get('turns') else '') if v)
            print(f"  {r['type']:6} {r.get('code', '?'):8} {r.get('from_', '')} -> {r.get('to', '')} {extra}{' + viền' if 'outline' in r else ''}")
        redrawn = sum(r['type'] == 'outline' for r in rows)
        if redrawn:
            print(f'  vẽ lại viền: {redrawn} máy')

    doc = dict(kind='machine-locator/layout-update', version=1,
               floors={f.id: dict(changes=[{('from' if a == 'from_' else a): v for a, v in r.items()}
                                           for r in changes[f.id]],
                                  checked=list(f.data['m'])) for f in floors})
    (args.out / 'layout-update.json').write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding='utf-8')

    if args.apply_images:
        for f in floors:
            shutil.copyfile(args.out / f'{f.id}.png', IMAGES / f'{f.id}.png')
        # đổi ?v= của ảnh để trình duyệt không giữ ảnh cũ
        rev = ROOT / 'src/data/machineLocator/imageRev.json'
        rev.write_text(f'{{ "rev": "{datetime.now():%Y%m%d%H%M}" }}\n', encoding='utf-8')
        print(f'\nĐã chép ảnh nền mới vào {IMAGES}')
    print(f'\nKết quả: {args.out}')


if __name__ == '__main__':
    main()
