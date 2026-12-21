#!/usr/bin/env bash
# web-cut.sh — print the pastable web cut of the Edinburgh Protocol on stdout.
#
# Usage: just web-cut | pbcopy        # macOS
#        just web-cut | xclip -sel c  # X11
#        just web-cut | wl-copy       # Wayland
#
# The artifact is the region between its own title line and the next `##`
# section, with the outer fence removed. Anchored on **headings, not on fence
# parity**: the earlier `awk '/^```$/{f=!f}'` toggle counted the document's
# fences, and the moment a second fenced block was added above the artifact the
# count went out of phase — it then returned 6,223 bytes of argument and
# excluded the artifact entirely, silently. A command in prose is a claim, and
# that one had stopped being true (2026-12-19).
#
# A missing or moved anchor is a hard failure: an empty paste into a Gem looks
# exactly like a working one until the model answers without it.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2

DOC="docs/2026-12-19-edinburgh-protocol-web-cut.md"
MIN=3000

[ -f "$DOC" ] || { echo "web-cut: no $DOC" >&2; exit 1; }

out=$(awk '/^# THE EDINBURGH PROTOCOL/{f=1} /^## 4\./{f=0} f&&!/^```$/' "$DOC")

if [ "${#out}" -lt "$MIN" ]; then
  echo "web-cut: artifact region not found or too small (${#out} chars, floor $MIN) —" >&2
  echo "web-cut: the anchor moved; fix the pattern here, do not trust the paste" >&2
  exit 1
fi

printf '%s\n' "$out"
