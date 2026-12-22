#!/bin/sh
# ضغط المجسمات بعد التصدير من Blender: Draco للهندسة وتقليص الأنسجة
# الاستخدام: sh tools/blender/compress.sh   (يتطلب: npm i -g @gltf-transform/cli)
set -e
GT=${GLTF_TRANSFORM:-gltf-transform}
cd "$(dirname "$0")/../../assets/models"
for f in raw/*.glb; do
  n=$(basename "$f")
  $GT resize "$f" /tmp/_r.glb --width 1024 --height 1024
  $GT draco /tmp/_r.glb "$n" --method edgebreaker --quantize-position 14 --quantize-normal 10 --quantize-texcoord 12
  echo "$n: $(du -k "$n" | cut -f1) KB"
done
