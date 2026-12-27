#!/bin/sh
# tools/sheet.sh out name name ... : tile shots/<name>.jpg two across into shots/<out>.jpg
cd "$(dirname "$0")/../shots" || exit 1; out=$1; shift; n=$#; f=""; l=""; i=0; for s in "$@"; do set -- "$@"; f="$f[$i]scale=960:540[v$i];"; l="$l[v$i]"; y=$((i/2*540)); x=$((i%2*960)); p="${p:+$p|}${x}_$y"; a="$a -i $s.jpg"; i=$((i+1)); done
ffmpeg -loglevel error -y $a -filter_complex "$f${l}xstack=inputs=$n:layout=$p:fill=black" -q:v 3 "$out.jpg"
