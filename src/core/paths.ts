import { homedir } from "node:os";
import { join, resolve } from "node:path";

export const PROJECT_DIR_NAME = ".decision-map";

export function resolveProjectDir(projectRoot: string): string {
  return resolve(projectRoot, PROJECT_DIR_NAME);
}

export function resolveProjectConfigPath(projectRoot: string): string {
  return join(resolveProjectDir(projectRoot), "project.json");
}

export function resolveProjectDataPath(projectRoot: string, name: string): string {
  return join(resolveProjectDir(projectRoot), name);
}

export function resolveGlobalDecisionDir(): string {
  if (process.env.DECISION_MAP_HOME) {
    return resolve(process.env.DECISION_MAP_HOME);
  }
  return join(homedir(), ".decision-map");
}

export function resolveGlobalRegistryPath(): string {
  return join(resolveGlobalDecisionDir(), "registry.json");
}
