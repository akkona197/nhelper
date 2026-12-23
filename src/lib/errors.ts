/**
 * Đổi lỗi kỹ thuật (tiếng Anh, từ Supabase hoặc trình duyệt) thành lời tiếng Việt
 * nói rõ chuyện gì và làm gì tiếp. Mọi toast lỗi phải đi qua hàm này, không hiện
 * nguyên error.message của thư viện cho người dùng.
 */
const RULES: Array<[RegExp, string | ((m: RegExpMatchArray) => string)]> = [
  [/invalid login credentials/i, "Email hoặc mật khẩu chưa đúng."],
  [
    /email not confirmed/i,
    "Email chưa được xác thực. Bạn mở thư xác thực trong hộp mail rồi đăng nhập lại.",
  ],
  [
    /user already registered|already been registered/i,
    "Email này đã có tài khoản. Bạn chuyển sang Đăng nhập nhé.",
  ],
  [/password should be at least (\d+)/i, (m) => `Mật khẩu cần ít nhất ${m[1]} ký tự.`],
  [
    /weak password|password is too weak/i,
    "Mật khẩu quá yếu. Bạn chọn mật khẩu dài và khó đoán hơn.",
  ],
  [/unable to validate email|invalid email|invalid format/i, "Email chưa đúng định dạng."],
  [/signups? not allowed|signup is disabled/i, "Hiện chưa mở đăng ký tài khoản mới."],
  [
    /rate limit|too many requests|security purposes/i,
    "Bạn thao tác quá nhanh. Đợi một phút rồi thử lại.",
  ],
  [
    /failed to fetch|networkerror|network request failed|load failed/i,
    "Mất kết nối mạng. Kiểm tra mạng rồi thử lại.",
  ],
  [
    /jwt expired|invalid jwt|not authenticated|session.*(missing|expired)/i,
    "Phiên đăng nhập đã hết hạn. Bạn đăng nhập lại nhé.",
  ],
  [/row-level security|permission denied/i, "Bạn không có quyền với dữ liệu này."],
  [/duplicate key/i, "Dữ liệu này đã tồn tại."],
  [
    /violates check constraint|value too long|invalid input/i,
    "Dữ liệu nhập chưa hợp lệ. Bạn kiểm tra lại rồi thử lại.",
  ],
  [/payload too large|exceeded the maximum|too large/i, "Tệp quá lớn. Bạn chọn tệp nhỏ hơn."],
];

const DEFAULT = "Chưa thực hiện được thao tác. Bạn thử lại sau ít phút.";
// Có dấu tiếng Việt: lời do chính app hoặc database của app viết, giữ nguyên.
const VIETNAMESE = /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i;

export function friendlyError(error: unknown, fallback: string = DEFAULT): string {
  const message =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message ?? "")
        : "";
  if (!message) return fallback;
  if (VIETNAMESE.test(message)) return message;
  for (const [pattern, text] of RULES) {
    const m = message.match(pattern);
    if (m) return typeof text === "string" ? text : text(m);
  }
  return fallback;
}
