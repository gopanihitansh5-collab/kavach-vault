#!/usr/bin/env bash
# One-command verification for the Pause / Kavach Family Vault submission.
#   ./verify.sh
# Runs every test suite, the Rust<->TS parity check, the offline demo and the
# pinned-artifact hash check; writes proof/verify_last.{json,log}.
set -euo pipefail
cd "$(dirname "$0")"

# This build box keeps node and cargo under ~/.hermes and ~/.cargo; on CI or a
# judge's machine the normal PATH is used.
if [ -d "$HOME/.hermes/tools/node-26.12.1-linux-x64/bin" ]; then
  export PATH="$HOME/.hermes/tools/node-26.12.1-linux-x64/bin:$PATH"
fi
if [ -d "$HOME/.cargo/bin" ]; then
  export PATH="$HOME/.cargo/bin:$PATH"
fi

if [ ! -d node_modules ]; then
  echo "installing dependencies (npm ci)..."
  npm ci
fi

exec node --import tsx verify.ts "$@"
