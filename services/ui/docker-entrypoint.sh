#!/bin/sh
set -eu

RAW_API_URL="${API_BASE_URL:-${API_URL:-}}"

# Escape backslashes and double quotes for safe JS string literal emission
ESCAPED_API_URL=$(printf '%s' "$RAW_API_URL" | sed 's/\\/\\\\/g; s/"/\\"/g')

cat > /tmp/config.js <<EOF
window.__CONFIG__ = {
  API_BASE_URL: "${ESCAPED_API_URL}"
};
EOF

# Extract scheme://host[:port] origin for CSP connect-src when configured
CSP_API_ORIGIN=""
case "$RAW_API_URL" in
  http://*|https://*)
    CSP_API_ORIGIN=$(printf '%s' "$RAW_API_URL" | sed -E 's#^(https?://[^/]+).*#\1#')
    ;;
esac
export CSP_API_ORIGIN

envsubst '${CSP_API_ORIGIN}' < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf

exec nginx -g 'daemon off;'
