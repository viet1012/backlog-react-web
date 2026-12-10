"""Chuyen slide PNG (xuat tu PowerPoint) sang WebP cho trang PC Training.

Dung: python convert_slides.py <thu_muc_png> <thu_muc_dich> <so_slide,so_slide,...>
Moi slide tao 2 file: slide-NN.webp (1280px) va slide-NN-thumb.webp (400px).
Goi tu export-slides.ps1, khong can chay rieng.
"""
import os
import sys

from PIL import Image

SIZES = ((1280, '', 80), (400, '-thumb', 72))  # (rong, hau to, chat luong)


def main() -> int:
    if len(sys.argv) != 4:
        print(__doc__)
        return 2

    src, dst, slide_list = sys.argv[1], sys.argv[2], sys.argv[3]
    slides = sorted({int(s) for s in slide_list.split(',') if s.strip()})
    os.makedirs(dst, exist_ok=True)

    total = 0
    for n in slides:
        png = os.path.join(src, f'slide-{n:02d}.png')
        if not os.path.exists(png):
            print(f'  ! thieu {png}')
            return 1
        with Image.open(png) as im:
            im = im.convert('RGB')
            for width, suffix, quality in SIZES:
                out = os.path.join(dst, f'slide-{n:02d}{suffix}.webp')
                im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(out, 'WEBP', quality=quality, method=6)
                total += os.path.getsize(out)

    # File cu khong con trong pcSlideImages.ts -> xoa de khong lech
    keep = {f'slide-{n:02d}{suffix}.webp' for n in slides for _, suffix, _ in SIZES}
    removed = [f for f in os.listdir(dst) if f.startswith('slide-') and f.endswith('.webp') and f not in keep]
    for f in removed:
        os.remove(os.path.join(dst, f))

    print(f'  {len(slides)} slide -> {len(keep)} file, {total // 1024} KB' + (f', xoa {len(removed)} file cu' if removed else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
