import fs from "node:fs/promises";

/**
 * Strips single-line Cypher comments (`// ...`) and splits statements by `;`.
 * @param {string} filePath
 * @returns {Promise<string[]>}
 */
export async function loadCypherStatements(filePath) {
  const raw = await fs.readFile(filePath, "utf8");
  const cleaned = raw
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n");

  return cleaned
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(Boolean);
}

/**
 * Parses named Cypher queries annotated with `// @query: <name>` markers.
 * Keeps `cypher/queries.cypher` as the single source of truth for both Browser and Node.
 * @param {string} filePath
 * @returns {Promise<Record<string, string>>}
 */
export async function loadNamedQueries(filePath) {
  const raw = await fs.readFile(filePath, "utf8");
  const queries = {};
  let currentName = null;
  let buffer = [];

  const flush = () => {
    if (!currentName) return;
    const cypher = buffer
      .join("\n")
      .replace(/;\s*$/, "")
      .trim();
    if (cypher) {
      queries[currentName] = cypher;
    }
    buffer = [];
  };

  for (const line of raw.split(/\r?\n/)) {
    const markerMatch = line.trim().match(/^\/\/\s*@query:\s*([A-Za-z0-9_]+)$/);
    if (markerMatch) {
      flush();
      currentName = markerMatch[1];
      continue;
    }
    if (currentName && !line.trimStart().startsWith("//")) {
      buffer.push(line);
    }
  }
  flush();

  return queries;
}
