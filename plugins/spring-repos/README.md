# Spring Repositories for The Greenroom IDE

## Tiếng Việt

Dùng bản Greenroom có lệnh `run.importSpringRepos`. Các bản macOS preview 132905c và 7f66c54 chưa có phần tích hợp này. Mở một thư mục dự án đáng tin cậy chứa các repo đã clone. Mỗi `path` trỏ đến thư mục có `pom.xml` của service, dùng dấu `/` và tính từ thư mục đang mở. Không dùng workspace nhiều root.

Tạo và lưu `env/repos.json` theo mẫu dưới đây. Dùng chuỗi cho mọi giá trị môi trường. Thêm `/env/repos.json` vào `.gitignore` trước khi điền thông tin riêng. Nếu Git đã theo dõi tệp, quy tắc ignore sẽ không bảo vệ tệp đó.

```json
{
  "env": { "SPRING_PROFILES_ACTIVE": "local", "SERVER_PORT": "8080" },
  "repos": [
    { "name": "Orders", "path": "services/orders", "mainClass": "demo.orders.OrdersApplication" },
    { "name": "Billing", "path": "billing", "env": { "SERVER_PORT": "8081" } }
  ]
}
```

Nếu chưa thấy plugin, vào **Settings → Plugins → ⚙ → Plugin Repository…**, nhập `https://raw.githubusercontent.com/luutruongtadev/thegreenroom-ide/main/marketplace/index.json`, chọn **Save** rồi **Rescan Plugins**. Có thể [tải gói đã ký](https://raw.githubusercontent.com/luutruongtadev/thegreenroom-ide/main/marketplace/greenroom.spring-repos-0.1.0.oiplugin) và chọn **Install Plugin from Package File…**. Với artifact cũ `greenroom-plugins.zip`, cần giải nén trước rồi chọn tệp `.oiplugin` bên trong.

1. Vào **Settings → Plugins → Marketplace**, cài **Spring Repositories**. Khi cài từ thư mục, chọn thư mục có `plugin.toml` và `dist/plugin.wasm`. Plugin đọc dự án và ghi một tệp cấu hình sau khi xác nhận.
2. Mở **Spring Boot Dashboard** ở thanh công cụ bên phải và chọn **Import Spring Repositories**. Kiểm tra danh sách Maven module trước khi xác nhận. Không có service nào tự chạy.
3. Trong **Spring Boot Dashboard**, dùng **Start** hoặc đặt breakpoint ở lề trái của file Java và bấm **Debug**. Dùng JDK tương thích, Maven và Java debugger của Greenroom. Dừng tiến trình đang chạy trước khi đổi chế độ.
4. Sau khi sửa danh sách repo, lưu JSON và nhập lại. Thao tác này thay thế danh sách do plugin quản lý. Maven module cũ vẫn được liên kết cho tới khi bạn chọn Unlink. Biến môi trường riêng ghi đè biến chung. Tệp `.run/greenroom-spring.json` chỉ lưu đường dẫn và lớp chính. Khi sao chép hoặc lưu riêng một cấu hình có biến nhạy cảm, kiểm tra nội dung trước khi commit.

### Nhiều môi trường

Lần import đầu tiên tạo `env/env.json` với ba môi trường mẫu `local`, `staging` và `production`. Dùng **Edit env.json** để chỉnh tệp, lưu rồi bấm **Reload Run Configurations**. Chọn một môi trường trong Dashboard trước khi bấm **Start** hoặc **Debug**. Trong danh sách Run Configurations, mỗi cấu hình nhập có hậu tố môi trường, ví dụ `Orders [staging]`.

Thêm `/env/env.json` vào `.gitignore` trước khi điền thông tin riêng. Khóa trong `repos` bên dưới phải khớp với `path` trong `env/repos.json`. Biến được áp dụng theo thứ tự từ cấu hình cũ trong `env/repos.json`, đến `env` chung trong `env/env.json`, rồi `env` và `repos` của môi trường được chọn. Các giá trị phía sau ghi đè các giá trị phía trước.

```json
{
  "env": { "TZ": "UTC" },
  "environments": {
    "local": { "env": { "SPRING_PROFILES_ACTIVE": "local" } },
    "staging": {
      "env": { "SPRING_PROFILES_ACTIVE": "staging" },
      "repos": { "services/orders": { "SERVER_PORT": "8082" } }
    }
  }
}
```

## English

Use a Greenroom build with the Spring repository integration. Open one trusted parent folder with local Maven projects. Save the example above as `env/repos.json` and keep the file out of Git. An array of repository objects also works without shared variables. Use a project-relative `path` for each module and strings for environment values. The importer looks for a single Java class with `@SpringBootApplication` and a static main under `src/main/java`. Provide `mainClass` for ambiguous, large or nonstandard projects. A repository's `env` overrides top-level `env`.

Install Spring Repositories under Settings → Plugins, open the **Spring Boot Dashboard** from the right toolbar, and select **Import Spring Repositories**. The importer regenerates one native manifest in `.run/`, links Maven projects and opens the Spring Boot Dashboard. Use **Start** or **Debug** with Greenroom's Java breakpoints. Reimport after changes. Unlink obsolete Maven projects manually. The generated manifest contains no environment values. Existing saved configurations are preserved.

The importer creates `env/env.json` if it is missing. The example above defines shared variables, named environments, and environment-specific overrides keyed by the service path from `env/repos.json`. Values are applied in this order: existing repository variables, shared `env/env.json` variables, the selected environment's `env`, and the selected environment's service overrides. Use **Edit env.json**, save, and select **Reload Run Configurations** after editing. Choose the environment in the dashboard or use the matching named Run/Debug configuration. Keep `env/env.json` out of Git if it contains private values.
