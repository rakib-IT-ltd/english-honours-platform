#!/usr/bin/env bash
# Saves what students can read from the PUBLIC API into a folder, so two snapshots (for example
# before and after a database change) can be compared exactly.
#
#   bash scripts/api-snapshot.sh https://ehp-api.onrender.com/api/v1 snapshots/before
#   ... make the change ...
#   bash scripts/api-snapshot.sh https://ehp-api.onrender.com/api/v1 snapshots/after
#   bash scripts/api-snapshot.sh --compare snapshots/before snapshots/after
#
# Needs curl and jq. Reads only public pages: no sign-in, no secrets, nothing is changed.
# The comparison ignores only the fields that Phase 1 of the CMS ADDED (languages, supportsItemId,
# contentUpdatedAt) and the order of availableKinds; any other difference is reported.
set -euo pipefail

NORM='walk(if type=="object" then (if has("availableKinds") then .availableKinds |= sort else . end) else . end)'
STRIP='del(.. | .languages?, .supportsItemId?, .contentUpdatedAt?)'

if [ "${1:-}" = "--compare" ]; then
  before="${2:?before folder}"
  after="${3:?after folder}"
  [ -d "$before" ] && [ -d "$after" ] || { echo "Both folders must exist." >&2; exit 2; }
  differences=0
  for file in "$before"/*; do
    name="$(basename "$file")"
    [ -f "$after/$name" ] || { echo "MISSING after: $name"; differences=1; continue; }
    case "$name" in
      *.json)
        if ! diff -q <(jq -S "$NORM" "$file") <(jq -S "$STRIP | $NORM" "$after/$name") >/dev/null; then
          echo "DIFFERENT: $name"
          differences=1
        fi
        ;;
      *) cmp -s "$file" "$after/$name" || { echo "DIFFERENT: $name"; differences=1; } ;;
    esac
  done
  for file in "$after"/*; do
    [ -f "$before/$(basename "$file")" ] || { echo "NEW after: $(basename "$file")"; differences=1; }
  done
  count="$(find "$before" -type f | wc -l | tr -d ' ')"
  if [ "$differences" -eq 0 ]; then
    echo "IDENTICAL: $count responses compared, no difference."
  else
    echo "DIFFERENCES FOUND (see above). Do not continue until they are explained."
    exit 1
  fi
  exit 0
fi

api="${1:?API base URL, e.g. https://ehp-api.onrender.com/api/v1}"
out="${2:?output folder}"
api="${api%/}"
mkdir -p "$out"

echo "Waiting for the API (a free instance can take a minute to wake up)..."
for _ in $(seq 1 40); do
  curl -sf "$api/health" >/dev/null && break
  sleep 3
done
curl -sf "$api/health" >/dev/null || { echo "The API did not answer." >&2; exit 1; }

kinds="ORIGINAL_TEXT BANGLA_EXPLANATION SUMMARY CRITICAL_ANALYSIS QUOTATION QUESTION_ANSWER VOCABULARY CENTRAL_IDEA"
books="$(curl -sf "$api/books" | jq -r '.[].id' | sort)"
[ -n "$books" ] || { echo "The API returned no books." >&2; exit 1; }
for book in $books; do
  sections_json="$(curl -sf "$api/books/$book/sections" || true)"
  [ -n "$sections_json" ] || continue
  echo "$sections_json" | jq -S . >"$out/sections_$book.json"
  for kind in $kinds; do
    curl -sf "$api/books/$book/resources/$kind" | jq -S . >"$out/resources_${book}_$kind.json"
  done
  for section in $(echo "$sections_json" | jq -r '.[].id'); do
    curl -sf "$api/sections/$section" | jq -S . >"$out/section_$section.json"
  done
done
echo "Saved $(find "$out" -type f | wc -l | tr -d ' ') responses to $out"
