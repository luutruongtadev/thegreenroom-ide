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

## Việc hỗ trợ khi cần

Gộp kiểm thử vào PR tính năng. Khi một tính năng chậm hoặc tốn RAM thấy rõ, đo thao tác đó và xử lý theo số liệu. Dồn đóng gói và checklist phát hành vào lúc có bản Linux để dùng thử. Các task T01–T27 trước đây vẫn tra được theo phiên bản kế hoạch cũ. [Kế hoạch trước](https://github.com/luutruongtadev/thegreenroom-ide/blob/09a793511/PLAN.md)
