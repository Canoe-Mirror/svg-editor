#!/usr/bin/env bash
# Generate file list with line counts, categorized as kernel / assembly / plugin
# Usage: bash docs/metrics/file-list.sh

set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

echo "=== File List and Line Counts ==="
echo ""

echo "--- Kernel (src/core/, src/model/, src/command/, src/app/, src/io/) ---"
find src/core src/model src/command src/app src/io -name '*.ts' 2>/dev/null | sort | while read -r f; do
  lines=$(wc -l < "$f")
  printf "  %-55s %4d lines\n" "$f" "$lines"
done

echo ""
echo "--- Built-in (src/builtin/) ---"
find src/builtin -name '*.ts' 2>/dev/null | sort | while read -r f; do
  lines=$(wc -l < "$f")
  printf "  %-55s %4d lines\n" "$f" "$lines"
done

echo ""
echo "--- Assembly (src/assembly.ts, src/loader/, src/index*.ts) ---"
for f in src/assembly.ts src/index.ts src/index-with-plugins.ts src/index-config.ts; do
  if [ -f "$f" ]; then
    lines=$(wc -l < "$f")
    printf "  %-55s %4d lines\n" "$f" "$lines"
  fi
done
find src/loader -name '*.ts' 2>/dev/null | sort | while read -r f; do
  lines=$(wc -l < "$f")
  printf "  %-55s %4d lines\n" "$f" "$lines"
done

echo ""
echo "--- Plugins (plugins/) ---"
find plugins -name '*.ts' -o -name '*.json' 2>/dev/null | sort | while read -r f; do
  lines=$(wc -l < "$f")
  printf "  %-55s %4d lines\n" "$f" "$lines"
done

echo ""
echo "=== Summary ==="

kernel=$(find src/core src/model src/command src/app src/io -name '*.ts' 2>/dev/null -exec cat {} + | wc -l)
builtin=$(find src/builtin -name '*.ts' 2>/dev/null -exec cat {} + | wc -l)
assembly_files="src/assembly.ts src/index.ts src/index-with-plugins.ts src/index-config.ts"
assembly=0
for f in $assembly_files; do
  if [ -f "$f" ]; then
    assembly=$((assembly + $(wc -l < "$f")))
  fi
done
loader=$(find src/loader -name '*.ts' 2>/dev/null -exec cat {} + | wc -l)
assembly=$((assembly + loader))
plugin=$(find plugins -name '*.ts' 2>/dev/null -exec cat {} + | wc -l)

printf "  Kernel:    %5d lines\n" "$kernel"
printf "  Built-in:  %5d lines\n" "$builtin"
printf "  Assembly:  %5d lines\n" "$assembly"
printf "  Plugins:   %5d lines\n" "$plugin"
printf "  Total:     %5d lines\n" "$((kernel + builtin + assembly + plugin))"
