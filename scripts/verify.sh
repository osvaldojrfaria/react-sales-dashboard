#!/usr/bin/env bash
# Local checks, required before every push (.githooks/pre-push refuses a
# commit that did not pass here). Enable the hook once per clone:
#   git config core.hooksPath .githooks
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

step() { # name command... (output shown only on failure)
    local name=$1 output
    shift
    printf '%-28s' "$name"
    if output=$("$@" 2>&1); then
        echo ok
    else
        echo FAILED
        echo "$output" | tail -40
        exit 1
    fi
}

[ -d node_modules ] || step "Install (npm ci)" npm ci
step "Format (Prettier)" npm run --silent format:check
step "Lint (oxlint)" npm run --silent lint
step "Types (tsc)" npm run --silent typecheck
step "Unit tests + coverage" npm run --silent test:coverage
step "Build, no warnings" sh -c 'out=$(npx vite build 2>&1) && ! printf "%s" "$out" | grep -Ei "\(!\)|warn"'
step "E2E + axe (Playwright)" npx playwright test
if command -v gitleaks > /dev/null; then
    step "Secrets (gitleaks)" gitleaks git --no-banner --log-level warn .
fi

if [ -n "$(git status --porcelain)" ]; then
    echo "Uncommitted changes: commit them, then run scripts/verify.sh again." >&2
    exit 1
fi
git rev-parse HEAD > "$(git rev-parse --git-dir)/verified"
echo "Verified $(git rev-parse --short HEAD): ready to push."
