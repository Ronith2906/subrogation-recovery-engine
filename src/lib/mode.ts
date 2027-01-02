function envValue(name: string): string | undefined {
  if (typeof process === "undefined" || !process.env) return undefined;
  const value = process.env[name];
  return value && value.length > 0 ? value : undefined;
}

/** Pilot mode is opt-in. The public demo stays the default. */
export function pilotMode(): boolean {
  const mode = envValue("RECOVERY_DESK_MODE")?.toLowerCase();
  return mode === "pilot";
}

export function pilotDbPath(): string {
  return envValue("RECOVERY_DESK_DB_PATH") ?? `${process.cwd()}/data/pilot.db`;
}

export function pilotUploadDir(): string {
  return envValue("RECOVERY_DESK_UPLOAD_DIR") ?? `${process.cwd()}/data/uploads`;
}
