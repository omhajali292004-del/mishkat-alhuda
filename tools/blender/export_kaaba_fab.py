"""الكعبة من مجسم «Masjid al-Haram» لـ Mostafa 1001 على Fab (CC BY 4.0) — تُقص وتُحجَّم إلى إطار المشهد."""
import bpy, math, os, sys
from mathutils import Vector, Matrix
sys.path.insert(0, '/home/claude/-mishkat-alhuda/tools/blender')
bpy.ops.wm.open_mainfile(filepath='/home/claude/fab/kaaba_imp.blend')
C = Vector((-0.5, -23.3))
keep = []
for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    cx = sum(p.x for p in bb) / 8; cy = sum(p.y for p in bb) / 8; mz = min(p.z for p in bb)
    if (Vector((cx, cy)) - C).length < 4.2 and mz < 4 and o.name != 'Cube.049' and len(o.data.polygons):
        keep.append(o)
z0 = min(min((o.matrix_world @ Vector(c)).z for c in o.bound_box) for o in keep)
S = 6.0
T = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(S, 4) @ Matrix.Translation(Vector((-C.x, -C.y, -z0)))
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o, do_unlink=True)
for o in keep:
    o.parent = None
    o.matrix_world = T @ o.matrix_world
# الرخام: نسيج رخام أبيض نظيف بدل الصور المنخفضة الدقة (يُستعمل نسيج صحن المطاف)
TEX = '/home/claude/-mishkat-alhuda/tools/blender/tex'
marble = bpy.data.materials.new('KaabaMarble'); marble.use_nodes = True
nt = marble.node_tree; b = nt.nodes['Principled BSDF']
im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(TEX, 'court_marble_c.jpg'))
nt.links.new(im.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .2
for o in keep:
    if o.name == 'Cube.040': continue   # جدران الكعبة الحجرية تبقى بحجرها
    for i, m in enumerate(o.data.materials):
        if m and m.name in ('white granite', 'Material.027'):
            o.data.materials[i] = marble
    # إعادة إسقاط UV للأجزاء الرخامية بمقياس 1/2.4 م
bpy.context.view_layer.update()
# أي صورة EXR أو غير موجودة: تُفصل عن العقد حتى لا تفشل عملية التصدير
for m in bpy.data.materials:
    if not (m and m.node_tree): continue
    for n in list(m.node_tree.nodes):
        if n.type == 'TEX_IMAGE' and (not n.image or n.image.size[0] == 0 or n.image.filepath.lower().endswith('.exr')):
            m.node_tree.nodes.remove(n)
for o in keep: o.select_set(True)
names = {o.name for o in keep}
print('keep', sorted(names))
for o in keep:
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    if o.name in ('Cube.044', 'Circle.001', 'Cube.045', 'Cube.050'):
        print(o.name, [round(min(p[i] for p in bb), 2) for i in range(3)], [round(max(p[i] for p in bb), 2) for i in range(3)])
bpy.ops.export_scene.gltf(filepath='/home/claude/fab/kaaba_fab_raw.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=88)
