#!/bin/sh
# Starts Fleetwarden if needed, then opens it signed in.
cd "$(dirname "$0")" || exit 1
DATA="${OPS_HOME:-$HOME/.fleetwarden}/data"; mkdir -p "$DATA"
PID=$(cat "$DATA/pid" 2>/dev/null)
if [ -n "$PID" ] && ps -p "$PID" -o command= 2>/dev/null | grep -q 'server.mjs'; then kill -USR1 "$PID"; else nohup npm -s start > "$DATA/server.log" 2>&1 & fi
