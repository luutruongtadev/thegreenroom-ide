//! HTTP Client commands shared by the desktop shell's IPC commands and the remote server: a remote
//! window sends its requests from the project host and keeps their history there.
use crate::Host;
use ide_command::command;
use ide_core::{IdeError, IdeResult, IpcPath, Location, RequestId};
use ide_http::{HistoryEntry, HttpExchange};
use std::path::PathBuf;

use super::blocking;

/// The root of the window's project, when one is open.
fn root(host: &Host, window: &str) -> Option<PathBuf> {
    host.project(window).ok().map(|p| p.root.clone())
}

/// Environment names from the `http-client(.private).env.json` files that apply to `path`.
#[command(trust = trusted)]
pub async fn http_environments(host: &Host, window: &str, path: Option<IpcPath>) -> IdeResult<Vec<String>> {
    let root = root(host, window);
    blocking(move || ide_http::environments(path.as_deref(), root.as_deref())).await
}

/// Sends request `index` of `text` (the editor buffer of `path`) and records
/// the exchange in the response history. Cancel with `cancel_request(request)`.
#[allow(clippy::too_many_arguments)]
#[command(trust = trusted)]
pub async fn http_execute(
    host: &Host,
    window: &str,
    request: RequestId,
    path: Option<IpcPath>,
    text: String,
    index: u32,
    env: Option<String>,
    env_path: Option<IpcPath>,
    overrides: Vec<(String, String)>,
) -> IdeResult<HttpExchange> {
    let project = host.project(window)?;
    let cancel = host.begin_request(request);
    let root = project.root.clone();
    let globals = project.http_globals.lock().clone();
    let path_prepare = path.clone();
    let env_path_prepare = env_path;
    let overrides_prepare = overrides;
    let globals_prepare = globals.clone();
    let cancel_prepare = cancel.clone();
    // Scripts run on the blocking pool. The globals lock is not held across the send.
    let result = async {
        let prepared = blocking(move || {
            ide_http::prepare_run(
                &ide_http::RunInput {
                    text: &text,
                    index,
                    file: path_prepare.as_deref(),
                    root: Some(&root),
                    env: env.as_deref(),
                    overrides: &overrides_prepare,
                    env_file: env_path_prepare.as_deref(),
                },
                &globals_prepare,
                &cancel_prepare,
            )
        })
        .await?;
        ide_http::execute_prepared(prepared, path.as_deref(), &globals, &cancel).await
    }
    .await;
    host.end_request(request);
    let (exchange, delta) = result?;
    delta.apply(&mut project.http_globals.lock());
    let history = project.http_history.clone();
    let saved = exchange.clone();
    tokio::task::spawn_blocking(move || {
        if let Err(e) = history.add(&saved) {
            tracing::warn!("http history: {}", e.message);
        }
    });
    Ok(exchange)
}

#[command(trust = trusted)]
pub fn http_history(host: &Host, window: &str) -> IdeResult<Vec<HistoryEntry>> {
    Ok(host.project(window)?.http_history.list())
}

#[command(trust = trusted)]
pub fn http_history_get(host: &Host, window: &str, id: String) -> IdeResult<HttpExchange> {
    host.project(window)?.http_history.get(&id)
}

#[command(trust = trusted)]
pub fn http_history_clear(host: &Host, window: &str) -> IdeResult<()> {
    host.project(window)?.http_history.clear()
}

/// Convert to cURL and Copy: request `index` of `text` (the editor buffer of `path`), with
/// the variables of `env` substituted, as a cURL command.
#[command(trust = trusted)]
pub async fn http_curl(
    host: &Host,
    window: &str,
    path: Option<IpcPath>,
    text: String,
    index: u32,
    env: Option<String>,
) -> IdeResult<String> {
    let root = root(host, window);
    let globals = host.project(window).map(|p| p.http_globals.lock().clone()).unwrap_or_default();
    blocking(move || {
        ide_http::curl(
            &ide_http::RunInput::new(&text, index, path.as_deref(), root.as_deref(), env.as_deref()),
            &globals,
        )
    })
    .await
}

/// The environment file for the request file `path` (`is_private`: the private one): the nearest
/// existing one, else a new one next to it.
#[command(trust = trusted)]
pub async fn http_environment_file(host: &Host, window: &str, path: IpcPath, is_private: bool) -> IdeResult<IpcPath> {
    let root = root(host, window);
    blocking(move || ide_http::env::environment_file(&path, root.as_deref(), is_private).map(IpcPath::from)).await
}

/// The Actuator endpoints the Spring Boot Actuator dialog reads.
const ACTUATOR_ENDPOINTS: &[&str] = &["health", "beans", "info"];

/// `http://localhost:{port}{base_path}/actuator/{endpoint}`, for a context path the server
/// announced (`/api`) and one of [`ACTUATOR_ENDPOINTS`].
fn actuator_url(port: u16, base_path: &str, endpoint: &str) -> IdeResult<String> {
    let base = base_path.trim_end_matches('/');
    let plain_path = base.is_empty()
        || base.starts_with('/') && base.bytes().all(|c| c.is_ascii_alphanumeric() || b"/-._~".contains(&c));
    if port == 0 || !plain_path || !ACTUATOR_ENDPOINTS.contains(&endpoint) {
        return Err(IdeError::invalid("not a Spring Boot Actuator endpoint"));
    }
    Ok(format!("http://localhost:{port}{base}/actuator/{endpoint}"))
}

/// One Actuator endpoint of a Spring Boot application listening on `port` of the project's host.
/// Unlike [`http_execute`], it is not recorded in the HTTP Client's history.
#[command(trust = trusted)]
pub async fn spring_actuator(
    host: &Host,
    window: &str,
    port: u16,
    base_path: String,
    endpoint: String,
    request: RequestId,
) -> IdeResult<ide_http::HttpResponse> {
    host.project(window)?;
    let url = actuator_url(port, &base_path, &endpoint)?;
    let cancel = host.begin_request(request);
    let prepared = ide_http::PreparedRequest {
        name: None,
        method: "GET".into(),
        url,
        headers: vec![("Accept".into(), "application/json".into())],
        body: None,
    };
    let result = ide_http::exec::execute(&prepared, &cancel).await;
    host.end_request(request);
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Host, HostConfig};
    use ide_core::RequestId;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    #[test]
    fn actuator_urls_stay_on_localhost_and_known_endpoints() {
        use super::actuator_url;
        assert_eq!(actuator_url(8080, "", "health").unwrap(), "http://localhost:8080/actuator/health");
        assert_eq!(actuator_url(9000, "/api/", "beans").unwrap(), "http://localhost:9000/api/actuator/beans");
        for (port, base, endpoint) in [
            (0, "", "health"),
            (8080, "", "shutdown"),
            (8080, "", "health/../env"),
            (8080, "api", "health"),
            (8080, "/api?x=1", "health"),
            (8080, "@evil.example", "health"),
        ] {
            assert!(actuator_url(port, base, endpoint).is_err(), "{port} {base} {endpoint}");
        }
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn spring_actuator_reads_an_endpoint_without_recording_history() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("project");
        std::fs::create_dir_all(&root).unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let seen = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = [0u8; 1024];
            let n = socket.read(&mut buf).await.unwrap();
            let body = r#"{"status":"DOWN"}"#;
            let response = format!(
                "HTTP/1.1 503 Service Unavailable\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            socket.write_all(response.as_bytes()).await.unwrap();
            String::from_utf8_lossy(&buf[..n]).into_owned()
        });
        let host = Host::new(HostConfig::for_test(tmp.path()));
        host.open_project("main", &root).unwrap();
        let response =
            spring_actuator(&host, "main", port, "/api".into(), "health".into(), RequestId::next()).await.unwrap();
        assert_eq!(response.status, 503);
        assert_eq!(response.body.as_deref(), Some(r#"{"status":"DOWN"}"#));
        let request = seen.await.unwrap();
        assert!(request.starts_with("GET /api/actuator/health "), "{request}");
        assert!(host.project("main").unwrap().http_history.list().is_empty());
        let refused = spring_actuator(&host, "main", port, String::new(), "env".into(), RequestId::next()).await;
        assert!(refused.is_err());
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn pre_request_and_handler_deltas_apply_to_http_globals() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("project");
        std::fs::create_dir_all(&root).unwrap();
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = [0u8; 1024];
            let _ = socket.read(&mut buf).await;
            let _ = socket.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok").await;
        });
        let text = format!(
            "< {{%\nclient.global.set(\"fromPre\", \"1\");\n%}}\nGET http://{addr}/\n\n> {{%\nclient.global.set(\"fromHandler\", \"1\");\n%}}\n"
        );
        let file = root.join("api.http");
        std::fs::write(&file, &text).unwrap();
        let host = Host::new(HostConfig::for_test(tmp.path()));
        host.open_project("main", &root).unwrap();
        let exchange =
            http_execute(&host, "main", RequestId::next(), Some(file.as_path().into()), text, 0, None, None, vec![])
                .await
                .unwrap();
        assert_eq!(exchange.response.as_ref().map(|response| response.status), Some(200));
        let globals = host.project("main").unwrap().http_globals.lock().clone();
        assert_eq!(globals.get("fromPre").map(String::as_str), Some("1"));
        assert_eq!(globals.get("fromHandler").map(String::as_str), Some("1"));
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn a_failed_pre_request_script_leaves_no_history_and_no_globals() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("project");
        std::fs::create_dir_all(&root).unwrap();
        let file = root.join("a.http");
        let text = "< {% client.global.set(\"g\", \"1\"); throw new Error(\"no key\"); %}\nGET http://127.0.0.1:9/\n"
            .to_owned();
        std::fs::write(&file, &text).unwrap();
        let host = Host::new(HostConfig::for_test(tmp.path()));
        host.open_project("main", &root).unwrap();
        let path = Some(file.as_path().into());
        let error =
            http_execute(&host, "main", RequestId::next(), path, text, 0, None, None, vec![]).await.unwrap_err();
        assert!(error.message.contains("no key"), "{}", error.message);
        let project = host.project("main").unwrap();
        assert!(project.http_history.list().is_empty());
        assert!(project.http_globals.lock().is_empty());
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn http_run_steps_returns_steps_without_sending() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("project");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("auth.http"), "### login\nGET http://127.0.0.1:9/login\n").unwrap();
        let text = "import ./auth.http\nrun #login\n".to_owned();
        let orders = root.join("orders.http");
        std::fs::write(&orders, &text).unwrap();
        let host = Host::new(HostConfig::for_test(tmp.path()));
        host.open_project("main", &root).unwrap();
        let steps =
            http_run_steps(&host, "main", RequestId::next(), Some(orders.as_path().into()), text, 0).await.unwrap();
        assert_eq!(steps.len(), 1);
        assert!(steps[0].text.contains("/login"), "{}", steps[0].text);
        assert!(steps[0].file.ends_with("auth.http"));
        assert!(steps[0].overrides.is_empty());
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn http_run_steps_honours_stop_before_dispatch() {
        let tmp = tempfile::tempdir().unwrap();
        let host = Host::new(HostConfig::for_test(tmp.path()));
        let request = RequestId::next();
        host.cancel_request(request);
        let error = http_run_steps(&host, "main", request, None, "run missing.http".into(), 0).await.unwrap_err();
        assert_eq!(error.kind, ide_core::error::ErrorKind::Cancelled);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn http_execute_resolves_environment_from_env_path() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("project");
        let caller = root.join("caller");
        let leaf = root.join("leaf");
        std::fs::create_dir_all(&caller).unwrap();
        std::fs::create_dir_all(&leaf).unwrap();
        std::fs::write(caller.join("http-client.env.json"), r#"{"dev":{"host":"from-caller"}}"#).unwrap();
        std::fs::write(leaf.join("http-client.env.json"), r#"{"dev":{"host":"from-leaf"}}"#).unwrap();
        let env_file = caller.join("orders.http");
        std::fs::write(&env_file, "GET https://example.test/\n").unwrap();
        let file = leaf.join("leaf.http");
        let text = "GET https://{{host}}.invalid/leaf\n".to_owned();
        std::fs::write(&file, &text).unwrap();
        let host = Host::new(HostConfig::for_test(tmp.path()));
        host.open_project("main", &root).unwrap();
        let exchange = http_execute(
            &host,
            "main",
            RequestId::next(),
            Some(file.as_path().into()),
            text,
            0,
            Some("dev".into()),
            Some(env_file.as_path().into()),
            vec![],
        )
        .await
        .unwrap();
        assert!(exchange.request.url.contains("from-caller"), "{}", exchange.request.url);
        assert!(!exchange.request.url.contains("from-leaf"), "{}", exchange.request.url);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn http_execute_with_overrides_substitutes_value() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("project");
        std::fs::create_dir_all(&root).unwrap();
        let file = root.join("a.http");
        let text = "GET https://{{host}}.invalid/x\n".to_owned();
        std::fs::write(&file, &text).unwrap();
        let host = Host::new(HostConfig::for_test(tmp.path()));
        host.open_project("main", &root).unwrap();
        let exchange = http_execute(
            &host,
            "main",
            RequestId::next(),
            Some(file.as_path().into()),
            text,
            0,
            None,
            None,
            vec![("host".into(), "override.test".into())],
        )
        .await
        .unwrap();
        assert_eq!(exchange.request.url, "https://override.test.invalid/x");
    }
}

/// Where `{{name}}` is defined in the environment files that apply to request file `path`
/// (Navigate › Declaration on a variable), private file first. With `env`, only the key a request
/// run in that environment reads.
#[command(trust = trusted)]
pub async fn http_variable_definitions(
    host: &Host,
    window: &str,
    path: IpcPath,
    name: String,
    env: Option<String>,
) -> IdeResult<Vec<Location>> {
    let root = root(host, window);
    blocking(move || Ok(ide_http::env::variable_definitions(&path, root.as_deref(), &name, env.as_deref()))).await
}

/// Expands the `run` directive at `index` into the requests it sends. Does not send them.
/// File reads happen on the blocking pool.
#[command(trust = trusted)]
pub async fn http_run_steps(
    host: &Host,
    window: &str,
    request: RequestId,
    path: Option<IpcPath>,
    text: String,
    index: u32,
) -> IdeResult<Vec<ide_http::RunStep>> {
    let root = root(host, window);
    let cancel = host.begin_request(request);
    let result =
        blocking(move || ide_http::resolve_run_cancellable(path.as_deref(), &text, index, root.as_deref(), &cancel))
            .await;
    host.end_request(request);
    result
}

ide_command::domain!(
    http: http_curl,
    http_environment_file,
    http_environments,
    http_execute,
    http_history,
    http_history_clear,
    http_history_get,
    http_run_steps,
    http_variable_definitions,
    spring_actuator,
);
