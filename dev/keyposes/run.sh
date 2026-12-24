#!/bin/bash
# Mac or Linux. Paints key poses through the Codex app's own ChatGPT sign-in (no API key, nothing extra to pay).
#   bash run.sh test        the first two pictures (the test)
#   bash run.sh all         every picture that isn't there yet, in order
#   bash run.sh pose-m130   just these
# Results: painted/<id>.png. A picture that exists is skipped; delete it (or add -again to its name) to paint it anew. Stops at the first failure.
cd "$(dirname "$0")" || exit 1
command -v codex >/dev/null || { echo "STOP: the codex command isn't installed or isn't on the PATH."; exit 2; }
codex login status >/dev/null 2>&1 || { echo "STOP: Codex isn't signed in. Run: codex login"; exit 2; }
unset OPENAI_API_KEY CODEX_API_KEY     # only ever the ChatGPT plan
case "${1:-}" in
  test) ids=$(head -2 jobs/order.txt);; all) ids=$(cat jobs/order.txt);; "") sed -n '2,7p' "$0"; exit 1;; *) ids="$*";;
esac
home="${CODEX_HOME:-$HOME/.codex}"; mkdir -p painted
for id in $ids; do
  j="jobs/$id"; out="painted/$id.png"
  [ -f "$j/prompt.txt" ] || { echo "STOP: no job called $id"; exit 1; }
  [ -f "$out" ] && { echo "$id: already there, skipped"; continue; }
  echo "$id: painting..."; stamp="painted/.start"; touch "$stamp"; sleep 1
  codex exec --skip-git-repo-check --sandbox read-only --json -i "$j/1-guide.jpg" -i "$j/2-look.jpg" -i "$j/3-look.jpg" < "$j/prompt.txt" > "painted/$id.log" 2>&1
  code=$?
  thread=$(sed -n 's/.*"thread_id":"\([^"]*\)".*/\1/p' "painted/$id.log" | head -1); pic=""
  [ -n "$thread" ] && [ -d "$home/generated_images/$thread" ] && pic=$(ls -t "$home/generated_images/$thread"/*.png 2>/dev/null | head -1)
  [ -z "$pic" ] && pic=$(find "$home/generated_images" -name '*.png' -newer "$stamp" 2>/dev/null | head -1)
  rm -f "$stamp"
  if [ -z "$pic" ]; then echo "$id: FAILED, no picture came back (codex exit $code). End of painted/$id.log:"; tail -5 "painted/$id.log" | cut -c1-600; exit 3; fi
  cp "$pic" "$out" && echo "$id: saved $out"
done
