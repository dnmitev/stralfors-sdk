#!/bin/sh
# Installs the local git hooks: gitleaks on staged changes (pre-commit) and the
# commit role check (commit-msg). Run once after cloning: sh scripts/setup-hooks.sh
set -eu
hooks="$(git rev-parse --git-path hooks)"
mkdir -p "$hooks"

cat > "$hooks/pre-commit" <<'HOOK'
#!/bin/sh
exec gitleaks protect --staged --redact --no-banner -c .gitleaks.toml
HOOK

cat > "$hooks/commit-msg" <<'HOOK'
#!/bin/sh
exec node scripts/check-commit-roles.ts "$1"
HOOK

chmod +x "$hooks/pre-commit" "$hooks/commit-msg"
echo "hooks installed in $hooks"
