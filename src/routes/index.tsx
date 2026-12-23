import { createFileRoute, Link } from "@tanstack/react-router";
import { RequireAuth } from "@/components/RequireAuth";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate, taskOccursOn, type TaskRow } from "@/lib/scheduling";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Calendar,
  BarChart3,
  Sparkles,
  Pin,
  Bell,
  User,
  MessageSquare,
  ChevronRight,
  RefreshCw,
} from "lucide-react";

export const Route = createFileRoute("/")({
  component: () => (
    <RequireAuth>
      <AppShell>
        <Home />
      </AppShell>
    </RequireAuth>
  ),
});

// Lời động viên nhẹ nhàng (không tác giả) + quote động lực ngắn nổi tiếng
const QUOTES: { text: string; author?: string }[] = [
  { text: "Cứ từ từ, mọi thứ rồi cũng ổn thôi." },
  { text: "Làm xong một việc nhỏ cũng là đã tiến thêm một bước." },
  { text: "Hôm nay bạn không cần hoàn hảo, chỉ cần bắt đầu." },
  { text: "Mệt thì nghỉ một chút, rồi mình làm tiếp." },
  { text: "Từng việc một thôi, không cần vội." },
  { text: "Bạn đã đi được xa hơn bạn nghĩ rồi đó." },
  { text: "Chậm mà đều vẫn tới đích." },
  { text: "Việc khó nhất là bắt đầu, và bạn đang ở đây rồi." },
  { text: "Một ngày bình thường làm tròn việc của mình đã là một ngày tốt." },
  { text: "Tự hào về những gì bạn đã làm xong, dù là việc nhỏ." },
  { text: "Hít một hơi thật sâu, rồi làm việc đầu tiên trước." },
  { text: "Không sao cả nếu hôm nay chậm hơn hôm qua." },
  { text: "Kỷ luật là cầu nối giữa mục tiêu và thành tựu.", author: "Jim Rohn" },
  { text: "Thành công là tổng của những nỗ lực nhỏ, lặp lại mỗi ngày.", author: "Robert Collier" },
  { text: "Cách để bắt đầu là ngừng nói và bắt tay vào làm.", author: "Walt Disney" },
  { text: "Có công mài sắt, có ngày nên kim.", author: "Tục ngữ Việt Nam" },
  { text: "Đừng đếm ngày trôi qua, hãy làm cho mỗi ngày đáng giá.", author: "Muhammad Ali" },
  {
    text: "Học như thể bạn sẽ sống mãi, sống như thể bạn sẽ ra đi ngày mai.",
    author: "Mahatma Gandhi",
  },
  {
    text: "Kiên trì không phải một chặng dài, mà là nhiều chặng ngắn nối tiếp nhau.",
    author: "Walter Elliot",
  },
  {
    text: "Tôi có thể chấp nhận thất bại, nhưng không thể chấp nhận việc không cố gắng.",
    author: "Michael Jordan",
  },
  { text: "Chất lượng không phải là hành động, mà là một thói quen.", author: "Aristotle" },
  {
    text: "Kỷ luật bản thân là làm điều cần làm, ngay cả khi bạn không muốn.",
    author: "Khuyết danh",
  },
  {
    text: "Thành công là đi từ thất bại này đến thất bại khác mà không mất nhiệt huyết.",
    author: "Winston Churchill",
  },
  {
    text: "Ước mơ không thành nhờ phép màu, mà nhờ mồ hôi, quyết tâm và nỗ lực.",
    author: "Colin Powell",
  },
  { text: "Việc hôm nay chớ để ngày mai.", author: "Tục ngữ" },
  { text: "Đừng chờ đợi. Thời điểm sẽ không bao giờ vừa vặn hoàn hảo.", author: "Napoleon Hill" },
  {
    text: "Tương lai thuộc về những ai tin vào vẻ đẹp trong ước mơ của mình.",
    author: "Eleanor Roosevelt",
  },
  {
    text: "Không phải vì việc khó mà ta ngại làm; chính vì ta ngại làm nên việc mới khó.",
    author: "Seneca",
  },
];

type CardDef = {
  to: string;
  label: string;
  icon: typeof Calendar;
  tile: string;
  iconColor: string;
};
const CARDS: CardDef[] = [
  {
    to: "/lich",
    label: "Lịch làm việc",
    icon: Calendar,
    tile: "bg-blue-500/15",
    iconColor: "text-blue-500",
  },
  {
    to: "/workload",
    label: "Khối lượng công việc",
    icon: BarChart3,
    tile: "bg-purple-500/15",
    iconColor: "text-purple-500",
  },
  {
    to: "/inbox",
    label: "AI Inbox",
    icon: Sparkles,
    tile: "bg-emerald-500/15",
    iconColor: "text-emerald-500",
  },
  {
    to: "/board",
    label: "Bảng ghim",
    icon: Pin,
    tile: "bg-amber-500/15",
    iconColor: "text-amber-500",
  },
  {
    to: "/notifications",
    label: "Thông báo",
    icon: Bell,
    tile: "bg-rose-500/15",
    iconColor: "text-rose-500",
  },
  {
    to: "/feedback",
    label: "Gửi feedback",
    icon: MessageSquare,
    tile: "bg-indigo-500/15",
    iconColor: "text-indigo-500",
  },
  {
    to: "/profile",
    label: "Hồ sơ của tôi",
    icon: User,
    tile: "bg-teal-500/15",
    iconColor: "text-teal-500",
  },
];

function greeting(hour: number): string {
  if (hour >= 5 && hour < 11) return "Morning glow! Hôm nay định “chốt đơn” những gì đây,";
  if (hour >= 11 && hour < 14) return "Chào buổi trưa! Nạp năng lượng rồi chiến tiếp nào,";
  if (hour >= 14 && hour < 18) return "Chiều rồi! Ráng thêm chút nữa là về đích,";
  if (hour >= 18 && hour < 22) return "Buổi tối an lành! Nhìn lại một ngày của mình nhé,";
  return "Khuya rồi đó! Nghỉ ngơi sớm để mai bừng năng lượng,";
}

type DayCount = { total: number; done: number };

/** Số việc hôm nay: task lặp rơi vào hôm nay + task một lần được xếp vào hôm nay. */
async function loadTodayCount(): Promise<DayCount | null> {
  const today = new Date();
  const todayStr = fmtDate(today);
  const [{ data: t, error: e1 }, { data: ins, error: e2 }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, recurrence, recurrence_days, recurrence_start_date, recurrence_end_date"),
    supabase.from("task_instances").select("task_id, is_done").eq("scheduled_date", todayStr),
  ]);
  if (e1 || e2) return null;
  const tasks = (t ?? []) as unknown as TaskRow[];
  const instances = (ins ?? []) as { task_id: string; is_done: boolean }[];
  const byId = new Map(tasks.map((x) => [x.id, x]));
  let total = 0;
  let done = 0;
  tasks.forEach((task) => {
    if (task.recurrence === "none" || !taskOccursOn(task, today)) return;
    total += 1;
    if (instances.some((i) => i.task_id === task.id && i.is_done)) done += 1;
  });
  instances.forEach((inst) => {
    const task = byId.get(inst.task_id);
    if (!task || task.recurrence !== "none") return;
    total += 1;
    if (inst.is_done) done += 1;
  });
  return { total, done };
}

function todayLine(c: DayCount): string {
  const left = c.total - c.done;
  if (c.total === 0) return "Hôm nay chưa có việc nào, thong thả nha";
  if (left === 0) return `Xong hết ${c.total} việc hôm nay rồi, giỏi quá`;
  if (c.done === 0) return `Hôm nay có ${c.total} việc, cố lên nha`;
  return `Xong ${c.done}/${c.total} việc rồi, còn ${left} việc nữa thôi`;
}

function Home() {
  const { user, profile } = useAuth();
  const name = profile?.display_name || user?.email?.split("@")[0] || "bạn";
  const initial = name.charAt(0).toUpperCase();
  const hello = useMemo(() => greeting(new Date().getHours()), []);

  // Câu quote: chọn ngẫu nhiên mỗi lần tải trang, bấm nút để đổi câu khác
  const [qi, setQi] = useState(() => Math.floor(Math.random() * QUOTES.length));
  const quote = QUOTES[qi];
  const nextQuote = () =>
    setQi((cur) => (cur + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length);

  // Số việc hôm nay cho dòng động viên dưới lời chào
  const [count, setCount] = useState<DayCount | null>(null);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadTodayCount().then((c) => {
      if (alive) setCount(c);
    });
    return () => {
      alive = false;
    };
  }, [user]);

  return (
    <div className="min-h-screen flex flex-col items-center px-6 py-14">
      <div className="w-full max-w-4xl">
        {/* Lời chào */}
        <div className="flex items-center gap-4 mb-6">
          <Avatar className="size-14 ring-2 ring-primary/30">
            {profile?.avatar_url && <AvatarImage src={profile.avatar_url} />}
            <AvatarFallback className="bg-primary/20 text-primary text-lg font-semibold">
              {initial}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="text-muted-foreground text-sm sm:text-base">{hello}</div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
              {name} ơi! <span className="text-2xl">🌾</span>
            </h1>
            {count && (
              <Link
                to="/lich"
                className="mt-1 inline-block text-sm sm:text-base font-medium text-primary hover:underline animate-in fade-in duration-500"
              >
                {todayLine(count)}
              </Link>
            )}
          </div>
        </div>

        {/* Câu quote động lực */}
        <div className="relative rounded-2xl border bg-muted/40 px-10 py-6 text-center mb-10">
          <blockquote key={qi} className="animate-in fade-in duration-700">
            <p className="text-base sm:text-lg font-medium italic text-foreground/90">
              “{quote.text}”
            </p>
            {quote.author && (
              <footer className="mt-2 text-sm text-muted-foreground">— {quote.author} —</footer>
            )}
          </blockquote>
          <button
            type="button"
            onClick={nextQuote}
            aria-label="Đổi câu khác"
            title="Đổi câu khác"
            className="absolute right-2 top-2 size-8 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>

        {/* Lưới thẻ điều hướng */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CARDS.map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.to}
                to={c.to}
                className="group surface rounded-xl border p-4 flex items-center gap-3 transition-all hover:shadow-md hover:-translate-y-0.5 hover:border-primary/40"
              >
                <div
                  className={`size-11 rounded-xl flex items-center justify-center shrink-0 ${c.tile}`}
                >
                  <Icon className={`size-5 ${c.iconColor}`} />
                </div>
                <span className="font-medium flex-1 min-w-0 truncate">{c.label}</span>
                <ChevronRight className="size-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
