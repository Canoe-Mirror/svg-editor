#!/usr/bin/env bash
# Compare cyclomatic complexity between final (Phase 1) and p2 (Phase 2)
# Approximates complexity by counting branching keywords per file
# Usage: bash docs/metrics/complexity.sh [base_ref]
#   base_ref defaults to 'final' (Phase 1 tag)

set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

BASE_REF="${1:-final}"

count_branches() {
  # Count if/else/for/while/switch/case/catch/? (ternary) as branch points
  grep -cE '\b(if|else|for|while|switch|case|catch)\b|\?' "$1" 2>/dev/null || echo 0
}

echo "=== Cyclomatic Complexity Approximation ==="
echo "Counting branching keywords (if/else/for/while/switch/case/catch/?)"
echo ""

echo "--- Current (p2) ---"
total_p2=0
find src plugins -name '*.ts' 2>/dev/null | sort | while read -r f; do
  c=$(count_branches "$f")
  if [ "$c" -gt 0 ]; then
    printf "  %-55s %3d branches\n" "$f" "$c"
  fi
  total_p2=$((total_p2 + c))
done

echo ""
echo "--- Comparison ---"

# Count current total
current_total=0
for f in $(find src plugins -name '*.ts' 2>/dev/null); do
  c=$(count_branches "$f")
  current_total=$((current_total + c))
done

# Count base total if the ref exists
if git rev-parse "$BASE_REF" >/dev/null 2>&1; then
  base_total=0
  for f in $(git ls-tree -r --name-only "$BASE_REF" -- src/ | grep '\.ts$'); do
    c=$(git show "$BASE_REF:$f" 2>/dev/null | grep -cE '\b(if|else|for|while|switch|case|catch)\b|\?' || echo 0)
    base_total=$((base_total + c))
  done
  printf "  %s (Phase 1): %d branches\n" "$BASE_REF" "$base_total"
  printf "  p2 (Phase 2):   %d branches\n" "$current_total"
  printf "  Increment:       %+d branches\n" "$((current_total - base_total))"
else
  echo "  Base ref '$BASE_REF' not found, showing current totals only."
  printf "  Current total: %d branches\n" "$current_total"
fi
