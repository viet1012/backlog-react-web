import type { Project } from './types'

// Kịch bản Blender 4.2+: nhập file GLB cùng thư mục, chia nhóm, đặt ánh sáng và máy quay.
// Chữ trong kịch bản không dấu vì cửa sổ Scripting của Blender trên Windows hay lỗi phông.
const SCRIPT = `# Kich ban Blender 4.2+: nhap mat bang, chia nhom, dat anh sang va may quay
import bpy, os, math
from mathutils import Vector
TEN = "__FILE__"; W, H = __W__, __H__
thu = [os.path.dirname(bpy.path.abspath(t.filepath)) for t in bpy.data.texts if t.filepath] + [os.path.dirname(bpy.data.filepath), os.getcwd(), os.path.join(os.path.expanduser("~"), "Downloads"), os.path.join(os.path.expanduser("~"), "Desktop")]
duong = next((os.path.join(d, TEN) for d in thu if d and os.path.exists(os.path.join(d, TEN))), None)
if not duong: raise FileNotFoundError("Khong thay " + TEN + ". Hay de file GLB cung thu muc voi kich ban nay.")
cu = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=duong); moi = [o for o in bpy.data.objects if o not in cu]
goc = next(o for o in moi if o.parent is None); nha = bpy.data.collections.new(goc.name); bpy.context.scene.collection.children.link(nha)
bpy.context.view_layer.update()
for nhom in list(goc.children):
    c = bpy.data.collections.new(nhom.name); nha.children.link(c)
    for o in list(nhom.children):
        m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m
        for x in list(o.users_collection): x.objects.unlink(o)
        c.objects.link(o)
    bpy.data.objects.remove(nhom)
bpy.data.objects.remove(goc)
nha.asset_mark()
S = bpy.context.scene; S.unit_settings.system = "METRIC"; phu = bpy.data.collections.new("May_Anh_Anh_Sang"); S.collection.children.link(phu)
def them(n, d): o = bpy.data.objects.new(n, d); phu.objects.link(o); return o
R = max(W, H * 1.2)
def cam(n, vt, dich, ong, ortho=None):
    c = bpy.data.cameras.new(n); c.lens = ong; c.clip_end = 2000; o = them(n, c); o.location = vt; o.rotation_euler = (Vector(dich) - Vector(vt)).to_track_quat("-Z", "Y").to_euler()
    if ortho: c.type = "ORTHO"; c.ortho_scale = ortho
    return o
S.camera = cam("Cam_1_Toan_Canh", (-R * .77, -R * 1.12, R * .98), (0, -R * .03, 0), 48)
cam("Cam_2_Mat_Bang", (0, 0, 120), (0, 0, 0), 50, max(W, H * 1.78) * 1.12)
cam("Cam_3_Goc_Doi_Dien", (R * .8, R * .95, R * .8), (0, 0, 0), 48)
mt = bpy.data.lights.new("Mat_Troi", "SUN"); mt.energy = 4.3; mt.angle = math.radians(4); mt.color = (1, .95, .87); them("Mat_Troi", mt).rotation_euler = (math.radians(42), math.radians(-8), math.radians(-52))
bpy.ops.mesh.primitive_plane_add(size=1600, location=(0, 0, -.29)); d = bpy.context.object; d.name = "Mat_Dat"
for x in list(d.users_collection): x.objects.unlink(d)
phu.objects.link(d); v = bpy.data.materials.new("Nen_Ngoai"); v.use_nodes = True; v.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.485, .533, .552, 1); v.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .95; d.data.materials.append(v)
w = S.world or bpy.data.worlds.new("Bau_Troi"); S.world = w; w.use_nodes = True; b = w.node_tree.nodes.get("Background"); b.inputs[0].default_value = (.70, .80, .93, 1); b.inputs[1].default_value = .42
S.render.engine = "CYCLES"; S.cycles.samples = 64; S.cycles.use_denoising = True; S.render.resolution_x = 1920; S.render.resolution_y = 1080; S.view_settings.view_transform = "AgX"; S.view_settings.look = "AgX - Medium High Contrast"
print("Xong:", len(moi), "vat the. Bam F12 de ket xuat.")
`

export const blenderScript = (glbFileName: string, p: Pick<Project, 'w' | 'h'>) => SCRIPT
  .replaceAll('__FILE__', glbFileName)
  .replaceAll('__W__', p.w.toFixed(2))
  .replaceAll('__H__', p.h.toFixed(2))
