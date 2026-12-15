/**
 * The Go Workspace pane: the modules a `go.work` file at the project root uses, each
 * listed as a root of its own. Reads the same `use` directives as `ide_core::go::work_modules`.
 */

export interface GoWorkspaceModule {
  /** Absolute module directory. */
  dir: string;
  /** The `use` path as written in go.work (`./api`). */
  use: string;
  /** Module path from the module's `go.mod`, when it has one. */
  module: string | null;
}

/** Module directories of a go.work file, as written. Empty when the file does not parse. */
export function goWorkUses(text: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === "\n" || ch === "(" || ch === ")") {
      tokens.push(ch);
      i++;
    } else if (/\s/.test(ch)) i++;
    else if (ch === "/" && text[i + 1] === "/") {
      const end = text.indexOf("\n", i);
      i = end < 0 ? text.length : end;
    } else if (ch === "`") {
      const end = text.indexOf("`", i + 1);
      if (end < 0) return [];
      tokens.push(text.slice(i + 1, end));
      i = end + 1;
    } else if (ch === '"') {
      let j = i + 1;
      let value = "";
      for (; j < text.length && text[j] !== '"'; j++) {
        if (text[j] === "\n") return [];
        if (text[j] === "\\") {
          const next = text[++j];
          if (next !== "\\" && next !== '"') return [];
        }
        value += text[j];
      }
      if (j >= text.length) return [];
      tokens.push(value);
      i = j + 1;
    } else {
      let j = i;
      while (j < text.length && !/[\s()]/.test(text[j]!)) j++;
      tokens.push(text.slice(i, j));
      i = j;
    }
  }
  const out: string[] = [];
  let start = true;
  for (let t = 0; t < tokens.length; t++) {
    const token = tokens[t]!;
    if (token === "\n") {
      start = true;
      continue;
    }
    if (start && token === "use" && t + 1 < tokens.length) {
      const path = tokens[++t]!;
      if (path === "(") {
        const paths: string[] = [];
        let closed = false;
        for (t++; t < tokens.length; t++) {
          if (tokens[t] === ")") {
            closed = true;
            break;
          }
          if (tokens[t] !== "\n" && tokens[t]) paths.push(tokens[t]!);
        }
        if (closed) out.push(...paths);
      } else if (path !== "\n" && path) out.push(path);
      else if (path === "\n") t--;
    }
    start = false;
  }
  return [...new Set(out)];
}

/** The `module` path of a go.mod file. */
export function goModPath(gomod: string): string | null {
  return /^\s*module\s+("?)([^\s"]+)\1/m.exec(gomod)?.[2] ?? null;
}

const isAbsolute = (p: string) => p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p);

/** `use` resolved against the workspace folder, with `.` and `..` segments folded. */
export function goWorkModuleDir(root: string, use: string): string {
  const path = (isAbsolute(use) ? use : `${root}/${use}`).replace(/\\/g, "/");
  const drive = /^[A-Za-z]:/.exec(path)?.[0] ?? "";
  const parts: string[] = [];
  for (const part of path.slice(drive.length).split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return `${drive}/${parts.join("/")}`;
}

/**
 * The workspace modules of `root`: `null` without a go.work file. Like run detection,
 * a `use` directory without a readable go.mod is left out.
 */
export async function loadGoWorkspace(
  root: string,
  readText: (path: string) => Promise<string>,
): Promise<GoWorkspaceModule[] | null> {
  let work: string;
  try {
    work = await readText(`${root}/go.work`);
  } catch {
    return null;
  }
  const seen = new Set<string>();
  const modules = await Promise.all(
    goWorkUses(work).map(async (use): Promise<GoWorkspaceModule | null> => {
      const dir = goWorkModuleDir(root, use);
      if (seen.has(dir)) return null;
      seen.add(dir);
      try {
        return { dir, use, module: goModPath(await readText(`${dir}/go.mod`)) };
      } catch {
        return null;
      }
    }),
  );
  return modules.filter((m): m is GoWorkspaceModule => m !== null);
}
