#!/bin/bash
S=/tmp/claude-0/s/546010440188/scratchpad; R=/home/user/starfish-voice/projects/starfish-after-sales/render
declare -A N=([ta]=tamil [hi]=hindi [ml]=malayalam [kn]=kannada [te]=telugu)
for L in ta hi ml kn te; do
  while [ ! -f $S/lang/${L}_final_talk.mp4 ] || ! grep -q "^$L done" $S/lang/progress.txt 2>/dev/null; do sleep 30; done
  rm -f $S/sf_as_$L/assets/media/talk.mp4; cp $S/lang/${L}_final_talk.mp4 $S/sf_as_$L/assets/media/talk.mp4
  cd $S/sf_as_$L && npx --yes hyperframes@0.10.25 render --sdr -o out_1080.mp4 > render.log 2>&1
  ffmpeg -v error -y -i out_1080.mp4 -vf "scale=720:1280:flags=lanczos" -c:v libx264 -crf 20 -preset slow -pix_fmt yuv420p -af loudnorm=I=-14:TP=-1:LRA=11 -c:a aac -b:a 192k -ar 44100 -movflags +faststart $R/starfish_after_sales_${N[$L]}_720p.mp4
  echo "$L rendered $(date +%T)" >> $S/lang/progress.txt
done
