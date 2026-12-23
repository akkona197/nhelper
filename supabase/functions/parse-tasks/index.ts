// Parse a free-form message into structured task suggestions using the Claude API
// (Anthropic Messages API, structured outputs).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";
// Haiku 5.5: model re & nhanh, du cho tac vu boc tach task. Doi qua env ANTHROPIC_MODEL neu can.
const MODEL = Deno.env.get("ANTHROPIC_MODEL") || "claude-haiku-5-5";
// Gioi han do dai dau vao: chan viec dan van ban rat dai lam ton chi phi API.
const MAX_MESSAGE_CHARS = 8000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { message, now } = await req.json();
    if (!message || typeof message !== "string" || !message.trim()) {
      return json({ error: "message is required" }, 400);
    }
    if (message.length > MAX_MESSAGE_CHARS) {
      return json(
        {
          error: `Đoạn văn quá dài (tối đa ${MAX_MESSAGE_CHARS} ký tự). Hãy chia nhỏ rồi thử lại.`,
        },
        413,
      );
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY chua duoc cau hinh" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // "now" do client gui len va duoc chen vao system prompt, nen chi nhan dung dinh dang
    // ISO 8601 (gio dia phuong kem do lech mui gio, hoac UTC). Moi thu khac dung gio server.
    // Giu nguyen chuoi cua client de khong mat mui gio: "ngay mai", "thu 6" phai tinh theo
    // ngay cua nguoi dung, khong phai ngay UTC.
    const ISO = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;
    const m = typeof now === "string" ? now.match(ISO) : null;
    const valid = m && !Number.isNaN(new Date(now).getTime());
    const referenceTime = valid ? (now as string) : new Date().toISOString();
    const ref = referenceTime.match(ISO)!;
    const WEEKDAYS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
    const weekday =
      WEEKDAYS[new Date(Date.UTC(Number(ref[1]), Number(ref[2]) - 1, Number(ref[3]))).getUTCDay()];
    const offset = ref[5] === "Z" ? "+00:00" : ref[5];

    const systemPrompt = `Bạn là trợ lý bóc tách công việc từ tin nhắn/email mà người khác giao. Người dùng dán vào một đoạn văn (tiếng Việt hoặc Anh). Trích xuất các ĐẦU VIỆC cần làm và CHỈ trả về JSON đúng schema.

CÁCH GOM/TÁCH (quan trọng nhất):
- Mỗi ĐẦU VIỆC cụ thể (một deliverable) = ĐÚNG 1 task. Ví dụ "làm slide báo cáo" và "chuẩn bị meeting quản lý" là 2 task khác nhau.
- KHÔNG tách một đầu việc thành nhiều task chỉ vì nó được viết trên nhiều dòng. Các dòng mô tả/điều kiện của cùng một việc phải gộp vào description của task đó.
- KHÔNG gộp nhiều đầu việc khác nhau vào chung 1 task.
- Các dòng chỉ là NHÃN hoặc THÔNG TIN (ví dụ "Kênh:", "Người phụ trách:", "PIC:", tên người, đường link, tiêu đề tuần như "W32") KHÔNG phải là task. Đưa các chi tiết này vào description của task liên quan, tuyệt đối không tạo task riêng cho chúng.
- Nếu một dòng chỉ là thông tin chung/tiêu đề, không có hành động cần làm thì bỏ qua.

TỪNG TRƯỜNG:
- title: động từ + đối tượng, ngắn gọn (vd "Làm slide báo cáo tuần W32").
- description: gộp đủ ngữ cảnh quan trọng (kênh, người phụ trách, link, điều kiện). Nếu thông tin thiếu thì để ngắn gọn, KHÔNG bịa thêm. Nếu không có gì để ghi thì để null.
- priority: "high" nếu có "gấp/urgent/asap/trước hạn...", "low" nếu "khi nào rảnh/khi tiện", còn lại "medium".
- estimate_minutes: ước lượng thời gian (15, 30, 60, 90, 120...).
- deadline: chuỗi ISO 8601 có offset, hoặc null. Suy ra từ "thứ 4", "trước thứ 6", "ngày mai 5h chiều", "cuối tuần này"... Mốc thời gian hiện tại theo đồng hồ của người dùng: ${referenceTime} (${weekday}). Mọi deadline phải ghi theo đúng múi giờ ${offset} của người dùng. Nếu chỉ có ngày, đặt 18:00 theo múi giờ đó. Không rõ thì để null.
- Nếu không có việc rõ ràng, trả {"tasks": []}.

VÍ DỤ:
Input:
"""
An gửi tasklist tuần W32:
Thứ 4: Slide báo cáo tuần - các PIC check report W31 & input lên slide
Kênh: Team A
Người phụ trách: Bình Trần
Thứ 6: chuẩn bị meeting quản lý, gửi tài liệu trước 5h chiều
"""
Output:
{"tasks":[
  {"title":"Làm slide báo cáo tuần W32","description":"Các PIC check report W31 và input lên slide. Kênh: Team A, người phụ trách: Bình Trần.","priority":"medium","estimate_minutes":60,"deadline":null},
  {"title":"Chuẩn bị meeting quản lý","description":"Chuẩn bị và gửi tài liệu trước 5h chiều thứ 6.","priority":"high","estimate_minutes":60,"deadline":null}
]}`;

    // Structured outputs: ep model tra ve JSON dung schema. additionalProperties:false
    // va liet ke du required (truong khong bat buoc dung type nullable).
    const schema = {
      type: "object",
      properties: {
        tasks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: ["string", "null"] },
              priority: { type: "string", enum: ["low", "medium", "high"] },
              estimate_minutes: { type: "number" },
              deadline: { type: ["string", "null"] },
            },
            required: ["title", "description", "priority", "estimate_minutes", "deadline"],
            additionalProperties: false,
          },
        },
      },
      required: ["tasks"],
      additionalProperties: false,
    };

    const resp = await fetch(ANTHROPIC_API, {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2026-10-21",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2048,
        thinking: { type: "disabled" }, // Haiku 5.5: tat thinking cho nhanh (cho phep o effort <= high)
        system: systemPrompt,
        messages: [{ role: "user", content: message }],
        output_config: { format: { type: "json_schema", schema } },
      }),
    });

    const raw = await resp.text();
    if (!resp.ok) {
      console.error("Anthropic API error", resp.status, raw);
      // Chi tiet loi chi ghi vao log server, khong tra ve trinh duyet.
      return json(
        { error: "Dịch vụ AI đang lỗi, bạn thử lại sau ít phút." },
        resp.status === 429 ? 429 : 502,
      );
    }

    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      console.error("Anthropic non-JSON", raw.slice(0, 500));
      return json({ error: "Dịch vụ AI đang lỗi, bạn thử lại sau ít phút." }, 502);
    }

    if (data?.stop_reason === "refusal") {
      console.error("Anthropic refusal", JSON.stringify(data?.stop_details));
      return new Response(JSON.stringify({ error: "AI tu choi xu ly noi dung nay" }), {
        status: 422,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Structured outputs tra JSON trong text block.
    const textBlock = Array.isArray(data?.content)
      ? data.content.find((b: any) => b?.type === "text")
      : null;
    let parsed: any = null;
    try {
      parsed = textBlock?.text ? JSON.parse(textBlock.text) : null;
    } catch (e) {
      console.error("parse Claude output failed", e, textBlock?.text?.slice(0, 500));
    }

    if (!parsed) {
      return json({ error: "Dịch vụ AI đang lỗi, bạn thử lại sau ít phút." }, 502);
    }

    const tasks = Array.isArray(parsed?.tasks) ? parsed.tasks : [];

    return new Response(JSON.stringify({ tasks, model: data?.model || MODEL }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("parse-tasks error", e);
    return json({ error: "Có lỗi khi xử lý, bạn thử lại sau ít phút." }, 500);
  }
});
