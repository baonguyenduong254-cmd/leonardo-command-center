# Leonardo Command Center

**Leonardo Command Center for Antigravity** là công cụ Windows để cài bảng điều khiển vào Antigravity App và tự chỉnh màu, ảnh nền, CSS, logo trong ứng dụng và icon lối tắt trên Desktop. Mở `Run.bat` để dùng giao diện tiếng Việt.

Repo gồm mã nguồn, công cụ cài đặt và tài liệu. Bạn tự chọn ảnh, icon, CSS và tự thêm các hồ sơ CLI muốn sử dụng.

## Leonardo Command Center for Codex

The Codex Desktop plugin shows local provider accounts and quotas, and delegates tasks to eligible profiles. See the [English installation and usage guide](command-center/codex-hub/README.md) to set up account pools and project access.

## Leonardo Command Center for Antigravity

### 1. Chuẩn bị

- Windows 10 hoặc 11 bản 64 bit. Bộ cài có bản Node.js cho x64 và ARM64. Việc kiểm tra trên Windows thực hiện với x64.
- **Google Antigravity App** từ phiên bản **2.34.0** để mở bảng Command Center tương tác. Phiên bản 2.37.0 là cơ sở của phần tùy biến giao diện. Antigravity CLI và Antigravity IDE hiển thị kết quả MCP dạng văn bản. [Tải Antigravity App](https://antigravity.google/download) · [Tài liệu MCP Apps](https://antigravity.google/docs/mcp-apps)
- Node.js **22.x hoặc 24.x trở lên**, có npm, để cài Command Center hoặc mở Antigravity với giao diện tùy biến. Nếu chưa có, dùng nút **Cài Node.js** trong công cụ để lấy bản Node.js 24 portable. [Tải Node.js](https://nodejs.org/en/download)
- Kết nối mạng khi tải Node.js, tải thư viện lần đầu hoặc gọi dịch vụ của nhà cung cấp AI. Quy trình cài mặc định chạy trong tài khoản Windows hiện tại, không cần quyền quản trị.

### 2. Tải và mở công cụ

1. Trên trang GitHub của repo, chọn **Code → Download ZIP**. [Hướng dẫn tải ZIP của GitHub](https://docs.github.com/en/repositories/working-with-files/using-files/downloading-source-code-archives)
2. Nhấp chuột phải vào ZIP và chọn **Extract All** hoặc **Giải nén tất cả**. Giữ nguyên các thư mục đi kèm.
3. Trong thư mục đã giải nén, nhấp đúp **`Run.bat`**. Giữ cửa sổ công cụ mở cho tới khi thao tác đang chạy hoàn tất.
4. Chọn tab **Command Center** để cài bảng điều khiển, hoặc **Giao diện và icon** để chỉnh ngoại hình. Bạn có thể dùng riêng từng phần.

### 3. Cài và mở Command Center

1. Trong tab **Command Center**, nếu công cụ báo thiếu Node.js hoặc npm, bấm **Cài Node.js** và chờ hoàn tất. Nút này tải ZIP từ `nodejs.org` và kiểm tra SHA-256 trước khi giải nén vào thư mục người dùng.
2. Nếu muốn chỉnh diện mạo của bảng, bấm **Chọn…** ở mục **CSS cho Command Center** hoặc **Logo Command Center**. Dùng CSS `.css` tối đa 2 MB hoặc logo `.png` tối đa 4 MB.
3. Bấm **Cài / cập nhật Command Center**. Công cụ tải các thư viện đã khóa phiên bản qua npm và cài plugin vào hồ sơ Antigravity của tài khoản Windows hiện tại.
4. Thoát hẳn Antigravity rồi mở lại. Trong Antigravity App, mở **Plugins → Leonardo Command Center for Antigravity** ở thanh bên trái để dùng bảng toàn màn hình. Trong một cuộc trò chuyện, bạn cũng có thể mở **Leonardo Command Center for Antigravity** từ mục **Plugins** trong menu `+` hoặc `⋯` của bảng bên. [Các vị trí mở MCP Apps](https://antigravity.google/docs/mcp-apps#where-mcp-apps-appear)
5. Nếu chưa thấy mục **Leonardo Command Center for Antigravity**, mở **Customizations → Installed** và kiểm tra plugin đã hoạt động. Để khởi động lại máy chủ plugin, mở chi tiết plugin → **MCP → ⋮ → Restart**. [Quản lý plugin trong Antigravity](https://antigravity.google/docs/plugins#managing-plugins-by-surface)

#### Thêm hồ sơ của bạn

- Cài CLI hoặc ứng dụng tương ứng với hồ sơ bạn muốn thêm. [Codex CLI](https://developers.openai.com/codex/cli/) · [Claude Code](https://code.claude.com/docs/en/quickstart) · [GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli) · [Gemini CLI](https://geminicli.com/docs/get-started/) · [Google Colab qua `colab-mcp`](https://github.com/googlecolab/colab-mcp) · [Zed](https://zed.dev/docs/installation)

1. Trong Command Center, chọn **Add profile**, chọn nhà cung cấp, đặt nhãn dễ nhận biết và chọn nhóm cá nhân hoặc công việc. Nhập đường dẫn đầy đủ tới tệp thực thi `.exe` của chương trình. Riêng Gemini CLI, dùng đường dẫn tới tệp khởi động `.js`, `.mjs` hoặc `.cjs` của gói đã cài.
2. Chọn **Sign In** nếu hồ sơ cần đăng nhập. Hoàn tất bước đăng nhập của nhà cung cấp trong cửa sổ được mở, rồi quay lại Command Center và bấm **Refresh**. Dùng **Edit** nếu cần đổi nhãn hoặc đường dẫn.
3. Chọn hồ sơ và mô hình khi bảng có danh sách mô hình. Bảng hiển thị trạng thái và hạn mức khi nhà cung cấp trả về dữ liệu. Mở bảng cạnh cuộc trò chuyện nếu bạn muốn chuyển yêu cầu của hồ sơ đã chọn vào cuộc trò chuyện Antigravity. Zed được mở riêng để bạn tiếp tục trong ứng dụng đó.

Hồ sơ mới bắt đầu trống. Bạn tự đăng nhập qua công cụ của từng nhà cung cấp. Khi bạn gửi yêu cầu từ một hồ sơ, CLI hoặc ứng dụng tương ứng xử lý nó theo quyền và hạn mức của tài khoản bạn đã đăng nhập.

### 4. Tùy biến màu, ảnh nền và icon

1. Mở `Run.bat` và chọn **Giao diện và icon**. Nếu công cụ chưa thấy Node.js, cài bằng nút **Cài Node.js** trong tab **Command Center**. Nếu công cụ không tự tìm thấy Antigravity, dùng **Chọn…** ở mục đường dẫn ứng dụng và trỏ đến `Antigravity.exe` của bản Antigravity App đã cài.
2. Chọn các mục bạn muốn chỉnh. Bạn có thể bỏ trống từng mục để dùng giá trị mặc định của Antigravity.

   | Mục | Cách dùng |
   | --- | --- |
   | **Màu nền**, **Màu chữ**, **Màu nhấn**, **Màu thanh bên** | Chọn màu hoặc nhập mã `#RRGGBB`, ví dụ `#223344`. |
   | **Ảnh nền** | Bấm **Chọn…**, dùng ảnh PNG, JPG hoặc WebP trên máy, tối đa 4 MB. Chỉnh **Độ hiện ảnh nền (%)** từ 10% đến 100% để chữ dễ đọc trên ảnh. |
   | **CSS cho Antigravity** | Dùng tệp `.css` mã hóa UTF-8, tối đa 1 MB. Hỗ trợ màu, bố cục và ảnh raster nhúng trong CSS. |
   | **Logo trong Antigravity** | Chọn ảnh `.png` của bạn, tối đa 2 MB. |
   | **Icon lối tắt Windows** | Chọn tệp `.ico` của bạn, tối đa 2 MB, cho lối tắt trên Desktop. |

3. Bấm **Lưu tùy biến**. Thoát hẳn cửa sổ Antigravity đang chạy, sau đó bấm **Mở Antigravity có tùy biến**.
4. Để mở nhanh vào lần sau, bấm **Tạo lối tắt trên Desktop**. Lối tắt `Antigravity - giao dien rieng` mở Antigravity với cấu hình đã lưu và dùng icon bạn đã chọn. Nếu chỉ muốn đổi icon của lối tắt, chọn tệp `.ico` rồi bấm nút này.
5. Để quay về giao diện gốc, thoát cửa sổ có tùy biến rồi mở Antigravity từ Start hoặc lối tắt chính thức. Muốn bỏ một ảnh hay màu riêng khỏi cấu hình tùy biến, xóa giá trị tương ứng trong công cụ, lưu và mở lại.

Ảnh nền, **Logo trong Antigravity** và **Logo Command Center** là ba mục có thể chọn riêng. Đổi `.ico` chỉ đổi biểu tượng của lối tắt do công cụ tạo. Repo không đi kèm theme, ảnh nền, logo hay bộ icon cá nhân.

### 5. Cập nhật, gỡ cài đặt và dữ liệu trên máy

- **Cập nhật Command Center** bằng cách tải bản mới của repo, giải nén, chạy `Run.bat` trong thư mục mới và bấm **Cài / cập nhật Command Center**. Đóng và mở lại Antigravity để dùng bản mới.
- **Gỡ plugin** bằng nút **Gỡ Command Center** rồi mở lại Antigravity. Công cụ giữ lại hồ sơ để bạn có thể dùng khi cài lại. Bạn cũng có thể quản lý plugin đã cài qua **Customizations → Installed**. [Vị trí plugin trên máy](https://antigravity.google/docs/plugins#manual-plugin-installation)
- **Bỏ lối tắt tùy biến** bằng cách xóa lối tắt do công cụ tạo trên Desktop. Nếu đã đổi vị trí thư mục chứa `Run.bat`, xóa lối tắt cũ rồi tạo lại từ thư mục mới.
- **Cài đặt cục bộ** của công cụ nằm trong `%LOCALAPPDATA%\AntigravityCommandCenter`. Antigravity cài plugin vào `%USERPROFILE%\.gemini\config\plugins\antigravity-command-center` và lưu hồ sơ ở thư mục dữ liệu riêng của plugin. Hãy giữ riêng các tệp cấu hình, ảnh và thông tin đăng nhập khi chia sẻ mã nguồn.

### 6. Xử lý lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| Nhấp `Run.bat` mà công cụ không mở | Giải nén **toàn bộ** ZIP, sau đó chạy `Run.bat` từ thư mục chứa `tools` và `command-center`. Xem thông báo còn lại trong cửa sổ lệnh nếu có. |
| Không tìm thấy Antigravity | Kiểm tra đã cài **Antigravity App** cho Windows. Trong tab tùy biến, chọn đúng tệp `Antigravity.exe`. |
| Cài Node.js hoặc plugin bị lỗi tải | Kiểm tra kết nối tới `nodejs.org` hoặc `registry.npmjs.org`, sau đó thử lại. Bạn cũng có thể cài Node.js chính thức có kèm npm rồi mở lại `Run.bat`. |
| Không thấy bảng Command Center | Kiểm tra phiên bản Antigravity App, bật plugin trong **Customizations → Installed**, rồi thoát hẳn App và mở lại. |
| Hồ sơ báo thiếu CLI hoặc chưa đăng nhập | Kiểm tra đường dẫn trong **Edit**, hoàn tất **Sign In** nếu cần và bấm **Refresh**. |
| Không thấy ảnh nền, màu hoặc icon mới | Kiểm tra định dạng tệp, vị trí ảnh trên máy và phần trăm hiển thị. Bấm **Lưu tùy biến**, đóng phiên Antigravity hiện tại và mở từ nút tùy biến hoặc lối tắt mới. |
| Giao diện không đổi sau khi Antigravity cập nhật | Mở lại công cụ để áp dụng với bản App đang dùng. Nếu bản mới đổi cấu trúc giao diện, mở bằng lối tắt chính thức để dùng giao diện gốc. |

## Mời mình ly cà phê ☕

Nếu công cụ giúp bạn tiết kiệm thời gian, bạn có thể quét mã VietQR bên dưới để mời mình một ly cà phê. Cảm ơn bạn đã dùng thử!

<a href="docs/donate-qr.png"><img src="docs/donate-qr.png" width="380" alt="Mã VietQR ủng hộ dự án qua Vietcombank"></a>
