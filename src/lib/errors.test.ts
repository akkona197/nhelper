import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";

describe("friendlyError", () => {
  it("đổi lỗi đăng nhập của Supabase sang tiếng Việt", () => {
    expect(friendlyError("Invalid login credentials")).toBe("Email hoặc mật khẩu chưa đúng.");
    expect(friendlyError({ message: "User already registered" })).toContain("đã có tài khoản");
    expect(friendlyError(new Error("Password should be at least 6 characters"))).toBe(
      "Mật khẩu cần ít nhất 6 ký tự.",
    );
    expect(friendlyError("Email not confirmed")).toContain("chưa được xác thực");
  });

  it("nhận ra mất mạng và hết phiên", () => {
    expect(friendlyError(new TypeError("Failed to fetch"))).toContain("Mất kết nối mạng");
    expect(friendlyError({ message: "JWT expired" })).toContain("đăng nhập lại");
  });

  it("đổi lỗi database sang lời dễ hiểu", () => {
    expect(
      friendlyError({ message: 'new row violates row-level security policy for table "tasks"' }),
    ).toBe("Bạn không có quyền với dữ liệu này.");
    expect(friendlyError({ message: 'duplicate key value violates unique constraint "x"' })).toBe(
      "Dữ liệu này đã tồn tại.",
    );
  });

  it("giữ nguyên lời tiếng Việt do app tự viết", () => {
    const msg = "Bạn đã gửi 10 góp ý trong 24 giờ qua. Hãy quay lại vào ngày mai nhé.";
    expect(friendlyError({ message: msg })).toBe(msg);
  });

  it("lỗi lạ, rỗng hoặc không phải lỗi thì dùng câu mặc định, không lộ tiếng Anh kỹ thuật", () => {
    const fallback = "Chưa thực hiện được thao tác. Bạn thử lại sau ít phút.";
    expect(friendlyError({ message: "PGRST116: JSON object requested" })).toBe(fallback);
    expect(friendlyError(null)).toBe(fallback);
    expect(friendlyError(undefined)).toBe(fallback);
    expect(friendlyError({})).toBe(fallback);
    expect(friendlyError("x", "Chưa lưu được.")).toBe("Chưa lưu được.");
  });
});
