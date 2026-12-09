#!/bin/bash
# name id in dur
S=/tmp/claude-0/s/546010440188/scratchpad/sf_stock_dl; O=/tmp/claude-0/s/546010440188/scratchpad/sf/broll
while read n id in d; do
  [ -z "$n" ] && continue
  ffmpeg -nostdin -v error -y -ss $in -i $S/$id.mp4 -t $d -an -vf "scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,fps=25,setsar=1,format=yuv420p" -c:v libx264 -preset medium -crf 16 -g 6 -keyint_min 6 -movflags +faststart $O/$n.mp4 && echo "$n ok"
done <<LIST
drum 8756698 3.0 1.6
hotel 29532420 0.3 1.5
hospital 9472826 2.0 1.4
clothing 7669194 2.0 1.6
washed 8756952 4.0 0.9
dried 8756892 4.0 0.8
pressed 36302139 5.0 1.4
ironer 38665079 2.0 2.0
water 9667860 5.0 3.1
india 8756816 3.0 2.7
process 8756713 4.0 5.0
LIST
