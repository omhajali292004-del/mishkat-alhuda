"""استخراج حركات Mixamo (FBX بلا جلد) إلى JSON خفيف يُعاد توجيهه داخل التطبيق إلى هيكل person.glb.
لكل عظمة مطلوبة: الدوران العالمي في وضع الراحة وفي كل إطار (بإطار three.js: y للأعلى)، وارتفاع الوركين.
الاستخدام: python3 extract_mixamo.py out.json name1=file1.fbx name2=file2.fbx ...
"""
import json
import sys

import bpy  # noqa
from mathutils import Matrix, Quaternion

BONES = {'hips': 'Hips', 'spine': 'Spine2', 'neck': 'Head', 'armL': 'LeftArm', 'armR': 'RightArm', 'foreL': 'LeftForeArm',
         'foreR': 'RightForeArm', 'thighL': 'LeftUpLeg', 'thighR': 'RightUpLeg', 'shinL': 'LeftLeg', 'shinR': 'RightLeg',
         'footL': 'LeftFoot', 'footR': 'RightFoot'}
# Blender (z للأعلى) ← three.js (y للأعلى): (x, y, z) → (x, z, -y)
CONV = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))).to_quaternion()


def q3(q):
    r = CONV @ q @ CONV.inverted()
    return [round(r.x, 4), round(r.y, 4), round(r.z, 4), round(r.w, 4)]


def rot(m):
    """دوران نقي (المصفوفة فيها تحجيم 0.01 من وحدات Mixamo بالسنتيمتر)"""
    return m.to_3x3().normalized().to_quaternion()


def extract(path):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    names = {k: next(b.name for b in arm.data.bones if b.name.split(':')[-1] == v) for k, v in BONES.items()}
    act = arm.animation_data.action
    f0, f1 = [int(x) for x in act.frame_range]
    sc = bpy.context.scene
    sc.frame_set(f0)
    bpy.context.view_layer.update()   # matrix_world لا يُحدَّث قبل تقييم المشهد
    W = arm.matrix_world.copy()
    rest = {k: q3(rot(W @ arm.data.bones[n].matrix_local)) for k, n in names.items()}
    hips_rest = (W @ arm.data.bones[names['hips']].matrix_local).to_translation()
    frames, hy = {k: [] for k in names}, []
    for f in range(f0, f1 + 1):
        sc.frame_set(f)
        for k, n in names.items():
            frames[k] += q3(rot(W @ arm.pose.bones[n].matrix))
        hy.append(round((W @ arm.pose.bones[names['hips']].matrix).to_translation().z - hips_rest.z, 4))
    return {'fps': sc.render.fps, 'n': f1 - f0 + 1, 'rest': rest, 'q': frames, 'hy': hy, 'height': round(hips_rest.z, 3)}


if __name__ == '__main__':
    out = sys.argv[1]
    res = {}
    for a in sys.argv[2:]:
        name, path = a.split('=', 1)
        res[name] = extract(path)
        print(name, res[name]['n'], 'frames', res[name]['fps'], 'fps', 'hips', res[name]['height'])
    json.dump(res, open(out, 'w'), separators=(',', ':'))
