#!/bin/bash
BASE="https://enterprise-ops-ai.preview.emergentagent.com"
ROUTES=(
  "/"
  "/login"
  "/erp"
  "/erp/oi"
  "/erp/oi/beat"
  "/erp/oi/retailers"
  "/erp/oi/market"
  "/erp/oi/credit"
  "/erp/oi/field-force"
  "/erp/oi/stock"
  "/erp/oi/schemes"
  "/analytics"
)
for r in "${ROUTES[@]}"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE$r")
  printf "%-30s %s\n" "$r" "$code"
done
