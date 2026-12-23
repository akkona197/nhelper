/**
 * Ghi dữ liệu sử dụng (bảng usage_events). Xem docs/DATA.md để biết từng sự kiện.
 *
 * Luật:
 * - Chỉ ghi khi người dùng đã đồng ý. Chưa đồng ý thì track() không làm gì.
 * - Không đưa nội dung của người dùng (tiêu đề, mô tả, ghi chú, email) vào props.
 * - Lỗi khi ghi không bao giờ được làm hỏng thao tác của người dùng: mọi lỗi bị nuốt.
 * - Thêm sự kiện mới: thêm tên vào UsageEvent và mô tả vào docs/DATA.md.
 */
import { supabase } from "@/integrations/supabase/client";

export type UsageEvent =
  | "session_start"
  | "screen_view"
  | "task_created"
  | "task_done"
  | "task_undone"
  | "inbox_parsed"
  | "inbox_task_added"
  | "feedback_sent";

export type UsageProps = Record<string, string | number | boolean | null | undefined>;

const MAX_KEYS = 8;
const MAX_STRING = 40;
const MAX_QUEUE = 50;
const FLUSH_MS = 5000;

/** Giữ lại tối đa 8 thuộc tính kiểu đơn giản, chuỗi cắt còn 40 ký tự. Hàm thuần, có test. */
export function cleanProps(
  props: UsageProps | undefined,
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!props) return out;
  for (const [key, value] of Object.entries(props)) {
    if (Object.keys(out).length >= MAX_KEYS) break;
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(key)) continue;
    if (typeof value === "boolean") out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string" && value.length > 0) out[key] = value.slice(0, MAX_STRING);
  }
  return out;
}

/** Chỉ lấy đường dẫn màn hình, bỏ query và hash để không lọt dữ liệu vào tên màn hình. */
export function screenOf(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] || "/";
  return path.slice(0, 64);
}

type Row = {
  user_id: string;
  session_id: string;
  event: UsageEvent;
  screen: string | null;
  props: Record<string, string | number | boolean>;
  client_ts: string;
};

let userId: string | null = null;
let enabled = false;
let queue: Row[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
let listening = false;

function sessionId(): string {
  try {
    let id = sessionStorage.getItem("mt.usage.session");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("mt.usage.session", id);
    }
    return id;
  } catch {
    return "00000000-0000-4000-8000-000000000000";
  }
}

/** Gọi khi biết người dùng và lựa chọn đồng ý của họ. Tắt thì xoá luôn hàng đợi chưa gửi. */
export function configureAnalytics(cfg: { userId: string | null; enabled: boolean }) {
  userId = cfg.userId;
  enabled = Boolean(cfg.userId) && cfg.enabled;
  failures = 0;
  if (!enabled) {
    queue = [];
    clearTimeout(timer);
    timer = undefined;
    return;
  }
  if (!listening && typeof document !== "undefined") {
    listening = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") void flush();
    });
  }
}

export function analyticsEnabled() {
  return enabled;
}

export function track(event: UsageEvent, props?: UsageProps) {
  if (!enabled || !userId || typeof window === "undefined") return;
  try {
    queue.push({
      user_id: userId,
      session_id: sessionId(),
      event,
      screen: screenOf(window.location.pathname),
      props: cleanProps(props),
      client_ts: new Date().toISOString(),
    });
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    if (!timer) timer = setTimeout(() => void flush(), FLUSH_MS);
  } catch {
    // không bao giờ làm hỏng thao tác của người dùng
  }
}

export async function flush(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  if (!enabled || queue.length === 0) return;
  const batch = queue;
  queue = [];
  try {
    const db = supabase as unknown as {
      from: (t: string) => { insert: (rows: Row[]) => Promise<{ error: unknown }> };
    };
    const { error } = await db.from("usage_events").insert(batch);
    if (error) throw error;
    failures = 0;
  } catch {
    // Ba lần lỗi liên tiếp (ví dụ bảng chưa được tạo): ngừng ghi cho tới lần tải trang sau.
    failures += 1;
    if (failures >= 3) enabled = false;
  }
}
