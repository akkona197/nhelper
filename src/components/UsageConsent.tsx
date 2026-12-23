import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useUsageConsent } from "@/hooks/useUsageConsent";

/**
 * Lời đề nghị ghi dữ liệu sử dụng, hiện một lần cho người chưa chọn.
 * Không che nội dung, không chặn thao tác. Chưa bấm "Đồng ý" thì app không ghi gì.
 */
export function UsageConsent() {
  const { consent, choose } = useUsageConsent();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  // Người mới đang xem màn chào mừng thì chưa hỏi, để lần mở sau.
  useEffect(() => {
    try {
      setReady(localStorage.getItem("mt.welcome.done") === "1");
    } catch {
      setReady(true);
    }
  }, []);

  if (consent !== "unset" || !ready) return null;

  async function answer(agree: boolean) {
    setBusy(true);
    const ok = await choose(agree);
    setBusy(false);
    if (!ok) toast.error("Chưa lưu được lựa chọn. Bạn thử lại sau nhé.");
    else if (agree) toast.success("Cảm ơn bạn. Bạn đổi lại được bất cứ lúc nào trong Hồ sơ.");
  }

  return (
    <div
      role="dialog"
      aria-label="Cho phép ghi dữ liệu sử dụng"
      className="fixed bottom-4 left-1/2 z-50 w-[min(92vw,28rem)] -translate-x-1/2 rounded-xl border bg-popover p-4 shadow-2xl"
    >
      <div className="font-semibold">Giúp Master Task tốt hơn</div>
      <p className="mt-1 text-sm text-muted-foreground">
        Cho phép app ghi lại cách bạn dùng: mở màn hình nào, tạo và hoàn thành việc lúc nào. App
        không ghi tiêu đề, mô tả hay ghi chú của bạn. Bạn đổi lại bất cứ lúc nào trong Hồ sơ.
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => answer(false)}>
          Không, cảm ơn
        </Button>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => answer(true)}
          className="grad-primary text-primary-foreground"
        >
          Đồng ý
        </Button>
      </div>
    </div>
  );
}
