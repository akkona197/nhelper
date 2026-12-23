import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { configureAnalytics, track } from "@/lib/analytics";

/**
 * Lựa chọn của người dùng về việc ghi dữ liệu sử dụng (profiles.usage_consent).
 * - "unavailable": database chưa có cột này (migration chưa áp) hoặc đọc lỗi. Không hỏi, không ghi.
 * - "unset": chưa hỏi. Hiện lời đề nghị, chưa ghi gì.
 * - "yes" / "no": đã chọn.
 * Trạng thái dùng chung cho lời đề nghị (AppShell) và thẻ trong Hồ sơ.
 */
export type UsageConsent = "loading" | "unavailable" | "unset" | "yes" | "no";

// Cột usage_consent chưa có trong kiểu sinh tự động, nên gọi qua client không kiểu.
const db = supabase as unknown as { from: (t: string) => any };

let state: UsageConsent = "loading";
let loadedFor: string | null = null;
const subscribers = new Set<() => void>();

function setState(next: UsageConsent) {
  state = next;
  subscribers.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};

function viewport(): string {
  const w = window.innerWidth;
  return w < 768 ? "mobile" : w < 1024 ? "tablet" : "desktop";
}

function startSession(userId: string) {
  configureAnalytics({ userId, enabled: true });
  track("session_start", { viewport: viewport(), tz_offset_min: -new Date().getTimezoneOffset() });
  track("screen_view");
}

async function load(userId: string) {
  const { data, error } = await db
    .from("profiles")
    .select("usage_consent")
    .eq("user_id", userId)
    .maybeSingle();
  if (loadedFor !== userId) return; // đã đổi người dùng trong lúc chờ
  if (error || !data) {
    configureAnalytics({ userId, enabled: false });
    setState("unavailable");
    return;
  }
  if (data.usage_consent === true) {
    setState("yes");
    startSession(userId);
  } else {
    configureAnalytics({ userId, enabled: false });
    setState(data.usage_consent === false ? "no" : "unset");
  }
}

export function useUsageConsent() {
  const { user } = useAuth();
  const consent = useSyncExternalStore(
    subscribe,
    () => state,
    () => "loading" as UsageConsent,
  );

  useEffect(() => {
    if (!user) {
      loadedFor = null;
      configureAnalytics({ userId: null, enabled: false });
      setState("loading");
      return;
    }
    if (loadedFor !== user.id) {
      loadedFor = user.id;
      setState("loading");
      void load(user.id);
    }
  }, [user]);

  /** Lưu lựa chọn. Trả về false nếu không lưu được (giữ nguyên trạng thái cũ). */
  const choose = useCallback(
    async (agree: boolean): Promise<boolean> => {
      if (!user) return false;
      const { error } = await db
        .from("profiles")
        .update({ usage_consent: agree, usage_consent_at: new Date().toISOString() })
        .eq("user_id", user.id);
      if (error) return false;
      if (agree) {
        setState("yes");
        startSession(user.id);
      } else {
        configureAnalytics({ userId: user.id, enabled: false });
        setState("no");
      }
      return true;
    },
    [user],
  );

  return { consent, choose };
}
