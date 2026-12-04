#!/bin/bash
# usage: tools/shot.sh '#/l/1.1' out.png [width] [height]
google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --virtual-time-budget=3000 --window-size=${3:-1000},${4:-1400} --screenshot=$2 "http://localhost:4173/$1" >/dev/null 2>&1
