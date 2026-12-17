# The Greenroom IDE

![Greenroom logo](src-tauri/icons/128x128.png)

An independent fork of [OpenIDEA](https://github.com/l0ng-ai/openidea/tree/cc2a82079d5f1ec568b2fa037332078971d1290f) focused on Java and Go development with a measurable memory budget.

The local IDE is free. The first milestone covers Maven, JUnit, Go modules and Delve. See the [roadmap in Vietnamese](ROADMAP.md) for the benchmark plan and release criteria.

[Greenroom plugin SDK and marketplace](plugins/GREENROOM.md) · [Spring Boot repository importer](plugins/spring-repos/README.md)

## Development snapshot

Follow the [upstream build instructions](CONTRIBUTING.md) to set up Rust, Tauri and pnpm. Run `pnpm install --frozen-lockfile` and `pnpm tauri dev`. Sample projects live under `fixtures/java-app` and `fixtures/go-app`.

This fork changes the desktop package identity and disables the upstream update feed in `src-tauri/tauri.conf.json`. The startup screen, desktop icons and welcome page use Greenroom branding. Some tool dialogs still refer to OpenIDEA. Original workflows are archived in `.github/upstream-workflows` for review before activation.

## Syncing the fork

After a fresh clone, run `git remote add upstream https://github.com/l0ng-ai/openidea.git` once. Run `git fetch upstream main` and review `git log HEAD..upstream/main` before merging. Check updater settings and GitHub Actions before publishing a merge.

## Attribution

[Apache-2.0](LICENSE) · [NOTICE](NOTICE) · [Third-party licenses](THIRD_PARTY_LICENSES.md) · [Original README](README.upstream.md)
