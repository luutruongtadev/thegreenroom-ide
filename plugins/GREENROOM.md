# Greenroom plugins

[Spring Repositories example and setup / Hướng dẫn nhập Spring](spring-repos/README.md) · [Marketplace](../marketplace/index.json)

## Phát triển plugin

Cài Rust stable và chạy từ thư mục gốc mã nguồn. Nên đặt plugin mới trong kho riêng. Lệnh dưới đây dùng SDK Rust trong checkout hiện tại.

```sh
cargo install --locked --path crates/ide-host --bin greenroom-plugin
rustup target add wasm32-wasip2
greenroom-plugin new ../hello --id acme.hello --sdk "$PWD/sdk/rust/greenroom-plugin"
cd ../hello
cargo test
greenroom-plugin build
greenroom-plugin link
```

Trong Settings → Plugins, chọn Reload. Lặp lại build và Reload sau khi sửa. Dùng `greenroom-plugin unlink` để tháo liên kết. Biến `GREENROOM_PLUGINS_DIR` cho phép chọn thư mục plugin khác. SDK Rust tái sử dụng ABI OpenIDEA 1.24. SDK TypeScript dành cho giao diện web chạy trong sandbox. Logic cần quyền dự án đặt trong component Wasm.

Để đóng góp miễn phí, gửi PR có mã nguồn ở `plugins/<tên>/`, giấy phép, README, danh sách quyền tối thiểu và bài test. Kèm Cargo.lock cho Rust. Không đưa khóa bí mật hoặc tệp môi trường thật vào PR. Người duy trì xem lại quyền, kiểm thử và duyệt gói đã ký trước khi đưa vào chỉ mục. Cài đặt không cần tài khoản.

## Build and publish

Use the commands above with Rust stable. The CLI scaffolds, checks, links and packs plugins for the Greenroom data directory. A template outside the checkout defaults to the Greenroom Git repository on main. Commit the plugin lockfile to pin the revision. The [ABI reference](README.md) uses upstream names. Keep `engines.openidea` and WIT identifiers unchanged.

Bundle [the TypeScript adapter](../sdk/typescript/index.ts) into your plugin's web view. It uses the existing sandbox bridge. For example, a view can validate replies before rendering them.

```ts
import { connect } from "@greenroom/plugin-view";
const channel = connect<string, { op: string }>((value) => {
  if (typeof value !== "string") throw new TypeError();
  return value;
});
const off = channel.subscribe((message) => { document.body.textContent = message });
channel.send({ op: "refresh" });
```

Install the adapter from the local `sdk/typescript` directory using a file dependency. Test with Node 24 using `node sdk/typescript/test.mjs`. No npm publication is required.

Submit source, a license, documentation, permission rationale and tests in a PR under `plugins/<slug>`. Run `greenroom-plugin check` on the built directory. Rust plugins must commit Cargo.lock. CI builds PRs without signing credentials. Only reviewed entries in the main workflow's signing list receive the Greenroom publisher signature. Community authors can use their own namespace and key with `keygen`, `pack` and `index`. Submit public keys only.

Maintainers should generate a persistent Ed25519 seed outside the repository with `greenroom-plugin keygen`, back it up securely and configure its file contents as the Actions secret `GREENROOM_PLUGIN_SIGNING_KEY`. The initial preview uses a one-time key. The first change of signer requires confirmation. On main, CI stages signed packages and index.json as a review artifact when configured. Without the secret it produces an unsigned local package only. Bump the version for each new build. Review the staged index, keep earlier packages and revocations, and merge the approved files into `marketplace/`. The default catalog is served from GitHub raw on main.
