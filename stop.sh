#!/bin/sh
PID=$(cat "${OPS_HOME:-$HOME/.fleetwarden}/data/pid" 2>/dev/null) && ps -p "$PID" -o command= | grep -q server.mjs && kill "$PID" && echo stopped
