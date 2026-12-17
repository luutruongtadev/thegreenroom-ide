import { it, expect, vi } from "vitest";
import { registerAction } from "@/platform/actions";
import { createMemoryPluginsBackend, setPluginsBackend } from "../backend";
import { runPluginCommand } from "../store";

it("hands off only a successful Spring import to the run service", async ({ onTestFinished }) => {
  const load = vi.fn();
  onTestFinished(registerAction({ id: "run.importSpringRepos", title: "Import", run: load }));
  const runCommand = vi.fn().mockResolvedValueOnce(null).mockResolvedValue("greenroom.spring.v1");
  setPluginsBackend({ ...createMemoryPluginsBackend([]), runCommand });
  onTestFinished(() => setPluginsBackend(null));
  await runPluginCommand("greenroom.spring-repos", "import-repos");
  await runPluginCommand("other", "import-repos");
  expect(load).not.toHaveBeenCalled();
  await runPluginCommand("greenroom.spring-repos", "import-repos");
  expect(load).toHaveBeenCalledTimes(1);
});
