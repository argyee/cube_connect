#!/bin/bash
#
# Cube Connect deployment
# Run on the production VM from the repository checkout:
#
#   ./deploy.sh             pull main, build, swap to the new build, check health
#   ./deploy.sh --rollback  go back to the build that ran before the last deploy
#
# The old version keeps serving players while the new image builds; the only
# downtime is the few seconds it takes to recreate the container. If the new
# build doesn't answer /health in time, it switches back to the previous one.

set -euo pipefail

SERVICE="cube-connect"
HEALTH_TIMEOUT=60 # seconds to wait for the new container to answer /health

cd "$(dirname "$0")"

# The image compose actually runs, e.g. cube_connect-cube-connect. Building
# under any other name would leave the live container on the old code.
IMAGE="$(docker compose config --images "$SERVICE" 2>/dev/null | head -n 1 || true)"
if [ -z "$IMAGE" ]; then
  project="$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')"
  IMAGE="${project}-${SERVICE}"
fi
REPO="${IMAGE%:*}"
[ "$REPO" = "$IMAGE" ] && IMAGE="${IMAGE}:latest"
ROLLBACK="${REPO}:rollback"

# True once the running container answers /health with 200
healthy() {
  docker compose exec -T "$SERVICE" node -e \
    "require('http').get('http://localhost:3001/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))" \
    >/dev/null 2>&1
}

wait_healthy() {
  local waited=0
  until healthy; do
    if [ "$waited" -ge "$HEALTH_TIMEOUT" ]; then
      return 1
    fi
    sleep 2
    waited=$((waited + 2))
  done
}

# Run the image tagged as the rollback build
roll_back() {
  if ! docker image inspect "$ROLLBACK" >/dev/null 2>&1; then
    echo "❌ No rollback image ($ROLLBACK) to go back to." >&2
    return 1
  fi
  echo "↩️  Switching back to $ROLLBACK..."
  docker tag "$ROLLBACK" "$IMAGE"
  docker compose up -d --no-build "$SERVICE"
  if wait_healthy; then
    echo "✅ Previous build is running and healthy."
  else
    echo "❌ Previous build is not answering /health either. Check: docker logs $SERVICE" >&2
    return 1
  fi
}

if [ "${1:-}" = "--rollback" ]; then
  roll_back
  exit $?
fi

echo "🚀 Deploying $IMAGE"

# 1. Pull the latest code
echo "📥 Pulling main..."
git pull --ff-only origin main
COMMIT="$(git rev-parse --short HEAD)"

# 2. Build the new image while the current one keeps serving
echo "🔨 Building $COMMIT (the site stays up)..."
docker compose build "$SERVICE"
BUILT_ID="$(docker image inspect --format '{{.Id}}' "$IMAGE")"

# 3. Keep the running build as the rollback
RUNNING_ID="$(docker inspect --format '{{.Image}}' "$SERVICE" 2>/dev/null || true)"
if [ -n "$RUNNING_ID" ] && [ "$RUNNING_ID" = "$BUILT_ID" ]; then
  echo "ℹ️  The running container already uses this build. Nothing to swap."
  exit 0
fi
if [ -n "$RUNNING_ID" ]; then
  docker tag "$RUNNING_ID" "$ROLLBACK"
  echo "💾 Saved the running build as $ROLLBACK"
else
  echo "ℹ️  No running container found, so there is no build to roll back to."
fi

# 4. Swap to the new build (a few seconds of downtime)
echo "🔁 Restarting on the new build..."
docker compose up -d --no-build "$SERVICE"

# 5. Check health, and switch back if it doesn't come up
echo "🩺 Waiting up to ${HEALTH_TIMEOUT}s for /health..."
if wait_healthy; then
  echo "🎉 Deployed $COMMIT. Roll back with: ./deploy.sh --rollback"
  exit 0
fi

echo "❌ The new build did not answer /health within ${HEALTH_TIMEOUT}s." >&2
docker compose logs --tail 30 "$SERVICE" >&2 || true
if [ -n "$RUNNING_ID" ]; then
  roll_back || true
fi
exit 1
