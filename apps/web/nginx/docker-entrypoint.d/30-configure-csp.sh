#!/bin/sh
# Turns on the tenant-aware Content-Security-Policy when CSP_API_URL is set. Without it, pages get
# the basic policy from nginx.conf. See docs/security/content-security-policy.md.
set -eu

csp_dir="${CSP_CONFIG_DIR:-/etc/nginx/csp}"
mkdir -p "$csp_dir/runtime"

if [ -z "${CSP_API_URL:-}" ]; then
  echo "CSP_API_URL is not set: pages get only the basic Content-Security-Policy." >&2
  : > "$csp_dir/runtime/page.conf"
  : > "$csp_dir/runtime/server.conf"
  exit 0
fi

if ! printf '%s' "$CSP_API_URL" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]+)?$'; then
  echo "CSP_API_URL must be the API's origin without a path, for example http://api:3000." >&2
  exit 1
fi

# nginx needs IPv6 name servers in brackets.
resolvers=$(awk '$1 == "nameserver" { print ($2 ~ /:/ ? "[" $2 "]" : $2) }' /etc/resolv.conf | tr '\n' ' ')

cp "$csp_dir/tenant-policy-page.conf" "$csp_dir/runtime/page.conf"
{
  [ -z "$resolvers" ] || echo "resolver ${resolvers}valid=30s;"
  echo "set \$csp_api_url \"$CSP_API_URL\";"
  cat "$csp_dir/tenant-policy-server.conf"
} > "$csp_dir/runtime/server.conf"
