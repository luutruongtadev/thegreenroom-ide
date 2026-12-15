# The Greenroom IDE · Tính năng v0.1

Ưu tiên tính năng dùng hằng ngày cho Java và Go trên Linux. Greenroom là IDE mã nguồn mở, miễn phí khi chạy cục bộ. Mục tiêu bản đầu là mở dự án có sẵn, sửa mã, chạy và debug từ IDE.

## Giao cho Claude ngay

OpenIDEA đã có cấu hình Spring Boot, import Maven/Gradle, hỗ trợ `go.work` và chạy benchmark từ editor. Các task dưới đây tập trung vào thao tác bổ sung trên nền đó. Trước khi triển khai, kiểm tra màn hình và mã trên `main` để xác nhận khoảng trống. Nếu màn hình đã đáp ứng tiêu chí, ghi rõ đường dẫn thao tác và chuyển sang task tiếp theo. [Java](docs/en/languages/java.mdx) · [Go](docs/en/languages/go.mdx)

| Task                           | Nhánh                         | Tính năng bàn giao                                                                                                                                                                                                             |
| ------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F01 · Spring Boot              | `claude/spring-profiles`      | Trong cấu hình Run hiện có, gợi ý profile từ các tệp `application-<profile>` và mở tệp cấu hình tương ứng từ IDE. Cho nhập profile tùy ý. Đổi giữa hai profile, chạy và debug, rồi mở lại dự án để xác nhận lựa chọn được lưu. |
| F02 · Go workspace             | `claude/go-module-view`       | Thêm chế độ xem các module trong `go.work` ở cây dự án, cho mở `go.mod` và chạy test theo module. Dùng mô hình workspace hiện có. Với hai module, chọn một module và xác nhận lệnh chạy đúng thư mục.                          |
| F03 · Maven và Gradle          | `claude/java-task-picker`     | Tìm, lọc và chạy goal hoặc task theo module từ hộp tìm lệnh. Tận dụng danh sách task của build tool. Với hai module có task trùng tên, hiển thị đường dẫn module và chạy đúng mục đã chọn.                                     |
| F04 · Go benchmark             | `claude/go-benchmark-compare` | Thêm thao tác ghim một kết quả rồi so hai lần chạy cùng benchmark trong IDE. Hiển thị chênh lệch từ các trường thực tế như ns/op và B/op khi có. Khi tên hoặc cấu hình chạy khác nhau, hiển thị thông tin đó trước khi so.     |
| F05 · Cấu hình chạy Java và Go | `claude/run-config-duplicate` | Sao chép cấu hình hiện có để đổi tham số, biến môi trường hoặc thư mục chạy. Giữ riêng bản gốc và bản sao. Mở lại dự án và chạy lần lượt để xác nhận mỗi bản dùng đúng giá trị.                                                |

Giao **F01 và F02 song song**. F03 và F04 có thể chạy tiếp theo ở hai checkout riêng. Giao F05 sau F01 nếu cùng sửa biểu mẫu cấu hình chạy. Nếu chia sẻ một thành phần, thống nhất người sửa thành phần đó trước.

## Prompt giao việc

```text
Nhận duy nhất F01 trong PLAN.md của luutruongtadev/thegreenroom-ide. Thay mã task theo phần được giao. Đọc CLAUDE.md và CONTRIBUTING.md, dùng nhánh trong bảng từ main mới nhất và checkout riêng. Kiểm tra tính năng hiện có rồi triển khai phần thiếu mà người dùng thao tác được trong IDE. Dùng lại luồng Run, build hoặc workspace hiện có. Kiểm tra theo tiêu chí của task và thêm test nếu có trường hợp hồi quy cụ thể. Push nhánh, mở PR vào main của fork, ghi cách thử, ảnh hoặc video nếu thay đổi UI, và gửi URL cùng SHA cho Codex review. Không tự merge.
```

## Nhóm phát triển tiếp theo

Tám nhóm dưới đây tạo bản sắc riêng cho Greenroom: nhẹ RAM, làm tốt Java/Spring Boot và Go, có sẵn công cụ dữ liệu, plugin và AI. Mỗi nhóm bắt đầu bằng việc đọc phần OpenIDEA đã có (cột **Nền sẵn có**) rồi chỉ làm phần thiếu. Giao sau khi F01–F05 xong, hoặc song song nếu không đụng cùng thành phần.

| Nhóm                      | Nhánh                       | Nền sẵn có                                      | Tính năng bàn giao                                                                                                                                                                                                                                                                    |
| ------------------------- | --------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G01 · Resource Manager    | `claude/resource-manager`   | `ide-lsp`, `ide-profiler`, thanh trạng thái     | Cửa sổ công cụ liệt kê từng language server, debug adapter và WebView kèm PID, RAM (PSS) và CPU, cập nhật định kỳ. Cho dừng, khởi động lại và đặt giới hạn RAM cho từng server. Cảnh báo khi một server vượt ngưỡng. Số liệu khớp với `perf/compare`.                                 |
| G02 · Greenroom Lite Mode | `claude/lite-mode`          | Cài đặt, vòng đời server trong `ide-lsp`        | Một công tắc bật chế độ tiết kiệm RAM: chỉ khởi động server của tệp đang mở, tắt server nhàn rỗi sau thời gian chờ, giảm cache và tắt tính năng nền tốn tài nguyên. Hiển thị rõ tính năng nào bị tắt. Đo PSS trước/sau trên Java và Go trong bảng M0.                                 |
| G03 · Smart Indexing      | `claude/smart-indexing`     | `ide-index`, `ide-workspace`, gitignore         | Chỉ lập chỉ mục module đang mở và dependency được tham chiếu; bỏ qua thư mục build, vendor và tệp sinh ra. Cho người dùng loại trừ hoặc thêm thư mục. Hiển thị tiến độ và phạm vi chỉ mục. So thời gian mở dự án và RAM trước/sau, kết quả tìm kiếm không đổi.                        |
| G04 · Java Spring Boot    | `claude/spring-dashboard`   | F01, `services`, `ide-jvm-inspect`, HTTP client | Dashboard ứng dụng Spring Boot đang chạy: trạng thái, profile đang bật, health và bean từ Actuator khi có. Danh sách API endpoint quét từ `@RequestMapping` và các biến thể, nhảy tới mã và mở request trong HTTP client. Quản lý profile dựa trên F01.                               |
| G05 · Go Development      | `claude/go-tools`           | F02, F04, Delve, `go test`                      | Quản lý module: thêm, nâng, dọn dependency (`go get`, `go mod tidy`) và xem cây phụ thuộc. Xem goroutine khi debug với Delve: trạng thái, stack, lọc theo hàm. Benchmark dùng lại F04 và cho chạy lại với `-count`, `-benchmem`.                                                      |
| G06 · Database Explorer   | `claude/database-explorer`  | `ide-db`, `features/database`                   | Rà luồng kết nối PostgreSQL, MySQL và SQLite: duyệt schema, chạy SQL, xem và sửa kết quả, xuất CSV. Tự nhận cấu hình datasource từ `application.yml` của Spring Boot. Ghi khoảng trống còn lại so với `docs/en/guide/database.mdx`.                                                   |
| G07 · Plugin Marketplace  | `claude/plugin-marketplace` | `ide-plugin`, `wit/`, `features/plugins`        | Trang duyệt, tìm, cài, cập nhật và gỡ plugin từ một chỉ mục tĩnh miễn phí (repo Git + JSON). Kiểm tra chữ ký hoặc checksum, hiển thị quyền plugin yêu cầu trước khi cài. Tài liệu cách gửi plugin. Không thu phí, không cần tài khoản.                                                |
| G08 · AI Assistant        | `claude/ai-assistant`       | `ide-ai`, `ide-agent`, `features/agents`        | Mặc định dùng mô hình cục bộ miễn phí (Ollama hoặc máy chủ tương thích OpenAI chạy local), không gửi mã ra ngoài. Cloud AI là tùy chọn trả phí, người dùng chủ động bật, thấy trước phạm vi mã sẽ gửi và có thể dùng khóa riêng miễn phí. Không yêu cầu tài khoản khi chỉ dùng local. |

Thứ tự đề xuất: **G01 trước** vì G02 và G03 cần số liệu RAM của nó để đo hiệu quả. G04 sau F01, G05 sau F02 và F04. G06, G07, G08 độc lập, có thể giao song song. G07 cần chốt định dạng chỉ mục và cách ký plugin; G08 cần chốt mức giá và chính sách dữ liệu cho cloud AI — đánh dấu `needs-decision` và hỏi maintainer trước khi làm phần đó.

Mỗi nhóm có thể chia nhỏ thành nhiều PR. PR thay đổi RAM hoặc tốc độ phải kèm số đo trước/sau trên cùng máy theo bảng bằng chứng trong CLAUDE.md.

## Việc hỗ trợ khi cần

Gộp kiểm thử vào PR tính năng. Khi một tính năng chậm hoặc tốn RAM thấy rõ, đo thao tác đó và xử lý theo số liệu. Dồn đóng gói và checklist phát hành vào lúc có bản Linux để dùng thử. Các task T01–T27 trước đây vẫn tra được theo phiên bản kế hoạch cũ. [Kế hoạch trước](https://github.com/luutruongtadev/thegreenroom-ide/blob/09a793511/PLAN.md)
