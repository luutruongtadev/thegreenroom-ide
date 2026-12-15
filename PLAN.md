# Greenroom IDE v0.1 · Task dành cho Claude Code

Bạn chọn một task và dán nguyên khối bên dưới vào một phiên Claude Code đã mở repo [thegreenroom-ide](https://github.com/luutruongtadev/thegreenroom-ide). Mỗi khối dùng độc lập, kể cả khi PLAN.md còn ở nhánh riêng. Claude triển khai và mở PR. Bạn gửi link PR cho Codex review và quyết định khi nào merge.

## Thứ tự giao việc

| Task                           | Ưu tiên | Nhánh                  | Khi nào bắt đầu                                         |
| ------------------------------ | ------- | ---------------------- | ------------------------------------------------------- |
| T01 · Tải terminal khi cần     | P0      | claude/terminal-lazy   | Ngay                                                    |
| T02 · Debug Go với Delve       | P0      | claude/go-debug        | Ngay, song song T01                                     |
| T03 · Debug Java với Maven     | P0      | claude/java-debug      | Ngay, song song T01 và T02                              |
| T04 · RAM của WebKitGTK        | P1      | claude/webkit-memory   | Sau khi chốt T01 để tách tác động của hai thay đổi      |
| T05 · Vòng đời language server | P1      | claude/lsp-lifecycle   | Khi có kết quả T02 và T03 để kiểm tra cả lúc đang debug |
| T06 · Đo lại bản Linux         | P1      | claude/linux-benchmark | Sau khi chốt T01, T04, T05 và có bản build mới          |

**Điểm xuất phát.** Mã đã có editor, terminal, LSP và debugger. [PR #2](https://github.com/luutruongtadev/thegreenroom-ide/pull/2) đã xử lý một trường hợp thiếu PSS trong công cụ đo. Thay đổi đã có trên main. Không làm lại phần đó trong T06. Các phiên làm song song cần checkout hoặc worktree riêng. Mỗi phiên chỉ nhận một task và cập nhật tiến độ trên PR của mình.

## T01 · Tải terminal khi cần

```text
Thực hiện T01 trong luutruongtadev/thegreenroom-ide. Đọc CLAUDE.md và CONTRIBUTING.md. Tạo nhánh claude/terminal-lazy từ main mới nhất trong checkout riêng. Chỉ sửa src/features/terminal và test liên quan.

Mục tiêu là tránh tải xterm lúc người dùng chưa cần terminal. Kiểm tra lazyComponent, prefetch và loadForLiveTerminals trong src/features/terminal/index.ts cùng loader.ts. Đo trên main trước khi sửa. Giữ khả năng khôi phục phiên đang chạy, terminal nhúng và phiên từ cửa sổ khác.

So sánh request JS/CSS của hai bản production sau 10 giây ở màn hình chào và sau khi mở dự án. Dùng desktop hoặc fixture mô phỏng IPC trong e2e/fixtures.ts. Mở bằng Alt+F12, gõ lệnh, đóng rồi mở lại. Xác nhận focus, không mất phiên và không tải runtime lần hai. Chạy test terminal và pnpm build. Phân biệt số byte tải với RAM.

Push nhánh và mở một PR vào main theo mẫu repo. Ghi số đo, lệnh, kết quả và giới hạn. Thiếu bằng chứng thì mở draft. Trả link và SHA cho Codex review. Không merge.
```

## T02 · Debug Go với Delve

```text
Thực hiện T02 trong luutruongtadev/thegreenroom-ide. Đọc CLAUDE.md và CONTRIBUTING.md. Tạo nhánh claude/go-debug từ main mới nhất trong checkout riêng. Phạm vi là fixtures/go-app và test riêng cho Go. Dùng smoke/debug.test.ts làm tham chiếu, giữ file chung cho người điều phối.

Chạy go test ./... từ fixtures/go-app. Kiểm tra kịch bản Delve hiện có, sau đó kiểm tra phần còn thiếu trong IDE. Khởi chạy cmd/server trên cổng trống, đặt breakpoint trong handler GET /notes, gửi request từ localhost, xem biến truy vấn, step over, resume, kiểm tra HTTP response. Dừng và chạy lại trên cùng cổng. Kiểm tra tiến trình còn sống sau khi dừng. Dọn tiến trình do test tạo kể cả khi timeout.

Ưu tiên tái hiện lỗi và thêm test hồi quy tối thiểu. Nếu lỗi nằm trong lớp DAP dùng chung, báo tệp và bước tái hiện để tách việc. Nếu đã đủ coverage, trả log và kết luận thay vì tạo diff rỗng. Khi có thay đổi, push nhánh, mở PR vào main theo mẫu repo, ghi phiên bản Go/Delve, lệnh và kết quả. Trả link và SHA cho Codex review. Không merge.
```

## T03 · Debug Java với Maven

```text
Thực hiện T03 trong luutruongtadev/thegreenroom-ide. Đọc CLAUDE.md và CONTRIBUTING.md. Tạo nhánh claude/java-debug từ main mới nhất trong checkout riêng. Chỉ sửa fixtures/java-app hoặc test riêng cho Java. Đọc các case java và java-analyzer trong smoke/debug.test.ts, tránh sửa file dùng chung với T02.

Dùng JDK 21 và Maven. Chạy mvn test từ fixtures/java-app và ghi số test đạt, lỗi, bỏ qua. Đồng bộ Maven trong IDE. Đặt breakpoint tại book.revenueCents() trong App.java, kiểm tra book, step into OrderBook.java, resume, so sánh đầu ra với lần chạy thường rồi dừng và khởi động lại. Thử riêng java-analyzer dap và JDT LS với java-debug. Ghi rõ adapter nào đã chạy và công cụ nào còn thiếu.

Bổ sung test hồi quy cho khoảng trống thực tế. Nếu lỗi thuộc DAP chung, gửi ví dụ tái hiện cho người điều phối. Nếu đã đủ coverage, trả log thay vì tạo diff rỗng. Khi có thay đổi, push nhánh, mở PR vào main theo mẫu repo, ghi lệnh, phiên bản và kết quả từng adapter. Trả link và SHA cho Codex review. Không merge.
```

## T04 · Giảm RAM WebKitGTK trên Linux

```text
Thực hiện T04 trong luutruongtadev/thegreenroom-ide sau khi T01 đã được chốt. Đọc CLAUDE.md, CONTRIBUTING.md và ROADMAP.md. Tạo nhánh claude/webkit-memory từ main mới nhất. Tập trung vào src-tauri/src/linux_webkit.rs và nơi khởi tạo WebView trên Linux.

Đo PSS riêng cho Greenroom, WebKitWebProcess và WebKitNetworkProcess lúc mở trống, sau khi mở dự án và sau khi đóng dự án. So sánh cùng máy, cùng profile Rust, cùng cache, tối thiểu 5 lượt hợp lệ mỗi bên. Chỉ thay đổi một yếu tố có số liệu hỗ trợ. Giữ sandbox, bảo mật WebView và hành vi trên hệ điều hành khác.

Kiểm tra nhập tiếng Việt, clipboard, cuộn tệp lớn, nhiều cửa sổ và mở lại dự án. Ghi cả độ trễ và RAM. Nếu không có cải thiện lặp lại được, trả báo cáo thử nghiệm. Nếu có, push nhánh và mở PR vào main theo mẫu repo với số liệu từng lượt, trung vị và cách hoàn tác. Trả link và SHA cho Codex review. Không merge.
```

## T05 · Quản lý tiến trình Java và Go

```text
Thực hiện T05 trong luutruongtadev/thegreenroom-ide sau khi có kết quả T02 và T03. Đọc CLAUDE.md và CONTRIBUTING.md. Tạo nhánh claude/lsp-lifecycle từ main mới nhất. Tập trung vào crates/ide-lsp và test vòng đời server.

Đo số PID theo từng workspace cho gopls và java-analyzer. Mở hai tệp cùng dự án, đóng một tệp, chuyển dự án, đóng cửa sổ cuối rồi lặp 10 lần. Phân biệt server chính, tiến trình phụ, debugger và zombie. Thử đóng khi đang index, đang debug và khi server bị lỗi. Xác nhận cửa sổ còn dùng server vẫn nhận gợi ý.

Nếu phát hiện server trùng hoặc sống quá lâu, sửa tại nơi sở hữu tiến trình và thêm test tái hiện. Không dừng tiến trình theo tên toàn hệ thống. Chạy cargo test -p ide-lsp và kịch bản liên quan từ T02/T03. Nếu không tái hiện được, trả log PID và kết luận. Khi có thay đổi, push nhánh và mở PR vào main theo mẫu repo. Trả link và SHA cho Codex review. Không merge.
```

## T06 · Kiểm chứng hiệu năng bản Linux

```text
Thực hiện T06 trong luutruongtadev/thegreenroom-ide sau khi chốt T01, T04, T05. Đọc CLAUDE.md, ROADMAP.md và perf/compare/README.md. Tạo nhánh claude/linux-benchmark từ main mới nhất. Chỉ cập nhật phần kết quả trong ROADMAP.md. Áp dụng quy tắc của PR #2 về PSS. Loại mẫu thiếu dữ liệu và nêu lý do.

So sánh commit 4c1a5929d với main trên cùng máy Linux nhàn rỗi, cùng cấu hình build, JDK, Go và language server. Đo màn hình chào, fixtures/go-app và fixtures/java-app, tách cache nóng/lạnh. Với dự án có thể bắt đầu bằng python perf/compare/bench.py fixtures/go-app --apps greenroom --runs 5 --idle-secs 60. Đo màn hình chào riêng vì lệnh này mở dự án. Xác nhận gợi ý và Ctrl+B hoạt động trước khi kết luận.

Ghi từng lượt, số mẫu lỗi, trung vị PSS sau 60 giây, đỉnh khi index và thời gian có gợi ý đầu tiên. So với mục tiêu 150 MiB khi mở trống, 600 MiB cho Go và 1,2 GiB cho Java. Ghi rõ số nào chưa đo được. Push nhánh, mở PR tài liệu vào main, đính kèm log đã bỏ đường dẫn cá nhân. Trả link và SHA cho Codex review. Không merge.
```

## Bàn giao cho Codex

Dán mẫu sau vào cuộc trò chuyện với Codex khi Claude gửi kết quả. Có thể gộp nhiều PR trong một lần review.

```text
Review PR <URL> của task <mã> tại commit <SHA> theo PLAN.md.
Đọc diff so với main, kiểm tra phạm vi và chạy lại test quan trọng.
Ghi nhận xét trên PR theo mức độ, kèm tệp, dòng, cách tái hiện và kết quả mong đợi.
Kết luận có lỗi chặn merge hay không, nêu phần chưa xác minh và soạn prompt sửa cho Claude nếu cần.
Để tôi quyết định merge.
```
