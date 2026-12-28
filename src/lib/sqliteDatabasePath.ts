import path from "path";
import { fileURLToPath } from "url";

/**
 * Prisma resolves relative SQLite datasource paths from the schema directory.
 * Return null for connection strings that do not identify a local file.
 */
export function resolveSqliteDatabasePath(
  databaseUrl: string | undefined,
  schemaDirectory: string,
): string | null {
  const url = databaseUrl?.trim();
  if (!url?.startsWith("file:")) return null;
  const fileUrl = url.split("?")[0];
  const location = fileUrl.slice("file:".length);
  if (!location || location === ":memory:" || location.includes("\0")) return null;

  try {
    const filePath = location.startsWith("//") ? fileURLToPath(fileUrl) : location;
    return path.resolve(schemaDirectory, filePath);
  } catch {
    return null;
  }
}

export function displaySqliteDatabasePath(filePath: string, projectDirectory: string): string {
  const relative = path.relative(projectDirectory, filePath);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    return "SQLite database file";
  }
  return relative.split(path.sep).join("/");
}
