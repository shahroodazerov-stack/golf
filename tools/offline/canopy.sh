set -e
for sun in -105 -170 -25; do
 for angle in 0 135 245; do
  for tree in tree_small_02 island_tree_01 jacaranda_tree; do
    stem=${tree}_${angle}_${sun}
    nice -n 12 blender -b -t 2 -P render_tree.py -- "$tree" "$angle" "$sun" 1024 48 > canopy/"$stem".log 2>&1
    magick canopy/"$stem".png -resize 768x768 -quality 83 ../golf/public/assets/"$stem".webp
    date -u; echo "$stem"
  done
 done
done
