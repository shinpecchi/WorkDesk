#!/bin/sh
# 仮の画面を作り、その中でWorkdeskを動かして、ブラウザから見られるようにする
set -e
export DISPLAY=:99

rm -f /tmp/.X99-lock
Xvfb :99 -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 &
until [ -S /tmp/.X11-unix/X99 ]; do sleep 0.2; done

openbox >/dev/null 2>&1 &
x11vnc -display :99 -forever -shared -nopw -localhost -quiet >/dev/null 2>&1 &
websockify --web /usr/share/novnc 6080 localhost:5900 >/dev/null 2>&1 &

echo 'ブラウザで開く: http://localhost:6080/vnc.html?autoconnect=1&resize=scale'
exec npm run dev -- --noSandbox -- --disable-gpu
