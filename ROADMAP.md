# The Greenroom IDE · Kế hoạch v0.1

**Mục tiêu** — Một lập trình viên có thể mở dự án Java hoặc Go có sẵn, tìm định nghĩa, sửa lỗi, chạy test và debug trên máy cá nhân. IDE viết bằng Rust, dùng được ngoại tuyến khi đã có bộ công cụ và dependency. Bản đầu đề xuất nhắm Linux x86_64 để đo hiệu năng và đóng gói trên một nền tảng trước.

## Cam kết với cộng đồng

- Miễn phí lâu dài cho toàn bộ IDE chạy cục bộ, gồm cả hỗ trợ ngôn ngữ, refactor, Git, test và debug. Không yêu cầu tài khoản. Mọi tính năng v0.1 đều miễn phí.
- Sau v0.1 có thể thu phí dịch vụ AI do dự án vận hành để trang trải chi phí suy luận. Người dùng chủ động bật và xem phạm vi mã sẽ gửi. Giữ kết nối mô hình cục bộ và dùng khóa riêng miễn phí ở phía IDE.
- Đề xuất Apache-2.0 cho mã tự viết. Trước lần phát hành công khai, chốt giấy phép, kiểm tra quyền phân phối từng thành phần, ghi nhận bên thứ ba và công bố hướng dẫn build, đóng góp, báo lỗi.

## Thiết kế và lựa chọn kỹ thuật

Trang [OpenIDEA](https://openidea.sh/en) dẫn tới [l0ng-ai/openidea](https://github.com/l0ng-ai/openidea/tree/cc2a82079d5f1ec568b2fa037332078971d1290f). Trang công bố IDE miễn phí và mã nguồn mở. Chưa thấy gói IDE Pro chính thức.

### Quyết định đề xuất sau khi đọc mã nguồn

Ưu tiên thử một fork ở M0 để tận dụng luồng chạy, test, debug và giao diện có sẵn. Giữ bản gốc làm đối chứng. Chỉ đầu tư thay giao diện bằng GPUI nếu phép đo tách tiến trình cho thấy WebView là nguyên nhân chính vượt ngân sách và prototype giải quyết được phần chênh lệch. Bảng thiết kế bên dưới mô tả phương án tự xây để đối chiếu.

- **Giao diện** — [package.json](https://github.com/l0ng-ai/openidea/blob/cc2a820/package.json) cho thấy React 19, CodeMirror 6 và Tauri 2. Backend Rust chia thành các crate như ide-lsp, ide-dap, ide-run và ide-build. Fork giúp ra bản Java/Go sớm nhưng phải duy trì cả TypeScript và Rust.
- **Java** — [Cấu hình](https://github.com/l0ng-ai/openidea/blob/cc2a820/languages/java.toml) ưu tiên java-analyzer, có DAP riêng. Thử lần lượt java-analyzer và JDT LS với java-debug. So sánh lỗi phát hiện được với javac, kiểm tra generic, Lombok, mã sinh bởi annotation processor, rename xuyên tệp và breakpoint JUnit. java-analyzer có thể bỏ sót lỗi khi suy luận kiểu chưa chắc chắn. [Giới hạn đã công bố](https://github.com/l0ng-ai/java-analyzer/blob/main/docs/limitations.md)
- **Go** — [Tích hợp sẵn](https://github.com/l0ng-ai/openidea/blob/cc2a820/docs/en/languages/go.mdx) gồm gopls, go.work, go test và Delve. Kiểm tra bằng fixtures/go-app rồi chạy lại trên dự án thật. Thử mở đồng thời hai module trong một go.work và đếm số server.
- **Phát hành fork** — Giữ LICENSE, NOTICE, thông báo bên thứ ba và đánh dấu tệp sửa đổi theo Apache-2.0. Dùng thương hiệu và thư mục dữ liệu riêng. Đổi identifier, khóa xác minh và nguồn cập nhật trước khi phân phối vì [cấu hình gốc](https://github.com/l0ng-ai/openidea/blob/cc2a820/src-tauri/tauri.conf.json) trỏ về release của OpenIDEA.

### Dữ liệu hiện có và cách chốt M0

[OpenIDEA công bố](https://github.com/l0ng-ai/openidea/blob/cc2a820/docs/en/index.mdx) 169 MB so với 2.011 MB cho IntelliJ trên freqtrade (Python, cache nóng, trung vị 5 lần). [Nhóm java-analyzer](https://github.com/l0ng-ai/java-analyzer/blob/main/docs/measurements.md) đo đỉnh riêng của analysis-stats trên JDK 25 là 352 MB với spring-petclinic và 766 MB với pig. Các số đo này có phạm vi khác nhau. Cần đo lại toàn bộ IDE khi làm việc với Java và Go.

#### So sánh hai bản build Linux amd64

Đã cài và mở cả hai gói 0.1.60 trên Debian 13 với Xvfb 1440×900, Openbox và WebKitGTK 2.54.3. Bản tối ưu dùng mã nguồn [4c1a5929d](https://github.com/luutruongtadev/thegreenroom-ide/commit/4c1a5929d), Rust 1.100.1 và frontend đã build. Cả hai đều tắt LTO và loại bỏ symbol. Gói Debian giảm từ 126,06 xuống 111,72 MiB.

| Kịch bản              | PSS cũ (MiB) | PSS mới (MiB) |  Giảm |
| --------------------- | -----------: | ------------: | ----: |
| Màn hình chào         |        703,7 |         591,5 | 15,9% |
| Go · store.go         |      1.049,5 |         816,4 | 22,2% |
| Java · OrderBook.java |        907,4 |         767,6 | 15,4% |

Mỗi bản chạy một lượt theo thứ tự trong bảng, đóng ứng dụng giữa các lần mở. Đo tổng PSS của cây tiến trình 60 giây sau khi tiêu đề cửa sổ khớp với màn hình hoặc tệp cần mở. Hai bản dùng chung cache và dự án mẫu. Lượt cũ chạy trong lúc biên dịch bản mới. Riêng gopls giảm từ 188,3 xuống 92,0 MiB dù dùng cùng phiên bản. Cần lặp lại trên máy nhàn rỗi để tách ảnh hưởng của cache và tải hệ thống khỏi tác động của trình biên dịch.

Sau khi build frontend, dùng lệnh sau để tái tạo cấu hình Rust của bản tối ưu thử nghiệm. Bản cũ dùng `opt-level=0` và 64 codegen units.

```sh
cargo build --locked --release -j 4 -p openidea --bin openidea --features tauri/custom-protocol \
  --config profile.release.opt-level=1 --config profile.release.lto=false \
  --config profile.release.codegen-units=32
```

#### Lần chạy thử desktop Linux ban đầu

Đã cài gói Debian amd64 0.1.60 trong Debian 13 với Xvfb, Openbox và WebKitGTK 2.54.3. Bản thử dùng phiên bản kế thừa từ upstream, Rust 1.100.1 với profile release, opt-level 0, tắt LTO, 64 codegen units và loại bỏ symbol sau khi build. Mỗi dòng là một lần lấy mẫu PSS (MiB) của cây tiến trình sau 60 giây theo dõi. Dự án mẫu nhỏ, cache đã qua sử dụng. Cần đo lại bản tối ưu trên dự án thực tế trước khi so sánh với IntelliJ.

| Kịch bản                                    | Greenroom | WebKit | Server ngôn ngữ |   Tổng |
| ------------------------------------------- | --------: | -----: | --------------: | -----: |
| Màn hình chào                               |     363.5 |  370.9 |               — |  734.4 |
| Go · main.go → store.go                     |     398.4 |  518.1 |           363.0 | 1279.5 |
| Java · mở lại OrderBook.java, đồng bộ Maven |     395.7 |  496.2 |            81.2 |  973.1 |

Trong IDE, Ctrl+B chuyển từ store.New sang định nghĩa trong store.go và từ book.revenueCents sang OrderBook.java. Gợi ý ở cấp giao thức LSP đã được kiểm tra riêng với gopls 0.17.1 và java-analyzer 0.3.26. Go 1.23.12 chạy thành công go test ./... và Maven 3.9.9 trên JDK 21 chạy thành công hai test JUnit, một test được bỏ qua.

Màn hình chào và Go vượt ngân sách. Riêng Greenroom và WebKit khi mở Go đã vượt 600 MiB. Ưu tiên đo lại bản tối ưu trước khi thay đổi giới hạn bộ nhớ của gopls. Dùng [perf/compare](perf/compare/README.md) với cùng trạng thái cache và kiểm tra server thực sự trả lời trước khi kết luận.

Chọn fork nếu đạt quy trình M2/M3 trên dự án mẫu và đạt mục tiêu RAM bên dưới trên dự án thật. Nếu server chiếm phần lớn, tối ưu server và phạm vi workspace trước khi đánh giá lại. Nếu đổi UI, giữ cùng server và dự án khi so sánh.

| Thành phần    | Đề xuất và điều cần kiểm chứng                                                                                                                                                                            |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giao diện     | Thử Rust với GPUI. Đo chi phí hiển thị, kiểm tra gõ tiếng Việt qua IBus, chọn chữ, clipboard, DPI và cuộn tệp lớn trước khi chốt.                                                                         |
| Soạn thảo     | Ropey lưu văn bản, Tree-sitter tô màu tăng dần. Chỉ vẽ vùng đang xem. Kiểm thử đổi vị trí giữa byte UTF-8 và đơn vị UTF-16 của LSP với tiếng Việt và emoji.                                               |
| Dự án         | Cây tệp, tab, tìm nhanh tệp hoặc lệnh, tìm trong dự án theo quy tắc gitignore. Bảng phía dưới hiển thị lỗi, test và debug. Git v0.1 gồm trạng thái và diff.                                               |
| Ngôn ngữ      | Rust quản lý tiến trình qua LSP. Chỉ bật server khi cần, dùng chung theo workspace, hủy yêu cầu cũ, bỏ kết quả lỗi thời và dừng server khi đóng dự án. Tránh lập thêm chỉ mục ngữ nghĩa trùng với server. |
| Chạy và debug | Chạy lệnh nền có thể hủy, hiển thị stdout, stderr và mã thoát. Dùng Debug Adapter Protocol (DAP). Hỏi quyền tin cậy trước khi import hoặc chạy script từ dự án lạ.                                        |

## Phạm vi hỗ trợ chính thức

|                | Java                                                                                                  | Go                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Dự án kiểm thử | JDK 21, Maven một module, JUnit 5                                                                     | Một module có go.mod, bộ Go tương thích với gopls đã chọn         |
| Phân tích      | [Eclipse JDT LS](https://github.com/eclipse-jdtls/eclipse.jdt.ls)                                     | [gopls](https://go.dev/gopls/)                                    |
| Chạy và test   | Chạy main với classpath của Maven, chạy mvn test                                                      | Chạy go run cho package main, go test ./...                       |
| Debug          | Nạp bundle [java-debug](https://github.com/microsoft/java-debug) vào JDT LS, lấy cổng DAP rồi kết nối | Khởi chạy [Delve](https://github.com/go-delve/delve) ở chế độ DAP |

Cả hai ngôn ngữ cần có gợi ý mã, báo lỗi, đi tới định nghĩa, tìm nơi sử dụng, đổi tên xuyên tệp và định dạng. Trình kiểm tra môi trường chỉ rõ công cụ còn thiếu và cho chọn đường dẫn cài sẵn. Ghim phiên bản đã kiểm thử trong bản phát hành.

## Đo RAM trước khi mở rộng tính năng

Rust giúp kiểm soát bộ nhớ của editor. JDT LS vẫn chạy JVM và có thể chiếm phần lớn RAM. Đo riêng từng tiến trình để biết cần tối ưu ở đâu.

1. Cố định máy Linux, phiên bản công cụ, commit của hai dự án mẫu khoảng 50.000 dòng mỗi dự án và trạng thái cache. Dùng bản release. So sánh với IntelliJ IDEA có hỗ trợ tương ứng trên cùng dự án, cùng tính năng.
2. Lấy mẫu PSS mỗi giây từ smaps_rollup cho cả nhóm tiến trình IDE, gồm server ngôn ngữ và debugger. Ghi riêng tiến trình build và chương trình người dùng. Đo khi mở trống, đỉnh lúc lập chỉ mục, sau 60 giây ổn định, khi sửa và sau khi đóng dự án. Chạy 5 lần, báo trung vị và đỉnh.
3. Mục tiêu thử nghiệm ban đầu cho trung vị lúc ổn định là ≤150 MiB khi mở trống, ≤600 MiB với Go và ≤1,2 GiB với Java. Phấn đấu giảm ít nhất 30% so với mốc đối chứng từng ngôn ngữ. Đây là giả thuyết cần kiểm chứng.
4. Ghi cả thời gian tới lần gợi ý đầu tiên và độ trễ gõ p95. Nếu vượt ngân sách, kiểm tra server chạy trùng, cache và giới hạn heap trước khi giảm tính năng. Công bố số đo và lý do điều chỉnh mục tiêu.

## Thứ tự triển khai

| Mốc             | Công việc                                                                                                          | Điều kiện hoàn tất                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| M0 · Kiểm chứng | Tạo Cargo workspace, cửa sổ thử, mở một tệp, kết nối lần lượt từng server. Thử sớm java-debug và đo mốc đối chứng. | Gõ tiếng Việt, nhận gợi ý thật ở cả hai ngôn ngữ, dừng được ở breakpoint Java và có bảng RAM đầu tiên.               |
| M1 · Editor     | Mở thư mục, tab, lưu an toàn, undo/redo, tìm kiếm, phím tắt và Git diff.                                           | Sửa nhiều tệp, khôi phục thao tác, phát hiện thay đổi ngoài IDE và mở lại đúng nội dung.                             |
| M2 · Go         | Hoàn thiện LSP dùng chung, chạy, test và debug Go.                                                                 | Đổi tên qua hai tệp, sửa một test đỏ thành xanh, đặt breakpoint, xem biến, bước tiếp và dừng.                        |
| M3 · Java       | Import Maven, xử lý classpath, JUnit và tích hợp debugger vào giao diện chung.                                     | Hoàn thành cùng kịch bản như Go sau khi mở dự án từ cache lạnh.                                                      |
| M4 · Phát hành  | CI cho fmt, clippy, test và build release. Kiểm tra giấy phép, đóng gói Linux, hướng dẫn cài và công bố benchmark. | Cài trên máy sạch, chạy cả hai kịch bản, thử thiếu SDK và server bị dừng. Đóng mở 10 lần không để lại server mồ côi. |

Sau v0.1, ưu tiên Gradle, dự án nhiều module, go.work và bản macOS/Windows theo phản hồi cộng đồng. Đánh giá AI tùy chọn sau khi quy trình lập trình cục bộ ổn định.
