# Leonardo Command Center

Leonardo Command Center gồm một bảng quản lý hồ sơ Antigravity và công cụ giao việc trong chat cục bộ. Chat chia việc, gọi các hồ sơ trên cùng máy và kiểm chứng kết quả.

## Cài trong Codex Desktop

1. Chạy `codex plugin marketplace add baonguyenduong254-cmd/leonardo-command-center`. Trong Codex Desktop, mở **Plugins**, chọn nguồn **Leonardo Command Center** rồi cài plugin cùng tên. Bạn cũng có thể chạy `codex plugin add leonardo-command-hub@leonardo-local`. Bản này dùng Windows và Node.js 22 trở lên trong PATH.
2. Để cho phép đọc hoặc sửa tệp dự án, tải hoặc clone repo, vào thư mục [command-center/codex-hub](.) và chạy `Register-Project.ps1` với đúng thư mục dự án và nhóm tài khoản.

```powershell
.\Register-Project.ps1 -ProjectPath 'D:\Work\MyProject' -Pool company
```

3. Trong chat cục bộ, nhắc **@Leonardo Command Center** và giao việc. Ví dụ “Dùng Leonardo Command Center chia việc này thành các bước, giao cho các hồ sơ phù hợp rồi kiểm tra kết quả giúp tui.” Với việc tư vấn trong chat không gắn dự án, chỉ định **Công việc** hoặc **Cá nhân**.

Plugin này cần chạy trên Windows và đọc hồ sơ CLI trên máy. Có thể nhắc plugin trong các chat chạy cục bộ trên ChatGPT Desktop khi chế độ và workspace đang dùng hỗ trợ plugin cục bộ. Chat trên web, điện thoại và môi trường cloud không khởi chạy bộ thực thi này. [Hỗ trợ plugin chạy cục bộ](https://developers.openai.com/plugins/deploy/desktop-only)

## Hồ sơ và hạn mức

- Mở **Leonardo Command Center** trong app, hoặc nhắc plugin trong chat và yêu cầu “Mở bảng Leonardo Command Center”. Chọn **Đăng nhập** để mở cửa sổ chính thức của nhà cung cấp cho hồ sơ tương ứng. Tự hoàn tất đăng nhập, sau đó bấm **Làm mới hạn mức**.
- Bảng hiển thị quota còn lại và thời điểm làm mới theo số liệu có sẵn. Codex trả về số liệu trực tiếp. Claude và Copilot dùng lần đo gần nhất trong Antigravity và đánh dấu dữ liệu cũ. Gemini có thể chưa có số liệu quota. Trạng thái Copilot và Gemini dựa trên phiên lưu cục bộ, nhà cung cấp vẫn xác thực phiên khi thực thi.
- Bỏ chọn **Cho phép giao việc** để tạm dừng hồ sơ. **Giữ lại** đặt phần trăm quota tối thiểu cho việc giao tác vụ, dựa trên chu kỳ có phần trăm còn lại thấp nhất. Khi đặt ngưỡng lớn hơn 0, Leonardo chờ số liệu mới trước khi dùng hồ sơ. Đặt 0 để dùng đến giới hạn nhà cung cấp. Cài đặt này áp dụng trong Leonardo và không thay đổi hạn mức của nhà cung cấp.
- Nút **Gửi yêu cầu vào chat** chuyển nội dung bạn nhập để chat lập kế hoạch và điều phối. Bạn cũng có thể nhắc plugin trực tiếp trong chat cục bộ.

## Quyền và cách phân việc

- Mỗi dự án dùng một nhóm `company` hoặc `personal`. Plugin đối chiếu đúng thư mục đã đăng ký. Nó không chuyển việc sang nhóm kia khi một tài khoản hết hạn mức hoặc chưa đăng nhập.
- Các hồ sơ Codex có thể đọc hoặc sửa dự án theo chế độ được yêu cầu. Hub chọn trong nhóm được phép và loại hồ sơ hết hạn mức. Khi xét mức giữ lại cho Claude hoặc Copilot, Hub dùng dữ liệu Antigravity cập nhật trong 90 giây gần nhất. Các lượt Codex do plugin khởi chạy lấy một khóa cục bộ để tránh chạy song song trên Windows. Nếu Antigravity đang chạy một hồ sơ Codex khác, hãy đợi lượt đó xong trước khi dùng Hub.
- Có thể cấp quyền tư vấn theo từng dự án bằng `-Advisers claude` với nhóm Company, hoặc `-Advisers copilot,gemini` với Personal. Chỉ bật khi nội dung mô tả được phép gửi cho nhà cung cấp tương ứng. Chế độ tư vấn gửi bản mô tả cần thiết và chạy ở thư mục tạm không chứa dự án. Plan mode của nhà cung cấp là giới hạn do nhà cung cấp thực thi. Phiên chưa đăng nhập cần được xử lý trong công cụ của nhà cung cấp.
- Mỗi lần gọi giao một phần việc và chờ kết quả trong khoảng ba phút. Nếu chưa xác nhận được một lượt sửa đã dừng, hãy kiểm tra dự án trước khi thử lại.
- Nhà cung cấp lưu phiên đăng nhập trong hồ sơ Antigravity đã cài. Leonardo lưu đăng ký dự án trong `%LOCALAPPDATA%\LeonardoCodexDesktopHub\projects.json` và điều kiện giao việc trong thư mục `profile-policies` bên cạnh.

## Bản Antigravity tương thích

Plugin Codex dùng các hồ sơ của bản Windows đã đóng gói, kể cả bản gọi Node.js theo tên lệnh, với thư mục `%USERPROFILE%\.gemini\config\plugins\codex-hub` và dữ liệu tại `%LOCALAPPDATA%\LeonardoCodexHub\data`. Bản Antigravity cài từ `Run.bat` của repo dùng danh mục hồ sơ riêng. Tích hợp danh mục đó sẽ cần một adapter bổ sung. Bản Codex hiện nhận tối đa 5 hồ sơ Codex cùng Claude, Copilot và Gemini từ bản đóng gói.

## Dựng từ mã nguồn

Trong `command-center`, chạy `npm ci` rồi `node codex-hub/build.mjs --repo` để cập nhật bản chạy và thông báo giấy phép trong thư mục plugin. Marketplace GitHub dùng bản chạy đã dựng sẵn.
