#!/usr/bin/env bash
# Xuất toàn bộ dữ liệu người dùng từ Supabase ra một file JSON.
# Biến cần có: SUPABASE_URL, SERVICE_KEY (service_role), OUT (đường dẫn file kết quả).
#
# Vì sao phải lấy theo trang: API của Supabase mặc định trả tối đa 1.000 dòng mỗi lần gọi.
# Gọi một lần "select=*" thì bảng trên 1.000 dòng bị cắt mà không báo lỗi, bản sao lưu thiếu
# dữ liệu trong im lặng. Script lấy từng trang 1.000 dòng, rồi đối chiếu với tổng số dòng
# server báo. Lệch một dòng là dừng với lỗi.
set -euo pipefail

: "${SUPABASE_URL:?thiếu SUPABASE_URL}" "${SERVICE_KEY:?thiếu SERVICE_KEY}" "${OUT:?thiếu OUT}"
PAGE=1000

# bảng:cột sắp xếp (cần thứ tự ổn định để các trang không trùng, không sót)
TABLES="profiles:id projects:id labels:id tasks:id task_instances:id task_labels:task_id,label_id task_notes:id board_notes:id notifications:id feedback:id"
# Bảng có thể chưa tồn tại (migration chưa áp): thiếu thì bỏ qua, không làm hỏng bản sao lưu.
OPTIONAL_TABLES="usage_events:id"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# In ra số dòng đã lấy; trả mã 44 nếu bảng không tồn tại.
fetch_table() {
  local table="$1" order="$2" dest="$3" offset=0 total="" got page_file status
  echo "[]" > "$dest"
  while :; do
    page_file="$WORK/page.json"
    status="$(curl -sS -o "$page_file" -D "$WORK/headers" -w '%{http_code}' \
      "${SUPABASE_URL}/rest/v1/${table}?select=*&order=${order}&limit=${PAGE}&offset=${offset}" \
      -H "apikey: ${SERVICE_KEY}" -H "Authorization: Bearer ${SERVICE_KEY}" \
      -H "Prefer: count=exact")"
    if [ "$status" = "404" ]; then return 44; fi
    if [ "$status" != "200" ] && [ "$status" != "206" ]; then
      echo "::error::Bảng ${table}: HTTP ${status}" >&2
      return 1
    fi
    # Content-Range: 0-999/2500  -> tổng số dòng server đang có
    total="$(tr -d '\r' < "$WORK/headers" | awk -F/ 'tolower($0) ~ /^content-range:/ {print $2}' | tail -1)"
    got="$(jq 'length' "$page_file")"
    jq -s 'add' "$dest" "$page_file" > "$WORK/merged.json" && mv "$WORK/merged.json" "$dest"
    offset=$((offset + got))
    if [ "$got" -lt "$PAGE" ]; then break; fi
  done
  local have
  have="$(jq 'length' "$dest")"
  if [ -n "$total" ] && [ "$total" != "*" ] && [ "$have" != "$total" ]; then
    echo "::error::Bảng ${table}: lấy được ${have} dòng nhưng server báo ${total}" >&2
    return 1
  fi
  echo "$have"
}

mkdir -p "$(dirname "$OUT")"
echo '{}' > "$WORK/tables.json"
echo '{}' > "$WORK/counts.json"

add_table() {
  local table="$1" file="$2" count="$3"
  jq --arg t "$table" --slurpfile rows "$file" '.[$t] = $rows[0]' "$WORK/tables.json" > "$WORK/t.json" && mv "$WORK/t.json" "$WORK/tables.json"
  jq --arg t "$table" --argjson n "$count" '.[$t] = $n' "$WORK/counts.json" > "$WORK/c.json" && mv "$WORK/c.json" "$WORK/counts.json"
  echo "  ${table}: ${count} dòng"
}

for entry in $TABLES; do
  table="${entry%%:*}"; order="${entry#*:}"
  count="$(fetch_table "$table" "$order" "$WORK/$table.json")"
  add_table "$table" "$WORK/$table.json" "$count"
done

for entry in $OPTIONAL_TABLES; do
  table="${entry%%:*}"; order="${entry#*:}"
  rc=0
  count="$(fetch_table "$table" "$order" "$WORK/$table.json")" || rc=$?
  if [ "$rc" = "44" ]; then
    echo "  ${table}: chưa có bảng, bỏ qua"
  elif [ "$rc" != "0" ]; then
    exit "$rc"
  else
    add_table "$table" "$WORK/$table.json" "$count"
  fi
done

jq -n --arg at "$(date -u +%FT%TZ)" \
  --slurpfile tables "$WORK/tables.json" --slurpfile counts "$WORK/counts.json" \
  '{exported_at: $at, project: "nhelper / Master Task", row_counts: $counts[0], tables: $tables[0]}' > "$OUT"
echo "SIZE=$(wc -c < "$OUT") bytes"
