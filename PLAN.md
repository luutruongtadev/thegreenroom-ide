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

### Trạng thái F01–F05 (đã xong)

| Task | Trạng thái                                                                                                   | Thao tác trong IDE                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01  | Đã merge — [#12](https://github.com/luutruongtadev/thegreenroom-ide/pull/12)                                 | **Run › Edit Configurations…** › cấu hình Spring Boot (hoặc Maven `spring-boot:run`, Gradle `bootRun`) › mũi tên cạnh **Active profiles**: bật/tắt profile tìm thấy, **Open Configuration File** mở tệp `application-<profile>`.    |
| F02  | Đã merge — [#10](https://github.com/luutruongtadev/thegreenroom-ide/pull/10)                                 | Cây dự án › menu **Project ▾** › **Go Workspace**: mỗi module trong `go.work` là một gốc; mở `go.mod`, chuột phải module để chạy `go test ./...` trong thư mục module.                                                              |
| F03  | Đã merge — [#11](https://github.com/luutruongtadev/thegreenroom-ide/pull/11)                                 | **Run Anything** (Ctrl hai lần): tìm goal Maven / task Gradle theo module, hiển thị đường dẫn module khi trùng tên.                                                                                                                 |
| F04  | Đã merge — [#14](https://github.com/luutruongtadev/thegreenroom-ide/pull/14) (thay bản diff tạm của #13)     | Cửa sổ Run › cây kết quả test › chuột phải một benchmark Go › **Pin Benchmark Result**; lần chạy sau › **Compare with Pinned Result**: bảng ns/op, B/op, allocs/op, MB/s… kèm % thay đổi; khác tên/lệnh chạy/GOMAXPROCS hiện trước. |
| F05  | Đã có sẵn từ OpenIDEA; e2e `e2e/runConfigDuplicate.spec.ts` (#14) và unit test trong `configs.test.ts` (#13) | **Run › Edit Configurations…** › nút **Copy Configuration** (sao chép sâu, id và tên mới `… (copy)`); sửa tham số, biến môi trường, thư mục chạy của bản sao, bản gốc giữ nguyên sau khi lưu.                                       |

Chưa kiểm trên ứng dụng desktop (Tauri) trong môi trường cloud: đổi profile rồi Run/Debug và mở lại dự án (F01), chạy lần lượt bản gốc/bản sao sau khi mở lại dự án (F05), chạy benchmark Go thật (F04). Các bước này cần một máy có bản build desktop.

Build macOS và Windows: `.github/workflows/desktop-build.yml`, chạy tay ở tab Actions; bản chưa ký.

Còn tồn tại: 6 test của `textCatalog.test.ts` đã lỗi trên `main` từ khi đổi tên OpenIDEA thành Greenroom (chuỗi thương hiệu chưa có trong danh mục dịch). Cần một PR riêng để sửa.

Giao **F01 và F02 song song**. F03 và F04 có thể chạy tiếp theo ở hai checkout riêng. Giao F05 sau F01 nếu cùng sửa biểu mẫu cấu hình chạy. Nếu chia sẻ một thành phần, thống nhất người sửa thành phần đó trước.

## Prompt giao việc

```text
Nhận duy nhất F01 trong PLAN.md của luutruongtadev/thegreenroom-ide. Thay mã task theo phần được giao. Đọc CLAUDE.md và CONTRIBUTING.md, dùng nhánh trong bảng từ main mới nhất và checkout riêng. Kiểm tra tính năng hiện có rồi triển khai phần thiếu mà người dùng thao tác được trong IDE. Dùng lại luồng Run, build hoặc workspace hiện có. Kiểm tra theo tiêu chí của task và thêm test nếu có trường hợp hồi quy cụ thể. Push nhánh, mở PR vào main của fork, ghi cách thử, ảnh hoặc video nếu thay đổi UI, và gửi URL cùng SHA cho Codex review. Không tự merge.
```

## Nhóm phát triển tiếp theo

Tám nhóm dưới đây tạo bản sắc riêng cho Greenroom: nhẹ RAM, làm tốt Java/Spring Boot và Go, có sẵn công cụ dữ liệu, plugin và AI. Mỗi nhóm bắt đầu bằng việc đọc phần OpenIDEA đã có (cột **Nền sẵn có**) rồi chỉ làm phần thiếu. Giao sau khi F01–F05 xong, hoặc song song nếu không đụng cùng thành phần.

| Nhóm                      | Nhánh                       | Nền sẵn có                                                              | Tính năng bàn giao                                                                                                                                                                                                                                                                 |
| ------------------------- | --------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G01 · Resource Manager    | `claude/resource-manager`   | `ide-lsp`, `ide-profiler`, thanh trạng thái                             | Cửa sổ công cụ liệt kê từng language server, debug adapter và WebView kèm PID, RAM (PSS) và CPU, cập nhật định kỳ. Cho dừng, khởi động lại và đặt giới hạn RAM cho từng server. Cảnh báo khi một server vượt ngưỡng. Số liệu khớp với `perf/compare`.                              |
| G02 · Greenroom Lite Mode | `claude/lite-mode`          | Cài đặt, vòng đời server trong `ide-lsp`                                | Một công tắc bật chế độ tiết kiệm RAM: chỉ khởi động server của tệp đang mở, tắt server nhàn rỗi sau thời gian chờ, giảm cache và tắt tính năng nền tốn tài nguyên. Hiển thị rõ tính năng nào bị tắt. Đo PSS trước/sau trên Java và Go trong bảng M0.                              |
| G03 · Smart Indexing      | `claude/smart-indexing`     | `ide-index`, `ide-workspace`, gitignore                                 | Chỉ lập chỉ mục module đang mở và dependency được tham chiếu; bỏ qua thư mục build, vendor và tệp sinh ra. Cho người dùng loại trừ hoặc thêm thư mục. Hiển thị tiến độ và phạm vi chỉ mục. So thời gian mở dự án và RAM trước/sau, kết quả tìm kiếm không đổi.                     |
| G04 · Java Spring Boot    | `claude/spring-dashboard`   | F01, `services`, `ide-jvm-inspect`, HTTP client                         | Dashboard ứng dụng Spring Boot đang chạy: trạng thái, profile đang bật, health và bean từ Actuator khi có. Danh sách API endpoint quét từ `@RequestMapping` và các biến thể, nhảy tới mã và mở request trong HTTP client. Quản lý profile dựa trên F01.                            |
| G05 · Go Development      | `claude/go-tools`           | F02, F04, Delve, `go test`                                              | Quản lý module: thêm, nâng, dọn dependency (`go get`, `go mod tidy`) và xem cây phụ thuộc. Xem goroutine khi debug với Delve: trạng thái, stack, lọc theo hàm. Benchmark dùng lại F04 và cho chạy lại với `-count`, `-benchmem`.                                                   |
| G06 · Database Explorer   | `claude/database-explorer`  | `ide-db`, `features/database`                                           | Trình quản lý DB đã khá đủ (bảng kết quả, xuất, sơ đồ, so sánh schema, ClickHouse). Bổ sung: tự nhận datasource từ `application.yml`/`application.properties` của Spring Boot; phần còn lại theo P04 trong PARITY.md.                                                              |
| G07 · Plugin Marketplace  | `claude/plugin-marketplace` | `ide-plugin`, `wit/`, `features/plugins`, chỉ mục marketplace có chữ ký | Cơ chế chỉ mục, chữ ký, thu hồi và cập nhật đã có, mặc định trỏ về marketplace của OpenIDEA. Dựng chỉ mục miễn phí riêng của Greenroom (repo Git + JSON), đặt làm mặc định, hiển thị quyền plugin trước khi cài, tài liệu cách gửi plugin. Không thu phí, không cần tài khoản.     |
| G08 · AI Assistant        | `claude/ai-assistant`       | `ide-ai`, `ide-agent`, `features/agents`, preset Ollama                 | Agent, MCP và preset Ollama đã có. Đặt mô hình local làm mặc định, thêm preset LM Studio, hiển thị trước phạm vi mã sẽ gửi khi dùng cloud. Cloud AI do Greenroom vận hành là tùy chọn trả phí; khóa riêng của người dùng vẫn miễn phí. Không yêu cầu tài khoản khi chỉ dùng local. |

**Trạng thái G01 (15/12/2026).** Đã có từ OpenIDEA: popup **Memory Indicator** (bật bằng chuột phải thanh trạng thái › Memory Indicator) liệt kê từng tiến trình Greenroom, language server, debug adapter kèm PID, RAM, CPU, làm mới 5 giây một lần, và nút **End Process**. Đã thêm: nút **Restart** trên mỗi dòng language server. Còn lại, cần maintainer quyết định trước (`needs-decision`): ngưỡng RAM mặc định để cảnh báo, cách giới hạn RAM từng server (ví dụ `-Xmx` cho JDT LS, `GOMEMLIMIT` cho gopls), và có tách thành cửa sổ công cụ riêng hay giữ trong popup.

**Trạng thái G05:** `go mod tidy`, `go mod download`, `go work sync/use` đã có từ trước. Đã thêm **Add Go Dependency…** (`go get <module>[@version]`) và **Upgrade Go Dependencies** (`go get -u ./...`) vào menu chuột phải của `go.mod` (#18). Danh sách goroutine khi debug với Delve có ô tìm theo tên hàm hoặc trạng thái (#19). Chuột phải benchmark trong cây test → **Run Benchmark with Options…** chạy lại với `-count`, `-benchmem`, `-benchtime`, `-cpu` (#20). Chuột phải `go.mod` → **Show Go Dependency Tree**: cây phụ thuộc từ `go mod graph`, ghi rõ phiên bản thực dùng, đánh dấu vòng lặp, tìm module và xem ai phụ thuộc nó. G05 đã xong.

Thứ tự đề xuất: **G01 trước** vì G02 và G03 cần số liệu RAM của nó để đo hiệu quả. G04 sau F01, G05 sau F02 và F04. G06, G07, G08 độc lập, có thể giao song song. G07 cần chốt định dạng chỉ mục và cách ký plugin; G08 cần chốt mức giá và chính sách dữ liệu cho cloud AI — đánh dấu `needs-decision` và hỏi maintainer trước khi làm phần đó.

Mỗi nhóm có thể chia nhỏ thành nhiều PR. PR thay đổi RAM hoặc tốc độ phải kèm số đo trước/sau trên cùng máy theo bảng bằng chứng trong CLAUDE.md.

**Tiến độ G01.** Dùng Find Action → **Show Resource Manager** để mở bảng theo dõi CPU, bộ nhớ và PID, với thao tác dừng tiến trình và khởi động lại language server từ bảng chẩn đoán hiện có. Resource Manager có ngưỡng cảnh báo mặc định và cho chỉnh riêng theo tên language server trong phiên IDE. Đã đối chiếu hàm lấy mẫu Linux với PSS từ procfs trên một tiến trình thử. Còn kiểm tra toàn bộ cây tiến trình IDE và áp giới hạn cứng.

## Đủ tính năng OpenIDE Pro

[PARITY.md](PARITY.md) đối chiếu từng nhóm trong 448 tính năng của [OpenIDE Pro](https://docs.openide.ru/editions/comparison/) với Greenroom, ghi trạng thái **Có / Một phần / Thiếu** và giao thành 20 task P01–P20. Mọi tính năng OpenIDE thu phí đều miễn phí trong Greenroom khi chạy cục bộ.

| Đợt | Task                                                                                                      | Phạm vi chính                                                                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | P01 Spring codegen · P02 Java profiler, Jakarta EE · P03 Go đầy đủ · P04 Database · P07 AI                | Sinh controller CRUD, DTO/mapper, JPA entity, Spring Data, Security, Kafka; JFR và flame graph; golangci-lint, biểu đồ benchmark, debug remote; MongoDB, Redis, Liquibase/Flyway, query chậm; danh mục agent ACP, nhánh hội thoại, hàng đợi, LM Studio |
| 2   | P05 HTTP · P06 Docker, Kubernetes, Terraform · P08 Remote · P09 VCS · P18 Message broker · P19 Bảo mật mã | Nhập Postman, OpenAPI, Swagger UI; console Kubernetes/OpenShift, Helm cho Spring Boot; WSL/SSH; GitFlic, MR GitLab; RabbitMQ, Kafka, Redis Streams; quét lỗ hổng, secret, SAST                                                                         |
| 3   | P10 PHP · P11 JS/TS · P12 Python · P13 Jupyter · P14 Ruby · P15 C#/.NET · P16 Rust · P17 Elixir           | Đủ các mục từng ngôn ngữ trong PARITY.md                                                                                                                                                                                                               |
| 4   | P20 Tổ chức và chuyển đổi                                                                                 | Chính sách tổ chức, marketplace và máy chủ cập nhật nội bộ, chuyển từ JetBrains/GoLand/VS Code/WebStorm, tài liệu tiếng Việt, repository APT, bản aarch64                                                                                              |

Đợt 1 bắt đầu sau F01–F05 và G01 (cần số đo RAM để giữ lợi thế nhẹ khi thêm tính năng). Task P giao bằng cùng prompt ở trên, thay mã task, và bước đầu tiên luôn là kiểm tra trong ứng dụng rồi sửa cột trạng thái của PARITY.md.

## Việc hỗ trợ khi cần

Gộp kiểm thử vào PR tính năng. Khi một tính năng chậm hoặc tốn RAM thấy rõ, đo thao tác đó và xử lý theo số liệu. Dồn đóng gói và checklist phát hành vào lúc có bản Linux để dùng thử. Các task T01–T27 trước đây vẫn tra được theo phiên bản kế hoạch cũ. [Kế hoạch trước](https://github.com/luutruongtadev/thegreenroom-ide/blob/09a793511/PLAN.md)
