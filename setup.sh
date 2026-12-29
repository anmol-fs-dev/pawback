#!/usr/bin/env bash
# ==============================================================================
# Pawback — Setup & Deployment Bootstrap Script
# ==============================================================================
# Usage:
#   ./setup.sh                  # Local dev setup (default)
#   ./setup.sh --mode dev       # Local dev setup (venv, deps, .env, migrate, npm)
#   ./setup.sh --mode prod      # Production/staging build & migrate (strict checks)
#   ./setup.sh --backend-only   # Skip frontend install/build
#   ./setup.sh --frontend-only  # Skip backend setup/migrations
#   ./setup.sh --skip-migrate   # Skip running `alembic upgrade head`
#   ./setup.sh --verify         # Run ruff, pytest smoke, typecheck & build checks
#   ./setup.sh --docker         # Start local Postgres via docker-compose (dev only)
#   ./setup.sh --help           # Show help
#
# Safety guarantees:
#   - Never overwrites existing .env files
#   - Never drops or resets database data
#   - Never embeds or logs secret values
#   - Blocks placeholder SECRET_KEY in production mode
# ==============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

MODE="dev"
DO_BACKEND=true
DO_FRONTEND=true
DO_MIGRATE=true
DO_VERIFY=false
DO_DOCKER=false

# ------------------------------------------------------------------------------
# Logging helpers
# ------------------------------------------------------------------------------
if [[ -t 1 ]]; then
  C_GREEN='\033[0;32m'
  C_YELLOW='\033[1;33m'
  C_RED='\033[0;31m'
  C_BLUE='\033[0;34m'
  C_RESET='\033[0m'
else
  C_GREEN='' C_YELLOW='' C_RED='' C_BLUE='' C_RESET=''
fi

info()  { printf "${C_BLUE}[INFO]${C_RESET}  %s\n" "$*"; }
ok()    { printf "${C_GREEN}[OK]${C_RESET}    %s\n" "$*"; }
warn()  { printf "${C_YELLOW}[WARN]${C_RESET}  %s\n" "$*"; }
fail()  { printf "${C_RED}[ERROR]${C_RESET} %s\n" "$*" >&2; exit 1; }

usage() {
  sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'
  exit 0
}

# ------------------------------------------------------------------------------
# Parse flags
# ------------------------------------------------------------------------------
while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      [[ $# -ge 2 ]] || fail "--mode requires 'dev' or 'prod'"
      MODE="$2"
      shift 2
      ;;
    --mode=*)
      MODE="${1#*=}"
      shift
      ;;
    --backend-only)
      DO_FRONTEND=false
      shift
      ;;
    --frontend-only)
      DO_BACKEND=false
      shift
      ;;
    --skip-migrate)
      DO_MIGRATE=false
      shift
      ;;
    --verify)
      DO_VERIFY=true
      shift
      ;;
    --docker)
      DO_DOCKER=true
      shift
      ;;
    -h|--help)
      usage
      ;;
    *)
      fail "Unknown option: $1 (run ./setup.sh --help)"
      ;;
  esac
done

[[ "$MODE" == "dev" || "$MODE" == "prod" ]] || fail "Invalid --mode '$MODE'. Use 'dev' or 'prod'."

info "Pawback setup starting (mode=${MODE}, backend=${DO_BACKEND}, frontend=${DO_FRONTEND}, migrate=${DO_MIGRATE})"

# ------------------------------------------------------------------------------
# Helpers to safely read keys from .env without printing secret values
# ------------------------------------------------------------------------------
env_get() {
  local file="$1" key="$2"
  [[ -f "$file" ]] || return 0
  grep -E "^[[:space:]]*${key}=" "$file" | tail -n1 | cut -d'=' -f2- | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" || true
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "Missing required command: $1"
}

find_python() {
  if command -v python3.12 >/dev/null 2>&1; then
    echo "python3.12"
  elif command -v python3 >/dev/null 2>&1; then
    echo "python3"
  elif command -v python >/dev/null 2>&1; then
    echo "python"
  else
    fail "Python 3.12+ is required but was not found on PATH."
  fi
}

# ------------------------------------------------------------------------------
# Optional local PostgreSQL via Docker Compose (dev only)
# ------------------------------------------------------------------------------
if [[ "$DO_DOCKER" == true ]]; then
  [[ "$MODE" == "dev" ]] || fail "--docker is only supported in --mode dev."
  require_cmd docker
  info "Starting local PostgreSQL container via docker compose..."
  (cd "$ROOT_DIR" && docker compose up -d postgres)
  ok "PostgreSQL container started."
fi

# ------------------------------------------------------------------------------
# Backend Setup
# ------------------------------------------------------------------------------
if [[ "$DO_BACKEND" == true ]]; then
  info "Setting up backend ($BACKEND_DIR)..."
  PYTHON_BIN="$(find_python)"
  PY_VER="$($PYTHON_BIN -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
  $PYTHON_BIN -c 'import sys; assert sys.version_info >= (3, 12), f"Python 3.12+ required, got {sys.version}"' \
    || fail "Python 3.12+ is required (found $PY_VER via $PYTHON_BIN)."
  ok "Using $PYTHON_BIN (Python $PY_VER)"

  # Environment file check
  if [[ ! -f "$BACKEND_DIR/.env" ]]; then
    if [[ "$MODE" == "prod" ]]; then
      fail "backend/.env is missing. Copy backend/.env.example to backend/.env and configure real production values first."
    fi
    cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
    warn "Created backend/.env from .env.example — fill in DATABASE_URL, SECRET_KEY, and storage keys before running migrations."
  else
    ok "Found existing backend/.env (left untouched)"
  fi

  # Production safety validation (never prints secret values)
  if [[ "$MODE" == "prod" ]]; then
    SECRET_VAL="$(env_get "$BACKEND_DIR/.env" "SECRET_KEY")"
    DB_VAL="$(env_get "$BACKEND_DIR/.env" "DATABASE_URL")"
    RZP_KEY="$(env_get "$BACKEND_DIR/.env" "RAZORPAY_KEY_ID")"
    STORAGE_VAL="$(env_get "$BACKEND_DIR/.env" "STORAGE_PROVIDER")"
    SUPABASE_KEY="$(env_get "$BACKEND_DIR/.env" "SUPABASE_SECRET_KEY")"
    COOKIE_SEC="$(env_get "$BACKEND_DIR/.env" "COOKIE_SECURE")"

    [[ -n "$DB_VAL" && "$DB_VAL" != *"CHANGE_ME"* ]] \
      || fail "DATABASE_URL in backend/.env is missing or still contains CHANGE_ME."
    [[ ${#SECRET_VAL} -ge 32 && "$SECRET_VAL" != *"CHANGE_ME"* && "$SECRET_VAL" != *"dev-only"* ]] \
      || fail "SECRET_KEY in backend/.env must be a strong 32+ character random value for production."
    if [[ "$RZP_KEY" == rzp_live_* ]]; then
      fail "RAZORPAY_KEY_ID starts with rzp_live_. Current app code enforces Test Mode (rzp_test_...) until founder/security approval."
    fi
    if [[ "$STORAGE_VAL" == "supabase" && -z "$SUPABASE_KEY" ]]; then
      fail "STORAGE_PROVIDER=supabase requires SUPABASE_SECRET_KEY in backend/.env."
    fi
    if [[ "$COOKIE_SEC" != "true" ]]; then
      warn "COOKIE_SECURE is not 'true' in backend/.env. Set COOKIE_SECURE=true on HTTPS deployments."
    fi
    ok "Production backend/.env safety checks passed."
  fi

  # Create / reuse virtual environment
  VENV_DIR="$BACKEND_DIR/.venv"
  if [[ ! -d "$VENV_DIR" ]]; then
    info "Creating Python virtual environment at backend/.venv..."
    "$PYTHON_BIN" -m venv "$VENV_DIR"
  fi
  # shellcheck disable=SC1091
  if [[ -f "$VENV_DIR/bin/activate" ]]; then
    VENV_PY="$VENV_DIR/bin/python"
    VENV_PIP="$VENV_DIR/bin/pip"
    VENV_ALEMBIC="$VENV_DIR/bin/alembic"
    VENV_RUFF="$VENV_DIR/bin/ruff"
    VENV_PYTEST="$VENV_DIR/bin/pytest"
  elif [[ -f "$VENV_DIR/Scripts/python.exe" ]]; then
    # Git Bash / MSYS2 on Windows
    VENV_PY="$VENV_DIR/Scripts/python.exe"
    VENV_PIP="$VENV_DIR/Scripts/pip.exe"
    VENV_ALEMBIC="$VENV_DIR/Scripts/alembic.exe"
    VENV_RUFF="$VENV_DIR/Scripts/ruff.exe"
    VENV_PYTEST="$VENV_DIR/Scripts/pytest.exe"
  else
    fail "Could not locate Python executable inside $VENV_DIR."
  fi

  info "Installing backend dependencies..."
  "$VENV_PY" -m pip install --upgrade pip >/dev/null
  "$VENV_PIP" install -r "$BACKEND_DIR/requirements.txt"
  ok "Backend dependencies installed."

  # Run database migrations + idempotent admin seed
  if [[ "$DO_MIGRATE" == true ]]; then
    DB_VAL="$(env_get "$BACKEND_DIR/.env" "DATABASE_URL")"
    if [[ "$DB_VAL" == *"CHANGE_ME"* || -z "$DB_VAL" ]]; then
      warn "Skipping Alembic migrations because DATABASE_URL is still a placeholder. Edit backend/.env and run: cd backend && alembic upgrade head"
    else
      info "Applying Alembic migrations (upgrade head)..."
      (cd "$BACKEND_DIR" && "$VENV_ALEMBIC" upgrade head)
      ok "Database migrated to head."

      SEED_EMAIL="$(env_get "$BACKEND_DIR/.env" "SEED_ADMIN_EMAIL")"
      SEED_PASS="$(env_get "$BACKEND_DIR/.env" "SEED_ADMIN_PASSWORD")"
      if [[ -n "$SEED_EMAIL" && -n "$SEED_PASS" ]]; then
        info "Running idempotent admin bootstrap (python -m app.db.init_db)..."
        (cd "$BACKEND_DIR" && "$VENV_PY" -m app.db.init_db)
        ok "Admin bootstrap complete."
      fi
    fi
  fi

  # Optional backend verification
  if [[ "$DO_VERIFY" == true ]]; then
    if [[ -x "$VENV_RUFF" ]]; then
      info "Running ruff lint check..."
      (cd "$BACKEND_DIR" && "$VENV_RUFF" check app tests)
      ok "Ruff passed."
    fi
    if [[ -x "$VENV_PYTEST" ]]; then
      info "Running backend pytest suite..."
      (cd "$BACKEND_DIR" && "$VENV_PYTEST" tests/test_users_and_rbac.py::test_user_read_serializes_anonymized_and_reserved_emails -v)
      ok "Backend smoke test passed."
    fi
  fi
fi

# ------------------------------------------------------------------------------
# Frontend Setup
# ------------------------------------------------------------------------------
if [[ "$DO_FRONTEND" == true ]]; then
  info "Setting up frontend ($FRONTEND_DIR)..."
  require_cmd node
  require_cmd npm

  node -e 'const major = Number(process.versions.node.split(".")[0]); if (major < 20) process.exit(1);' \
    || fail "Node.js 20+ is required (found $(node -v))."
  ok "Using Node $(node -v) / npm $(npm -v)"

  if [[ ! -f "$FRONTEND_DIR/.env" ]]; then
    if [[ "$MODE" == "prod" ]]; then
      fail "frontend/.env is missing. Copy frontend/.env.example to frontend/.env and set VITE_API_BASE_URL (and optional VITE_RAZORPAY_KEY_ID)."
    fi
    cp "$FRONTEND_DIR/.env.example" "$FRONTEND_DIR/.env"
    warn "Created frontend/.env from .env.example."
  else
    ok "Found existing frontend/.env (left untouched)"
  fi

  # Safety check: never allow backend secrets inside VITE_* variables
  if grep -Eq '^[[:space:]]*VITE_.*SECRET' "$FRONTEND_DIR/.env"; then
    fail "Detected a VITE_*SECRET variable in frontend/.env. Never expose secrets to the browser bundle!"
  fi
  FE_RZP="$(env_get "$FRONTEND_DIR/.env" "VITE_RAZORPAY_KEY_ID")"
  if [[ "$FE_RZP" == rzp_live_* ]]; then
    fail "VITE_RAZORPAY_KEY_ID starts with rzp_live_. Use rzp_test_... only until live payment approval."
  fi

  info "Installing frontend dependencies..."
  if [[ "$MODE" == "prod" && -f "$FRONTEND_DIR/package-lock.json" ]]; then
    (cd "$FRONTEND_DIR" && npm ci)
  else
    (cd "$FRONTEND_DIR" && npm install)
  fi
  ok "Frontend dependencies installed."

  if [[ "$DO_VERIFY" == true ]]; then
    info "Running frontend typecheck and unit tests..."
    (cd "$FRONTEND_DIR" && npm run typecheck && npm run test)
    ok "Frontend checks passed."
  fi

  if [[ "$MODE" == "prod" || "$DO_VERIFY" == true ]]; then
    info "Building frontend production bundle (dist/)..."
    (cd "$FRONTEND_DIR" && npm run build)
    ok "Frontend production build complete at frontend/dist/"
  fi
fi

# ------------------------------------------------------------------------------
# Summary & Next Steps
# ------------------------------------------------------------------------------
printf "\n${C_GREEN}==================================================================${C_RESET}\n"
printf "${C_GREEN}Pawback setup complete (mode=%s)!${C_RESET}\n" "$MODE"
printf "${C_GREEN}==================================================================${C_RESET}\n"

if [[ "$MODE" == "dev" ]]; then
  cat <<'EOF'

Start the app locally in two terminals:

  1) Backend (FastAPI):
     cd backend
     source .venv/bin/activate        # Windows: .\.venv\Scripts\Activate.ps1
     uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

  2) Frontend (Vite):
     cd frontend
     npm run dev -- --port 5173

Health check:  http://127.0.0.1:8000/api/v1/health
Swagger docs:  http://127.0.0.1:8000/api/v1/docs
Web app:       http://localhost:5173

See SETUP.md for full deployment, Supabase bucket & Razorpay webhook details.
EOF
else
  cat <<'EOF'

Production artifacts ready:

  1) Backend API:
     cd backend
     .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 2
     (or build & run backend/Dockerfile)

  2) Frontend SPA:
     Deploy frontend/dist/ to Vercel, Netlify, or Cloudflare Pages
     with SPA rewrite rules routing non-file paths to /index.html.

Pre-launch checklist:
  - Ensure DEBUG=false, ENVIRONMENT=production, COOKIE_SECURE=true
  - Ensure Supabase 'medical-documents' bucket has public=false
  - Ensure RLS is enabled on all domain tables (31/32 excluding alembic_version)
  - Configure EMAIL_PROVIDER=smtp and RAZORPAY_WEBHOOK_SECRET
  - Host API + DB in ap-south-1 (Mumbai) for lowest India latency
EOF
fi
