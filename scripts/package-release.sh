#!/usr/bin/env bash
# Build the same install file for GitHub and both stores from a verified checkout.
set -euo pipefail

version="$(node -p "require('./package.json').version")"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Expected a stable package version" >&2; exit 1; }
output="${1:-.}"
mkdir -p "$output"
asset="$output/visualise-oklch-$version.vsix"

# VSCE uses this timestamp for every entry and sorts the paths. Keep relative
# README links on the release revision even when main contains a different site.
export TZ=UTC
SOURCE_DATE_EPOCH="$(git log -1 --format=%ct)"
export SOURCE_DATE_EPOCH
bunx @vscode/vsce package --no-dependencies --githubBranch "v$version" --out "$asset"

# Bun can inline a build-host path for __dirname in a CommonJS bundle.
# Refuse to ship a picker which can only load on the machine that built it.
if grep -Fq -- "$(pwd -P)/" dist/extension.js dist/picker.js; then
  echo "A production bundle contains the checkout path" >&2
  exit 1
fi
bun run check:size "$asset"
unzip -tq "$asset"
unzip -p "$asset" extension/package.json | jq -e --arg version "$version" '
  .publisher == "shreyam1008" and .name == "visualise-oklch" and
  .version == $version and .main == "./dist/extension.js"
' > /dev/null

# Check the actual archive, including the files used only when the picker opens.
for file in dist/extension.js dist/picker.js media/picker.html icon.png; do
  unzip -p "$asset" "extension/$file" | cmp - "$file"
done
unzip -p "$asset" extension/changelog.md | grep -Fx "## $version" > /dev/null
sha256sum "$asset"
