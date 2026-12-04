# Leonardo Command Center for Codex

Leonardo Command Center gồm một bảng xem hồ sơ Antigravity và công cụ giao việc trong chat Codex. Plugin chạy cục bộ. Chat chia việc, gọi các hồ sơ trên cùng máy và kiểm chứng kết quả.

## Cài trong Codex Desktop

1. Chạy `codex plugin marketplace add baonguyenduong254-cmd/leonardo-command-center`. Trong Codex Desktop, mở **Plugins**, chọn nguồn **Leonardo Command Center** rồi cài plugin cùng tên. Bạn cũng có thể chạy `codex plugin add leonardo-command-hub@leonardo-local`. Bản này dùng Windows và Node.js 22 trở lên trong PATH.
2. Tải hoặc clone repo, vào thư mục [command-center/codex-hub](.) và chạy `Register-Project.ps1` với đúng thư mục dự án và nhóm tài khoản.

```powershell
.\Register-Project.ps1 -ProjectPath 'D:\Work\MyProject' -Pool company
```

3. Mở chat Codex mới trong dự án đó. Gọi skill **command-hub** hoặc nói “Dùng Leonardo Command Center chia việc này thành các bước, giao cho các hồ sơ phù hợp rồi kiểm tra kết quả giúp tui.”

Để xem các hồ sơ đã cấu hình, chọn **Leonardo Command Center** từ thanh bên hoặc bảng cạnh chat trên phiên bản Desktop hỗ trợ MCP Apps. Bạn cũng có thể nhắc plugin trong chat và yêu cầu “Mở bảng Leonardo Command Center”.

## Quyền và cách phân việc

- Mỗi dự án dùng một nhóm `company` hoặc `personal`. Plugin đối chiếu đúng thư mục đã đăng ký. Nó không chuyển việc sang nhóm kia khi một tài khoản hết hạn mức hoặc chưa đăng nhập.
- Các hồ sơ Codex có thể đọc hoặc sửa dự án theo chế độ được yêu cầu. Hub đọc quota Codex qua App Server, chọn trong nhóm được phép và loại hồ sơ đã biết là hết hạn mức. Với Claude và Copilot, Hub chỉ dùng quota mà AGY đã cập nhật trong 90 giây gần nhất. Nếu thiếu dữ liệu hoặc dùng Gemini, quota được hiển thị là chưa rõ. Các lượt Codex do plugin khởi chạy lấy một khóa cục bộ để tránh chạy song song trên Windows. Nếu AGY đang chạy một hồ sơ Codex khác, hãy đợi lượt đó xong trước khi dùng Hub trên Codex.
- Có thể cấp quyền tư vấn theo từng dự án bằng `-Advisers claude` với nhóm Company, hoặc `-Advisers copilot,gemini` với Personal. Chỉ bật khi nội dung mô tả được phép gửi cho nhà cung cấp tương ứng. Chế độ tư vấn gửi bản mô tả cần thiết và chạy ở thư mục tạm không chứa dự án. Plan mode của nhà cung cấp là giới hạn do nhà cung cấp thực thi. Phiên chưa đăng nhập cần được xử lý trong công cụ của nhà cung cấp.
- Mỗi lần gọi giao một phần việc và chờ kết quả trong khoảng ba phút. Nếu chưa xác nhận được một lượt sửa đã dừng, hãy kiểm tra dự án trước khi thử lại.
- Hồ sơ và việc đăng nhập do bản AGY đã cài quản lý. Gói này chứa phần điều phối và không chứa dữ liệu tài khoản. Đăng ký dự án được lưu riêng trong `%LOCALAPPDATA%\LeonardoCodexDesktopHub\projects.json`.

## Bản Antigravity tương thích

Plugin Codex dùng các hồ sơ của bản Windows đã đóng gói, kể cả bản gọi Node.js theo tên lệnh, với thư mục `%USERPROFILE%\.gemini\config\plugins\codex-hub` và dữ liệu tại `%LOCALAPPDATA%\LeonardoCodexHub\data`. Bản Antigravity cài từ `Run.bat` của repo dùng danh mục hồ sơ riêng. Tích hợp danh mục đó sẽ cần một adapter bổ sung. Bản Codex hiện nhận tối đa 5 hồ sơ Codex cùng Claude, Copilot và Gemini từ bản đóng gói.

## Dựng từ mã nguồn

Trong `command-center`, chạy `npm ci` rồi `node codex-hub/build.mjs --repo` để cập nhật bản chạy và thông báo giấy phép trong thư mục plugin. Marketplace GitHub dùng bản chạy đã dựng sẵn.
