# Greenroom IDE v0.1 · Phân công và review

Ưu tiên giảm RAM khi mở IDE và giữ trọn quy trình Java 21 với Maven và Go Modules. IDE cục bộ miễn phí, hoạt động khi không đăng nhập. Dịch vụ AI tùy chọn nằm ngoài đợt này.

## Đợt 1 · Hai PR độc lập

Hai agent bắt đầu từ `bc770f5d4`. Mỗi agent dùng một worktree riêng. Người điều phối giữ file này, mở PR vào `main`, đọc diff và kiểm tra lại trên commit mới nhất. Theo dõi trạng thái thực tế tại [danh sách PR](https://github.com/luutruongtadev/thegreenroom-ide/pulls).

| Người phụ trách     | Nhánh và phạm vi                                     | Kết quả cần có trước khi merge                                                                                                                                        |
| ------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent PSS           | `agent/pss-integrity` · [perf/compare](perf/compare) | Kiểm tra trường hợp thiếu số liệu bộ nhớ tiến trình. Báo rõ mẫu không đủ dữ liệu, tránh cộng giá trị thiếu thành 0. Có test lỗi cũ, mẫu đầy đủ và nền tảng thiếu PSS. |
| Agent Startup       | `agent/startup-lazy` · [src](src)                    | Xác định một module bị tải sớm. Chỉ tải khi cần, kiểm tra lần dùng đầu và khi dùng lại. So sánh phần JS tải ban đầu trên cùng cấu hình production, ghi rõ cách đo.    |
| Điều phối và review | `plan/greenroom-v01` · `PLAN.md`                     | Kiểm tra chéo phạm vi, bằng chứng và các trường hợp lỗi. Ghi nhận xét trên PR, giao lại lỗi cho agent phụ trách, kiểm tra lại sau mỗi sửa đổi.                        |

Hai PR có thể review song song. Chỉ dùng kết quả đo RAM để đánh giá thay đổi giao diện sau khi kiểm tra tính đầy đủ của số liệu. Dung lượng JS tải ban đầu và RAM của WebKit là hai chỉ số riêng.

## Đợt 2 · Việc có thể nhận tiếp

| Mã và nhánh                 | Phạm vi sở hữu                                                | Điều kiện bắt đầu và tiêu chí nghiệm thu                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WEB · `agent/webkit-memory` | Khởi tạo WebView Linux trong [src-tauri/src](src-tauri/src)   | Sau đợt 1, đo riêng WebKit và tiến trình Rust. Thử một thay đổi mỗi lần. Kiểm tra mở cửa sổ mới, nhập tiếng Việt, clipboard, cuộn tệp lớn và quay lại dự án.                                            |
| GO · `agent/go-debug`       | [fixtures/go-app](fixtures/go-app) và kịch bản debug Go       | Có thể bắt đầu ngay. Dùng Delve, đặt breakpoint trong handler, gửi request cục bộ, xem biến, bước tiếp, dừng rồi chạy lại. Kiểm tra cổng và tiến trình đã được giải phóng.                              |
| JAVA · `agent/java-debug`   | [fixtures/java-app](fixtures/java-app) và kịch bản debug Java | Có thể bắt đầu ngay. Đồng bộ Maven, chạy JUnit, dừng tại `book.revenueCents()`, kiểm tra biến và bước vào `OrderBook`. Ghi riêng kết quả java-analyzer và JDT LS với java-debug.                        |
| LSP · `agent/lsp-lifecycle` | [crates/ide-lsp](crates/ide-lsp)                              | Sau khi có kịch bản GO và JAVA, mở hai tệp cùng workspace, đóng một tệp rồi đóng dự án. Lặp 10 lần. Kiểm tra không tạo server trùng, không dừng server đang dùng và không còn server chạy sau khi đóng. |

Nếu GO và JAVA cùng phát hiện lỗi trong lớp DAP dùng chung, người điều phối giao một PR riêng cho lớp đó. Hai agent giữ kịch bản tái hiện độc lập.

## Cách nhận việc và bàn giao

1. Chọn một hàng chưa có người nhận, ghi mã việc và tên nhánh trên PR nháp. Đọc [AGENTS.md](AGENTS.md) và [CONTRIBUTING.md](CONTRIBUTING.md). Ví dụ tạo worktree cho GO từ thư mục repo gốc:

   ```sh
   git fetch origin main
   git worktree add -b agent/go-debug ../greenroom-go FETCH_HEAD
   ```

2. Tái hiện trên commit gốc, ghi phiên bản công cụ và cách kiểm tra. Chỉ sửa phạm vi đã nhận. Báo người điều phối trước khi cần chạm tệp của agent khác.
3. Chạy kiểm thử liên quan và `git diff --check`. Push nhánh riêng. Dùng [mẫu PR](.github/pull_request_template.md), ghi lệnh, kết quả, giới hạn và cách tái hiện từ commit cuối. Để PR ở dạng draft nếu còn thiếu bằng chứng.
4. Người review kiểm tra diff so với `main`, chạy lại trường hợp quan trọng, ghi mức độ, tệp, cách tái hiện và kết quả mong đợi cho từng lỗi. Agent sửa trên cùng nhánh. Chỉ đề nghị merge khi đã xử lý các lỗi chặn và kiểm tra lại commit mới. Chủ repo quyết định merge.

## Cách kiểm chứng RAM

Theo [ROADMAP.md](ROADMAP.md) và [hướng dẫn benchmark](perf/compare/README.md), đo trước và sau trên cùng máy nhàn rỗi, cùng cấu hình build, cùng commit dự án mẫu và phiên bản server. Tách cache nóng và lạnh. Đo ít nhất 5 lượt hợp lệ mỗi kịch bản, ghi số lượt lỗi, trung vị PSS sau 60 giây, đỉnh khi lập chỉ mục và thời gian đến gợi ý đầu tiên. Xác minh gợi ý và điều hướng hoạt động cả hai phía.

| Kịch bản              | Mốc tham khảo một lượt, MiB | Mục tiêu, MiB |
| --------------------- | --------------------------: | ------------: |
| Màn hình chào         |                       591,5 |           150 |
| Go · store.go         |                       816,4 |           600 |
| Java · OrderBook.java |                       767,6 |       1.228,8 |

Các mốc trên dùng dự án mẫu nhỏ. Trước khi công bố mức tiết kiệm so với IntelliJ, lặp lại trên dự án thật khoảng 50.000 dòng và công bố dữ liệu từng lượt.
