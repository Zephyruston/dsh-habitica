#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "JSON.parse(require('fs').readFileSync('package.json','utf8')).version")
published=$(npm view dsh-plugin-template version 2>/dev/null || echo '')
bumped=$(node scripts/bump-check.mjs "$version" "$published")
if [[ "$bumped" != "$version" ]]; then
  echo "version $version is already published; bumping to $bumped"
  npm version "$bumped" --no-git-tag-version
  version="$bumped"
fi

if [[ "$version" =~ - ]]; then
  npm publish --access public --tag next ${NPM_OTP:+--otp "$NPM_OTP"}
else
  npm publish --access public ${NPM_OTP:+--otp "$NPM_OTP"}
fi
echo "published dsh-plugin-template@$version"
