//! Discover local Spring Boot entry points. Keep values in env/repos.json.
use greenroom_plugin::{Error, Invocation, Plugin, Project, host, register_plugin};
use regex_lite::Regex;
use serde_json::{Value, json};
use std::collections::BTreeSet;

const OUTPUT: &str = ".run/greenroom-spring.json";
const SOURCE: &str = "env/repos.json";

fn main_class(project: &Project, dir: &str) -> Result<String, Error> {
    let package = Regex::new(r"(?m)^\s*package\s+([\w.]+)\s*;").unwrap();
    let class = Regex::new(r"\bclass\s+([A-Za-z_][\w$]*)").unwrap();
    let main = Regex::new(r"\bstatic\s+void\s+main\s*\(").unwrap();
    let mut found = BTreeSet::new();
    let files = project.find_files(&format!("{dir}/src/main/java/**/*.java"), 2001)?;
    if files.len() > 2000 {
        return Err(format!("{dir}: set mainClass for large modules").into());
    }
    for path in files {
        let text = project.read_file(&path)?;
        let Some((_, rest)) = text.split_once("@SpringBootApplication") else { continue };
        if !main.is_match(rest) {
            continue;
        }
        if let Some(c) = class.captures(rest) {
            let prefix = package.captures(&text).map(|p| format!("{}.", &p[1])).unwrap_or_default();
            found.insert(format!("{prefix}{}", &c[1]));
        }
    }
    if found.len() != 1 {
        return Err(format!("{dir}: expected one @SpringBootApplication with main. Set mainClass explicitly.").into());
    }
    Ok(found.pop_first().unwrap())
}

fn check_env(value: Option<&Value>) -> Result<(), Error> {
    if let Some(v) = value {
        let vars = v.as_object().ok_or("env must be an object")?;
        for (name, value) in vars {
            if name.is_empty() || name.contains(['=', '\0']) || !value.as_str().is_some_and(|s| !s.contains('\0')) {
                return Err("Invalid environment variable. Use string values.".into());
            }
        }
    }
    Ok(())
}

fn plan(project: &Project) -> Result<Value, Error> {
    let input: Value = serde_json::from_str(&project.read_file(SOURCE)?).map_err(|_| "Invalid env/repos.json")?;
    check_env(input.get("env"))?;
    let repos = input.get("repos").unwrap_or(&input).as_array().ok_or("Expected a repos array")?;
    if repos.is_empty() {
        return Err("No repositories".into());
    }
    let mut seen = BTreeSet::new();
    let mut configs = Vec::new();
    let valid = Regex::new(r"^[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z_$][A-Za-z0-9_$]*)*$").unwrap();
    for repo in repos {
        check_env(repo.get("env"))?;
        let path = repo["path"].as_str().ok_or("Missing repository path")?;
        if path.split('/').any(|p| {
            p.is_empty()
                || p == "."
                || p == ".."
                || !p.bytes().all(|b| b.is_ascii_alphanumeric() || b" ._-".contains(&b))
        }) || !seen.insert(path.to_ascii_lowercase())
        {
            return Err("Use unique project-relative repository paths without traversal".into());
        }
        if !project.exists(&format!("{path}/pom.xml"))? {
            return Err(format!("Missing {path}/pom.xml").into());
        }
        let class = match repo.get("mainClass") {
            Some(c) => c.as_str().ok_or("Invalid mainClass")?.to_owned(),
            None => main_class(project, path)?,
        };
        if !valid.is_match(&class) {
            return Err(format!("{path}: invalid mainClass").into());
        }
        configs.push(json!({"path":path,"mainClass":class}));
    }
    Ok(json!({"format":"greenroom.spring.v1","configurations":configs}))
}

#[derive(Default)]
pub struct Importer;

impl Plugin for Importer {
    fn run_command(&mut self, id: &str, ctx: &Invocation, _: Option<&str>) -> Result<Option<String>, Error> {
        if id != "import-repos" {
            return Err("Unknown command".into());
        }
        let project = ctx.project().ok_or("Open a trusted project folder")?;
        let output = plan(&project)?;
        if project.exists(OUTPUT)? {
            let old: Value = serde_json::from_str(&project.read_file(OUTPUT)?).unwrap_or_default();
            if old["format"] != output["format"] {
                return Err("Refusing to replace an unrelated .run file".into());
            }
        }
        let names: Vec<_> =
            output["configurations"].as_array().unwrap().iter().map(|c| c["path"].as_str().unwrap()).collect();
        if !host::confirm(
            "Import Spring Repositories",
            &format!(
                "Link these Maven modules and regenerate {OUTPUT}? Run and Debug will use variables from {SOURCE}.\n\n{}",
                names.join("\n")
            ),
        )? {
            return Ok(None);
        }
        project.write_file(OUTPUT, &serde_json::to_string_pretty(&output).unwrap())?;
        Ok(Some("greenroom.spring.v1".into()))
    }
}
register_plugin!(Importer);

#[cfg(test)]
mod tests {
    use super::*;
    use greenroom_plugin::mock::MockHost;
    #[test]
    fn imports_without_copying_credentials() {
        let h = MockHost::install();
        h.set_project_root(Some("/work"));
        h.add_file(
            "env/repos.json",
            r#"{"env":{"TOKEN":"private"},"repos":[{"path":"a","mainClass":"a.Main"},{"path":"b"}]}"#,
        );
        for p in ["a", "b"] {
            h.add_file(&format!("{p}/pom.xml"), "<project/>");
        }
        h.add_file(
            "b/src/main/java/b/Main.java",
            "package b; @SpringBootApplication public class Main {public static void main(String[] args) {}}",
        );
        let ctx = h.invocation();
        let p = ctx.project().unwrap();
        assert!(Importer.run_command("import-repos", &ctx, None).unwrap().is_none());
        assert!(!p.exists(OUTPUT).unwrap());
        h.answer_next_prompt(Some(&["yes"]));
        Importer.run_command("import-repos", &ctx, None).unwrap();
        let text = p.read_file(OUTPUT).unwrap();
        assert!(!text.contains("private"));
        assert!(text.contains("b.Main"));
        for bad in ["../a", "a/..", "/a", "a*"] {
            h.add_file("env/repos.json", &json!([{"path":bad,"mainClass":"a.Main"}]).to_string());
            assert!(plan(&p).is_err());
        }
    }
}
