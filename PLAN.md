# The Greenroom IDE · Kế hoạch giao việc v0.1

**Đích đến** là cài Greenroom trên Linux x86_64, mở một dự án Java hoặc Go, sửa lỗi qua nhiều tệp, chạy test và debug được khi không có mạng sau khi chuẩn bị dependency. Người dùng không cần tài khoản. Toàn bộ chức năng v0.1 miễn phí. [ROADMAP.md](ROADMAP.md) giải thích lựa chọn kiến trúc và mục tiêu RAM.

## Trọng tâm phát triển từ đợt kế tiếp

Phân bổ công sức theo đợt, ước lượng theo thời gian thực hiện.

- **70% phát triển tính năng.** Ưu tiên các khoảng trống trong quy trình Java và Go ở T14–T15. Đối chiếu OpenIDEA và mã hiện tại trước khi giao việc. Mỗi đề xuất cần chỉ rõ phần đã có, nhu cầu còn thiếu và tính năng người dùng sẽ nhận được. Hỗ trợ cấu hình Spring Boot và thao tác với module hoặc benchmark Go là các ứng viên cần khảo sát.
- **20% tối ưu hiệu năng.** Ưu tiên T04–T06 và dùng T19–T21 để kiểm chứng trên dự án thật. Khảo sát chế độ tiết kiệm RAM, thu hẹp phạm vi lập chỉ mục và hiển thị mức dùng bộ nhớ của language server. Chọn thay đổi dựa trên PSS và độ phản hồi đo được.
- **10% kiểm thử chuyên biệt.** Dành cho kiểm thử hồi quy, kiểm tra chéo Java và Go và thử gói Linux. Mỗi tính năng mới vẫn kèm test trong chính PR triển khai. Điều kiện nghiệm thu và phát hành ở cuối kế hoạch tiếp tục áp dụng.

Khi giao việc, ưu tiên mở PR tính năng song song với một luồng tối ưu RAM. Dùng kết quả khảo sát để tách PR triển khai riêng cho từng khoảng trống. Giữ Java và Go trên Linux là phạm vi v0.1, với IDE chạy cục bộ miễn phí. Database Explorer, kho plugin và AI tùy chọn là ứng viên sau v0.1, tùy kết quả rà soát upstream và phản hồi cộng đồng.

## Giao việc ngay

| Phiên           | Bắt đầu                                       | Bàn giao                                                      |
| --------------- | --------------------------------------------- | ------------------------------------------------------------- |
| Claude A        | T04 · WebKitGTK                               | PSS theo tiến trình, độ trễ và kết luận giữ hay bỏ thử nghiệm |
| Claude B        | T05 · Vòng đời LSP                            | Bảng PID sau 10 vòng mở/đóng, kèm trường hợp đang debug       |
| Claude C        | T07 · CI tối thiểu                            | Kiểm tra PR trên Linux, tách khỏi quyền phát hành             |
| Claude D        | T08 · Tin cậy dự án                           | Bằng chứng mở dự án lạ an toàn và chuyển sang chế độ tin cậy  |
| Người điều phối | Theo dõi PR, chọn máy đo riêng cho T04 và T06 | Gửi URL và SHA cho Codex review, quyết định merge             |

Nếu chỉ có một phiên, ưu tiên công việc mở đường cho tính năng Java và Go theo bảng phụ thuộc, rồi dành một lượt riêng cho tối ưu RAM. Không chạy build, test nặng hay benchmark khác trên cùng máy trong lúc lấy số liệu. Các task có thể chạy song song trên máy riêng nếu không cùng sửa một tệp.

**Cách dùng với Claude Code.** Mở repo, thay T08 bằng mã cần giao rồi gửi nguyên khối sau. T04–T06 cũng có prompt đầy đủ ở dưới.

```text
Nhận duy nhất T08 trong PLAN.md của luutruongtadev/thegreenroom-ide. Đọc task, bảng phụ thuộc, quy tắc bàn giao, CLAUDE.md và CONTRIBUTING.md trên main mới nhất. Kiểm tra PR đang mở, dùng worktree riêng và tên nhánh ghi trong bảng. Nêu hành vi hiện tại, tái hiện trước khi sửa, giữ diff nhỏ và chạy kiểm tra đúng phạm vi. Nếu cần sửa phần do task khác sở hữu, gửi ví dụ tái hiện và đề xuất tách PR. Nếu đã đạt, trả bằng chứng thay vì tạo diff rỗng. Nếu có thay đổi, push nhánh và mở PR vào main của fork theo mẫu repo. Trả URL, SHA, lệnh, kết quả, giới hạn và cách hoàn tác cho Codex review. Không tự merge, tạo tag hay phát hành.
```

## Những việc đã vào main

Đối chiếu tại [262bef118](https://github.com/luutruongtadev/thegreenroom-ide/commit/262bef11844dc93409538fd6e08bc8166e9f8cec). Đây là mốc của kế hoạch, chưa phải chứng nhận cho bản phát hành.

| Task   | PR đã merge                                                                                                                                                                        | Khi nào cần kiểm tra lại                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Đo PSS | [#2](https://github.com/luutruongtadev/thegreenroom-ide/pull/2) loại mẫu thiếu PSS                                                                                                 | T06 ghi số lượt bị loại, không thay bằng số 0                                                                               |
| T01    | [#4](https://github.com/luutruongtadev/thegreenroom-ide/pull/4) tải xterm khi cần                                                                                                  | T04 mở Alt+F12, nhập lệnh, đổi cửa sổ và khôi phục phiên                                                                    |
| T02    | [#5](https://github.com/luutruongtadev/thegreenroom-ide/pull/5) debug Go trên cổng trống và [#7](https://github.com/luutruongtadev/thegreenroom-ide/pull/7) chọn Delve tương thích | Chạy [debug-go.test.ts](smoke/debug-go.test.ts) sau thay đổi công cụ, DAP hoặc vòng đời tiến trình                          |
| T03    | [#6](https://github.com/luutruongtadev/thegreenroom-ide/pull/6) dừng, chạy lại và Step Into trên hai adapter Java                                                                  | Chạy [javaDebug.test.ts](smoke/javaDebug.test.ts) và hai case Java trong bộ chung. T16 và T17 theo dõi hai quan sát còn lại |

## Bảng phụ thuộc

P0 là điều kiện cho bản thử nghiệm công khai. P1 là công việc cần kết luận trước khi chốt v0.1. P2 chỉ mở khi điều kiện ghi trên dòng đó xảy ra. Đây là thứ tự đề xuất để điều phối. Một task đo đạc được chốt bằng báo cáo có thể tái hiện kể cả khi kết luận là bỏ thay đổi. Task sửa lỗi cần kiểm tra lại đúng bản đã merge. PR đang mở chưa tính là hoàn thành.

| Task                                              | Mức | Nhánh                       | Điều kiện bắt đầu                      |
| ------------------------------------------------- | --- | --------------------------- | -------------------------------------- |
| T04 · RAM WebKitGTK                               | P1  | claude/webkit-memory        | Ngay, T01 đã merge                     |
| T05 · Vòng đời LSP                                | P1  | claude/lsp-lifecycle        | Ngay, T02 và T03 đã merge              |
| T06 · Đo bản Linux                                | P1  | claude/linux-benchmark      | T04, T05                               |
| T07 · CI cho pull request                         | P0  | claude/linux-ci             | Ngay                                   |
| T08 · Tin cậy dự án                               | P0  | claude/project-trust        | Ngay                                   |
| T09 · Phát hiện SDK và công cụ                    | P0  | claude/toolchain-check      | T08                                    |
| T10 · Làm việc ngoại tuyến                        | P0  | claude/offline-workflow     | T09, T14, T15                          |
| T11 · Nhập tiếng Việt và vị trí con trỏ           | P0  | claude/editor-ime           | Ngay                                   |
| T12 · Lưu tệp và khôi phục phiên                  | P0  | claude/safe-save            | T11                                    |
| T13 · Tìm kiếm và Git diff                        | P1  | claude/search-git           | Ngay                                   |
| T14 · Go từ sửa mã đến test                       | P0  | claude/go-workflow          | T09                                    |
| T15 · Java từ Maven đến JUnit                     | P0  | claude/java-workflow        | T09                                    |
| T16 · Phân loại stdout và stderr Java             | P1  | claude/java-output          | Ngay                                   |
| T17 · Dừng debug khi đóng workspace               | P1  | claude/debug-shutdown       | T05, T16                               |
| T18 · Chọn cấu hình Java mặc định                 | P1  | claude/java-default         | T06, T15, T16, T17                     |
| T19 · Chọn dự án thật làm đối chứng               | P1  | claude/benchmark-corpus     | Ngay                                   |
| T20 · So sánh trên dự án thật                     | P1  | claude/real-project-memory  | T06, T18, T19                          |
| T21 · Thử một tối ưu theo số đo                   | P2  | claude/memory-experiment    | T20 nếu vượt ngân sách                 |
| T22 · Nhận diện fork và nguồn cập nhật            | P0  | claude/fork-identity        | Ngay                                   |
| T23 · Giấy phép và thành phần phân phối           | P0  | claude/distribution-notices | T22                                    |
| T24 · Build gói Debian thử nghiệm                 | P0  | claude/linux-package        | T07, T22, T23                          |
| T25 · Cài mới, nâng cấp và gỡ                     | P0  | claude/linux-install        | T10, T12, T24                          |
| T26 · Kiểm thử ứng viên phát hành                 | P0  | claude/release-check        | T07–T20, T22–T25 và T21 nếu giữ tối ưu |
| T27 · Hướng dẫn cộng đồng và quyết định phát hành | P0  | claude/release-docs         | T26                                    |

## T04 · Giảm RAM WebKitGTK trên Linux

```text
Thực hiện T04 trong luutruongtadev/thegreenroom-ide sau khi T01 đã được chốt. Đọc CLAUDE.md, CONTRIBUTING.md và ROADMAP.md. Tạo nhánh claude/webkit-memory từ main mới nhất. Tập trung vào src-tauri/src/linux_webkit.rs và nơi khởi tạo WebView trên Linux.

Đo PSS riêng cho Greenroom, WebKitWebProcess và WebKitNetworkProcess lúc mở trống, sau khi mở dự án và sau khi đóng dự án. So sánh cùng máy, cùng profile Rust, cùng cache, tối thiểu 5 lượt hợp lệ mỗi bên. Chỉ thay đổi một yếu tố có số liệu hỗ trợ. Giữ sandbox, bảo mật WebView và hành vi trên hệ điều hành khác.

Kiểm tra Alt+F12 cùng phiên terminal đang chạy, nhập tiếng Việt, clipboard, cuộn tệp lớn, nhiều cửa sổ và mở lại dự án. Ghi cả độ trễ và RAM. Nếu không có cải thiện lặp lại được, trả báo cáo thử nghiệm. Nếu có, push nhánh và mở PR vào main theo mẫu repo với số liệu từng lượt, trung vị và cách hoàn tác. Trả link và SHA cho Codex review. Không merge.
```

## T05 · Quản lý tiến trình Java và Go

```text
Thực hiện T05 trong luutruongtadev/thegreenroom-ide sau khi có kết quả T02 và T03. Đọc CLAUDE.md và CONTRIBUTING.md. Tạo nhánh claude/lsp-lifecycle từ main mới nhất. Tập trung vào crates/ide-lsp và test vòng đời server.

Đo số PID theo từng workspace cho gopls, java-analyzer và JDT LS. Chạy riêng từng cấu hình Java. Mở hai tệp cùng dự án, đóng một tệp, chuyển dự án, đóng cửa sổ cuối rồi lặp 10 lần. Phân biệt server chính, tiến trình phụ, debugger và zombie. Thử đóng khi đang index, đang debug và khi server bị lỗi. Xác nhận cửa sổ còn dùng server vẫn nhận gợi ý.

Nếu phát hiện server trùng hoặc sống quá lâu, sửa tại nơi sở hữu tiến trình và thêm test tái hiện. Không dừng tiến trình theo tên toàn hệ thống. Chạy cargo test -p ide-lsp và kịch bản liên quan từ T02/T03. Nếu không tái hiện được, trả log PID và kết luận. Khi có thay đổi, push nhánh và mở PR vào main theo mẫu repo. Trả link và SHA cho Codex review. Không merge.
```

## T06 · Kiểm chứng hiệu năng bản Linux

```text
Thực hiện T06 trong luutruongtadev/thegreenroom-ide sau khi chốt T01, T04, T05. Đọc CLAUDE.md, ROADMAP.md và perf/compare/README.md. Tạo nhánh claude/linux-benchmark từ main mới nhất. Đo riêng java-analyzer và JDT LS với java-debug. Chỉ cập nhật phần kết quả trong ROADMAP.md. Áp dụng quy tắc của PR #2 về PSS. Loại mẫu thiếu dữ liệu và nêu lý do.

So sánh commit 4c1a5929d với main trên cùng máy Linux nhàn rỗi, cùng cấu hình build, JDK, Go và language server. Đo màn hình chào, fixtures/go-app và fixtures/java-app, tách cache nóng/lạnh. Với dự án có thể bắt đầu bằng python perf/compare/bench.py fixtures/go-app --apps greenroom --runs 5 --idle-secs 60. Đo màn hình chào riêng vì lệnh này mở dự án. Xác nhận gợi ý và Ctrl+B hoạt động trước khi kết luận.

Ghi từng lượt, số mẫu lỗi, trung vị PSS sau 60 giây, đỉnh khi index và thời gian có gợi ý đầu tiên. So với mục tiêu 150 MiB khi mở trống, 600 MiB cho Go và 1,2 GiB cho Java. Ghi rõ số nào chưa đo được. Push nhánh, mở PR tài liệu vào main, đính kèm log đã bỏ đường dẫn cá nhân. Trả link và SHA cho Codex review. Không merge.
```

## Môi trường và an toàn

### T07 · CI cho pull request

- **Thực hiện** — Chỉ làm workflow Linux của fork trong .github/workflows và script kiểm tra riêng nếu cần. Đọc .github/upstream-workflows, lấy đúng phiên bản Rust, Node, pnpm và gói hệ thống. Kiểm tra đường dẫn mà script hiện có còn trỏ về workflow cũ. Giữ quyền đọc, không dùng secret hoặc job phát hành trên PR.
- **Nghiệm thu** — Từ checkout sạch chạy cài đặt theo lockfile, kiểm tra định dạng, typecheck, test frontend và các crate liên quan. Tách job Rust nặng, ghi thời gian khi cache trống và khi có cache. Chứng minh một lỗi mẫu bị bắt rồi bỏ lỗi trước khi push. Nếu Actions bị tắt, ghi kết quả chạy cục bộ và phần CI chưa xác minh.

### T08 · Tin cậy dự án

- **Thực hiện** — Kiểm tra src/features/project-trust và luồng mở dự án của ide-host trên bản sao tạm. Tạo dự án có tác vụ khởi động vô hại chỉ ghi một tệp đánh dấu. Thử mở hạn chế, từ chối, tin cậy riêng dự án, đóng rồi mở lại và thu hồi quyền.
- **Nghiệm thu** — Trong chế độ hạn chế, tác vụ không chạy và người dùng đọc được mã. Sau khi cấp quyền, chạy có chủ đích thành công. Kiểm tra một thư mục cùng cấp chưa được tin cậy, cả khi mở qua liên kết tượng trưng. Ghi trạng thái tệp đánh dấu cho từng bước. Chỉ sửa phần quyết định quyền.

### T09 · Phát hiện SDK và công cụ

- **Thực hiện** — Kiểm tra src/features/tools và crates/ide-tools với PATH tạm. Lần lượt thiếu JDK, Maven, Go, gopls, Delve, java-analyzer hoặc JDT LS và java-debug. Đối chiếu .github/tool-versions.env, go.mod, pom.xml và logic chọn Delve của PR #7. Tách JDK chạy ứng dụng khỏi JVM chạy JDT LS.
- **Nghiệm thu** — Với từng lỗi, ghi thông báo, phiên bản phát hiện, cách chọn binary có sẵn và kết quả thử lại. Thử đường dẫn có dấu cách, bản không tương thích và hủy cài. Không tải lặp hoặc làm mất cấu hình hợp lệ. Chạy cargo test -p ide-tools cùng test giao diện liên quan.

### T10 · Làm việc ngoại tuyến

- **Thực hiện** — Dùng hai profile tạm. Profile A đã tải đủ dependency và công cụ, B thiếu một dependency. Ngắt mạng ngoài cho môi trường thử, giữ loopback cho DAP và HTTP của fixture. Ghi rõ những gì đã tải trước và mọi yêu cầu mạng quan sát được. Chỉ thêm test hoặc hướng dẫn tái hiện riêng.
- **Nghiệm thu** — A mở, gợi ý, sửa, chạy test và debug cả hai fixture mà không đăng nhập. B chỉ rõ thành phần thiếu, vẫn mở được mã và phục hồi khi có mạng. Xác minh dịch vụ AI không bắt buộc và mã nguồn không tự gửi đi. Nếu phát hiện rò rỉ dữ liệu, dùng SECURITY.md và tránh đăng log nhạy cảm.

## Editor và quy trình viết mã

### T11 · Nhập tiếng Việt và vị trí con trỏ

- **Thực hiện** — Giới hạn trong src/editor và test riêng. Dùng IBus trên Linux, thử Telex với “Đặng Thị Hằng”, ký tự tổ hợp, emoji trước một định danh, xuống dòng CRLF, dán nhiều dòng, undo và redo. Mở gợi ý trong lúc gõ và sau khi kết thúc composition.
- **Nghiệm thu** — So sánh văn bản lưu rồi mở lại, vị trí diagnostic, chọn vùng và Ctrl+B trên Java và Go. Kiểm tra qua lại giữa byte UTF-8 và đơn vị UTF-16. Ghi video thao tác thật cho lỗi IME, bổ sung test chuyển đổi vị trí. Nếu chỉ có test mô phỏng, ghi rõ chưa xác minh IBus.

### T12 · Lưu tệp và khôi phục phiên

- **Thực hiện** — Trên bản sao tạm, sửa hai tab, lưu một tab rồi đổi nội dung tab kia từ ngoài IDE. Thử hủy đóng cửa sổ, lưu lại, mở lại dự án, tệp chỉ đọc và thay đổi tên tệp bên ngoài. Tập trung vào luồng lưu và xử lý xung đột.
- **Nghiệm thu** — Không ghi đè âm thầm phiên bản ngoài IDE. Lỗi ghi phải giữ nội dung chưa lưu và cho thử lại. Kiểm tra hash bản gốc và bản sau thao tác, vị trí con trỏ, tab còn mở, mã hóa và xuống dòng. Có test cho hủy và thất bại khi lưu.

### T13 · Tìm kiếm và Git diff

- **Thực hiện** — Tạo repo Git tạm với tệp đã theo dõi, tệp mới, tệp bị ignore và tệp tiếng Việt. Tìm theo tên và nội dung, thay thế có xem trước, đổi tên một tệp, sửa thêm sau khi stage. So sánh giao diện với git status --short, git diff và git diff --cached.
- **Nghiệm thu** — Tìm kiếm theo đúng bộ lọc, nhảy đúng dòng, diff tách staged và unstaged. Hủy thay thế không làm đổi tệp hay index. Chỉ sửa tính năng có lỗi đầu tiên trong src/features/search hoặc src/features/vcs, tách lỗi độc lập sang task sau.

### T14 · Go từ sửa mã đến test

- **Thực hiện** — Sao chép fixtures/go-app. Dùng gopls tìm định nghĩa store.New, tìm nơi sử dụng, đổi tên xuyên tệp, định dạng và undo. Tạo lỗi kiểu rồi sửa. Làm một test đỏ, chạy lại từ giao diện, sửa cho xanh và mở vị trí lỗi từ bảng test. Đọc smoke/run.test.ts trước khi bổ sung test Go riêng.
- **Nghiệm thu** — Đối chiếu gofmt -l và go test ./... trong bản sao. Ghi số package, tên test và mã thoát. Chạy lại smoke/debug-go.test.ts để kiểm tra GET /notes, dừng rồi dùng lại cổng. Xác nhận hủy lệnh không để lại server và diff chỉ có tệp mong đợi.

### T15 · Java từ Maven đến JUnit

- **Thực hiện** — Dùng bản sao fixtures/java-app và JDK 21. Import với cache dự án mới, chạy main, đổi tên phương thức xuyên tệp, thử generic, tạo lỗi kiểu rồi sửa. Làm một assertion JUnit 5 thất bại, nhảy tới dòng lỗi, sửa và chạy lại. Dùng test Java riêng, giữ nguyên fixture gốc.
- **Nghiệm thu** — Đối chiếu javac qua mvn test và kết quả trên giao diện, gồm test bỏ qua. Lặp với java-analyzer và JDT LS, ghi riêng lỗi nạp plugin, classpath, gợi ý và chẩn đoán. Chạy lại smoke/javaDebug.test.ts. Báo rõ khác biệt ảnh hưởng lựa chọn mặc định ở T18.

## Debug và lựa chọn backend Java

### T16 · Phân loại stdout và stderr Java

- **Thực hiện** — Tái hiện ghi nhận từ PR #6 bằng JAVA_TOOL_OPTIONS=-Dgreenroom.probe=1 trên tiến trình thử, rồi bỏ biến và lặp lại. Dùng chương trình tạm ghi hai chuỗi phân biệt vào stdout và stderr. Đối chiếu java trực tiếp, Run, java-analyzer dap và JDT LS với java-debug.
- **Nghiệm thu** — Ghi loại sự kiện DAP và nội dung console. Xác định tầng đầu tiên trộn luồng hoặc lặp dòng. Sửa ở đúng tầng nếu thuộc fork, thêm test bảo toàn nội dung, thứ tự từng luồng và Unicode. Không lọc chuỗi “Picked up” để làm test xanh. Nếu thuộc adapter ngoài, bàn giao ví dụ tối thiểu và giới hạn.

### T17 · Dừng debug khi đóng workspace

- **Thực hiện** — Tái hiện cảnh báo debugStop sau khi openidea-server thoát mã 0 trong smoke/debug.test.ts. Ghi thứ tự Stop, terminated, đóng IPC và thoát tiến trình. Thử đang pause, đang chạy, bấm Stop hai lần, đóng cửa sổ cuối và đóng một trong hai workspace.
- **Nghiệm thu** — Chạy ít nhất 10 vòng mỗi ngôn ngữ, ghi PID và cổng trước/sau. Không treo, không còn tiến trình con do test tạo, không ảnh hưởng cửa sổ còn lại. Phân biệt lỗi teardown của test với lỗi sản phẩm. Không nuốt lỗi IPC chung. Chạy lại bộ debug Java và Go.

### T18 · Chọn cấu hình Java mặc định

- **Thực hiện** — So sánh hai cấu hình trên cùng máy và commit. Đo import lạnh, gợi ý đầu tiên, PSS, chẩn đoán so với javac, rename, JUnit và breakpoint. Kiểm tra thêm một ví dụ annotation processor và Lombok nếu có, ghi riêng ngoài phạm vi tối thiểu.
- **Nghiệm thu** — Viết bảng quyết định trong tài liệu Java riêng. Nêu cấu hình thực tế của languages/java.toml, cấu hình đề xuất, cách đổi và cách quay lại. Ưu tiên tính đúng và khả năng debug. Nếu cần đổi mặc định, tách PR sau khi người duy trì chọn phương án. Không tự bật đồng thời hai server.

## RAM và độ phản hồi

### T19 · Chọn dự án thật làm đối chứng

- **Thực hiện** — Chọn một repo Go một module và một repo Java Maven một module, ưu tiên khoảng 50.000 dòng mỗi repo. Kiểm tra giấy phép, khả năng build cục bộ, không cần credential, dịch vụ ngoài hay dữ liệu riêng. Dùng checkout riêng, không chép mã dự án ngoài vào fork.
- **Nghiệm thu** — Thêm manifest trong perf/compare ghi URL, SHA đầy đủ, lệnh đếm dòng, dependency, phiên bản SDK, bộ nhớ máy, tệp mở đầu và thao tác gợi ý, Ctrl+B, chạy test. Người khác phải tái hiện được từ cache trống. Nếu không tìm được dự án đúng cỡ, ghi độ lệch và ảnh hưởng.

### T20 · So sánh trên dự án thật

- **Thực hiện** — Chạy cùng thao tác trên Greenroom và IntelliJ IDEA có hỗ trợ ngôn ngữ tương ứng nếu sẵn có. Cố định commit, máy, nguồn điện, độ phân giải, cache và plugin. Tách khởi động lạnh và nóng, xen kẽ thứ tự hai IDE. Chỉ so các lượt có gợi ý và điều hướng thật. Ghi chi phí riêng của debugger và ứng dụng mẫu.
- **Nghiệm thu** — Lưu kết quả đã làm sạch trong perf/compare. Tối thiểu 5 lượt hợp lệ cho mỗi tổ hợp. Tính phần trăm giảm bằng 100 × (PSS đối chứng − PSS Greenroom) / PSS đối chứng. Báo trung vị, khoảng min–max, đỉnh index, p95 độ trễ gõ và số lần đo. Nếu thiếu IDE đối chứng, chỉ công bố số tuyệt đối và để trống kết luận giảm 30%.

### T21 · Thử một tối ưu theo số đo

- **Thực hiện** — Chọn đúng một nguồn tiêu thụ lớn nhất có số liệu, ví dụ cache chỉ mục trùng, tài nguyên WebView hoặc số workspace của gopls. Mô tả giả thuyết và cách bác bỏ trước khi sửa. Chỉ thay một biến, giữ cùng server, tính năng và dữ liệu. Không thay toàn bộ giao diện trong task này.
- **Nghiệm thu** — Đo lại theo T20, kèm thao tác mở, sửa và đóng 10 vòng. Nếu lợi ích nằm trong dao động đo, mất gợi ý hoặc tăng trễ rõ rệt, bỏ thay đổi và lưu kết luận. Nếu giữ thay đổi, bổ sung test hồi quy và ghi cách hoàn tác. Đo lại cấu hình cuối trước T26.

## Đóng gói và phát hành Linux

### T22 · Nhận diện fork và nguồn cập nhật

- **Thực hiện** — Kiểm tra src-tauri/tauri.conf.json, desktop entry, About, hộp thoại cài công cụ, liên kết báo lỗi, thư mục dữ liệu và tên gói. Phân loại tên upstream cần giữ cho attribution, giao thức, binary nội bộ và tên người dùng nhìn thấy. Không thay hàng loạt openidea.
- **Nghiệm thu** — Cài song song với upstream trong profile thử hoặc đối chiếu thư mục độc lập. Chứng minh không ghi đè cấu hình và không truy vấn feed cập nhật upstream. Giữ updater tắt đến khi có hạ tầng riêng. Ghi ảnh trước/sau nếu đổi UI, kiểm tra cả hai theme.

### T23 · Giấy phép và thành phần phân phối

- **Thực hiện** — Rà LICENSE, NOTICE, THIRD_PARTY_LICENSES.md, icons, fonts, các binary, runtime, JAR và plugin trong gói dự kiến. Phân biệt mã kế thừa, thay đổi của fork, thành phần đóng kèm, tải theo yêu cầu và công cụ người dùng tự cài. Kiểm tra nghĩa vụ ghi nhận, thông báo thay đổi và quyền phân phối.
- **Nghiệm thu** — Lập bảng tên, phiên bản, nguồn, giấy phép, cách phân phối, vị trí notice và mục còn thiếu. Đối chiếu lại manifest gói thật ở T24. Không đưa thành phần chưa rõ quyền vào gói công khai. Ghi các điểm cần người duy trì xác nhận, không tự đổi giấy phép upstream.

### T24 · Build gói Debian thử nghiệm

- **Thực hiện** — Tạo quy trình build Linux x86_64 từ checkout sạch dùng lockfile. Ghi commit, phiên bản công cụ, profile Rust, dependency hệ thống, tên gói, phiên bản kế thừa và phiên bản thử dự kiến. Dùng cấu hình Tauri hiện có. Chỉ build cục bộ hoặc artifact CI giới hạn thời gian, không upload bản phát hành.
- **Nghiệm thu** — Kiểm tra dpkg-deb --info, dpkg-deb --contents và sha256sum. Đối chiếu license với T23. Xác minh launcher, icon, quyền tệp, không đóng kèm cache cá nhân, khóa hay cấu hình máy build. Cung cấp đường dẫn artifact, checksum và lệnh build. Không commit binary.

### T25 · Cài mới, nâng cấp và gỡ

- **Thực hiện** — Dùng VM Linux sạch có snapshot. Thử cài gói, mở bằng menu và CLI, mở đường dẫn có dấu và khoảng trắng, xử lý SDK thiếu, import Maven, chạy go test và debug hai ngôn ngữ. Thử nâng cấp từ gói Greenroom cũ nếu có, sau đó gỡ và cài lại. Kiểm tra riêng lần đầu có mạng và lần sau ngoại tuyến.
- **Nghiệm thu** — Bàn giao phiên bản distro, WebKitGTK, SHA gói và checklist thực tế. Dự án gốc không đổi ngoài thao tác chủ đích, cài đặt cá nhân được xử lý như tài liệu, không còn tiến trình mồ côi. Nếu thiếu gói cũ, đánh dấu nâng cấp chưa kiểm tra. Không gỡ phần mềm trên máy làm việc của người dùng.

### T26 · Kiểm thử ứng viên phát hành

- **Thực hiện** — Chọn một SHA đã tích hợp. Xác nhận gói T24 đúng SHA, build và thử lại nếu mã sản phẩm thay đổi. Chạy ma trận bên dưới, đi từ clone sạch tới debug, kiểm tra IBus, Git, lỗi thiếu SDK, server chết, ngoại tuyến và đóng mở 10 vòng. Lặp T06 và các phép đo T20 bị ảnh hưởng sau thay đổi.
- **Nghiệm thu** — Tạo báo cáo từng dòng đạt, lỗi hoặc chưa chạy, kèm URL log, SHA và người xác nhận. Lỗi mất dữ liệu, thực thi ngoài ý muốn, sai kết quả chạy, treo, thiếu quyền phân phối hay không cài được đều chặn phát hành. Ghi rõ ngân sách RAM chưa đạt và quyết định xử lý. Không tự ký hay phát hành.

### T27 · Hướng dẫn cộng đồng và quyết định phát hành

- **Thực hiện** — Cập nhật README.md và tài liệu cài, build từ mã nguồn, cấu hình công cụ, debug, xử lý lỗi chứng chỉ, báo lỗi, đóng góp và gỡ cài đặt. Viết release notes từ SHA đã thử. Nêu giới hạn Java/Go, phần miễn phí, kết quả RAM, cách kiểm checksum, đường dẫn hỗ trợ và kế hoạch quay lại gói trước.
- **Nghiệm thu** — Nhờ một người hoặc phiên độc lập làm theo hướng dẫn trên môi trường sạch. Kiểm tra liên kết và lệnh. Nêu rõ ai quyết định phiên bản, tag, ký và xuất bản. Trả kết luận đề xuất phát hành hay hoãn kèm lý do. Việc công bố thực tế dành cho người duy trì sau khi duyệt.

## Ma trận kiểm tra và bàn giao

Chạy đúng phần liên quan khi làm từng task. T26 tổng hợp trên cùng SHA. Đọc [CONTRIBUTING.md](CONTRIBUTING.md) và [CLAUDE.md](CLAUDE.md) để chuẩn bị môi trường. Ghi rõ phiên bản thực tế thay vì suy từ file ghim. Các lệnh dưới đây chạy từ gốc repo, trừ lệnh có thư mục con trong ngoặc.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
cargo fmt --all -- --check
cargo clippy --locked -p ide-lsp -p ide-dap -p ide-tools --all-targets
cargo test --locked -p ide-lsp -p ide-dap -p ide-tools
(cd fixtures/go-app && go test ./...)
mvn -B -f fixtures/java-app/pom.xml test
cargo build --locked -p ide-host --bin openidea-server
pnpm smoke smoke/debug-go.test.ts smoke/javaDebug.test.ts
pnpm smoke smoke/debug.test.ts -t '^(java|java-analyzer)$'
pnpm smoke smoke/run.test.ts -t '^(java|go)$'
```

Smoke mặc định dùng binary debug trong target/debug. Nếu build ở thư mục khác, đặt OPENIDEA_SERVER trỏ tới binary thực tế. Kiểm tra tên case và số test đã chạy sau khi lọc. Phân biệt test bị lọc, test được khai báo bỏ qua và test không chạy vì thiếu công cụ. Ghi riêng mọi bước chuẩn bị cache, proxy, chứng chỉ, biến JVM và công cụ cài sẵn.

| Hạng mục    | Bằng chứng tối thiểu                                          | Điều kiện kết luận                                                                                                             |
| ----------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| M0 · Bộ nhớ | SHA, cấu hình, số liệu từng lượt, log tiến trình              | So với mục tiêu PSS sau 60 giây. Mở trống ≤150 MiB, Go ≤600 MiB, Java ≤1,2 GiB. Chỉ kết luận giảm ≥30% khi có đối chứng hợp lệ |
| M1 · Editor | Diff, hash, video IBus, lịch sử lưu                           | Không mất nội dung, điều hướng đúng sau sửa, phát hiện xung đột                                                                |
| M2 · Go     | Go, gopls, Delve, kết quả test và HTTP                        | Đổi tên xuyên tệp, đỏ → xanh, debug lại cùng cổng                                                                              |
| M3 · Java   | JDK, JVM của server, Maven, adapter, kết quả JUnit và console | Import, đỏ → xanh, Step Into, chạy lại và đối chiếu đầu ra cho từng adapter                                                    |
| M4 · Linux  | SHA nguồn, SHA-256 gói, distro, kết quả CI, checklist VM      | Cài sạch, ngoại tuyến sau chuẩn bị, đóng mở 10 vòng, quyền phân phối rõ ràng                                                   |

**Cách đọc số đo.** Các giá trị trong ROADMAP là giả thuyết và kết quả thử ban đầu. Tách mẫu nhỏ khỏi dự án thật, cache nóng khỏi lạnh, PSS khỏi RSS và kích thước gói. Ghi mốc bắt đầu, lúc mở cửa sổ, lúc gợi ý dùng được và lúc lấy mẫu. Nếu sau 60 giây vẫn index, đánh dấu và đo thêm khi ổn định. Không tính lượt server chết hoặc thiếu PSS là tiết kiệm RAM.

**Khi có xung đột.** T04 sở hữu WebView, T05 sở hữu vòng đời LSP, T09 sở hữu cài công cụ, T16 sở hữu phân loại output, T17 sở hữu dừng DAP. T14 và T15 dùng test riêng theo ngôn ngữ. Một người điều phối giữ PLAN.md và các sửa đổi dùng chung ở smoke/debug.test.ts. T06 cập nhật ROADMAP.md, T20 lưu dữ liệu trong perf/compare. Nếu phải đổi API chung, thống nhất chữ ký và thứ tự merge trước khi làm phần phụ thuộc.

**Mẫu trả kết quả của Claude**

```text
Task / nhánh / PR hoặc báo cáo / SHA gốc / SHA đã thử
Phạm vi đã thay đổi và điều nằm ngoài phạm vi
Môi trường và cách tái hiện trước khi sửa
Lệnh đã chạy, số đạt / lỗi / bỏ qua và bằng chứng
Kết quả trước và sau, rủi ro, cách hoàn tác
Phần chưa xác minh, task phụ thuộc nào có thể bắt đầu
```

Mỗi PR theo [mẫu repo](.github/pull_request_template.md). Bỏ token, đường dẫn cá nhân và dữ liệu dự án riêng khỏi log. Thiếu bằng chứng thì để draft. Khi nhận commit sửa, kiểm lại SHA mới và chạy lại phần bị ảnh hưởng. Sau merge, xác nhận trên main trước khi giao task phụ thuộc.

## Sau v0.1

Các hướng dưới đây là đề xuất để lấy phản hồi cộng đồng. Chỉ tách thành task triển khai sau khi có số liệu và người phụ trách.

| Hướng                       | Thử nghiệm đầu tiên                                                                                                               | Điều kiện mở rộng                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Java nhiều module và Gradle | Mở fixtures/java-multimodule, kiểm tra classpath, đổi tên xuyên module và debug test. Thử Gradle Wrapper trên dự án tin cậy riêng | Phân biệt module, build đúng bằng wrapper, không nhân đôi server ngoài dự kiến                                                |
| Go workspace                | Tạo go.work chứa hai module phụ thuộc nhau, sửa và debug qua ranh giới module                                                     | Điều hướng đúng, số gopls và PSS được giải thích                                                                              |
| Windows và macOS            | Cài trên máy thật, thử IME, phím tắt, đường dẫn, tiến trình con và gỡ cài đặt                                                     | Có người duy trì, CI, quy trình ký riêng và cùng ma trận Java/Go                                                              |
| Giao diện Rust thử nghiệm   | Nếu WebView vẫn chiếm phần lớn mức vượt RAM sau T21, làm prototype editor GPUI độc lập                                            | Đo cùng server, cùng tệp, gồm IBus, DPI, clipboard, cuộn và độ trễ trước khi quyết định chuyển                                |
| Đồng bộ upstream            | Xem diff trên nhánh riêng, rà giấy phép, updater, workflow và thư mục dữ liệu                                                     | Chạy lại test liên quan, không tự bật dịch vụ hay phát hành từ upstream                                                       |
| AI tùy chọn                 | Thiết kế bật/tắt, xem trước phần mã gửi, loại dữ liệu nhạy cảm và hạn mức chi phí                                                 | IDE cục bộ, mô hình cục bộ và dùng khóa riêng vẫn miễn phí phía IDE. Chỉ cân nhắc tính phí dịch vụ suy luận do dự án vận hành |

## Bàn giao cho Codex

Dán mẫu sau vào cuộc trò chuyện với Codex khi Claude gửi kết quả. Có thể gộp nhiều PR trong một lần review.

```text
Review PR <URL> của task <mã> tại commit <SHA> theo PLAN.md.
Đọc diff so với main, kiểm tra phạm vi và chạy lại test quan trọng.
Ghi nhận xét trên PR theo mức độ, kèm tệp, dòng, cách tái hiện và kết quả mong đợi.
Kết luận có lỗi chặn merge hay không, nêu phần chưa xác minh và soạn prompt sửa cho Claude nếu cần.
Để tôi quyết định merge.
```
