#!/bin/bash
cd /tmp/claude-0/s/546010440188/scratchpad
for L in ta hi ml kn te; do
  if [ "$L" = ta ]; then cp lang/ta_test.mp4 lang/ta_ls.mp4; else REF_LAST=0 python3 lang/lipsync2.py w2l models/wav2lip_gan.pth lang/${L}_talk.wav lang/${L}_ls.mp4 sf_as/assets/media/talk.mp4 > lang/ls_$L.log 2>&1; fi
  python3 gfp/restore.py lang/${L}_ls.mp4 lang/${L}_talk.wav lang/${L}_final_talk.mp4 > lang/rs_$L.log 2>&1
  echo "$L done $(date +%T)" >> lang/progress.txt
done
