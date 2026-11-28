import path from "node:path";
import { CYPHER_DIR, createDriver, toPlainValue, waitForNeo4j } from "./config.js";
import { loadNamedQueries } from "./cypherLoader.js";

/**
 * Executes a named Cypher query and prints results cleanly to stdout.
 * @param {import("neo4j-driver").Driver} driver
 * @param {string} title
 * @param {string} cypher
 * @param {Record<string, unknown>} [params]
 */
async function executeAndPrint(driver, title, cypher, params = {}) {
  console.log(`\n=== ${title} ===`);
  const { records } = await driver.executeQuery(cypher, params);

  if (records.length === 0) {
    console.log("Nenhum resultado encontrado.");
    return;
  }

  const rows = records.map((record) => {
    const obj = {};
    for (const key of record.keys) {
      const value = toPlainValue(record.get(key));
      obj[key] =
        Array.isArray(value) || (value && typeof value === "object")
          ? JSON.stringify(value)
          : value;
    }
    return obj;
  });

  console.table(rows);
}

async function main() {
  const queriesPath = path.join(CYPHER_DIR, "queries.cypher");
  const queries = await loadNamedQueries(queriesPath);

  const driver = createDriver();
  try {
    await waitForNeo4j(driver);

    await executeAndPrint(
      driver,
      "1. Maiores colaboradores (feats)",
      queries.q1_top_collaborators
    );

    await executeAndPrint(
      driver,
      "2. Ponte entre estilos (>= 3 generos)",
      queries.q2_genre_bridges
    );

    await executeAndPrint(
      driver,
      "3A. Descoberta de artistas (Coldplay)",
      queries.q3_artist_discovery,
      { artistName: "Coldplay" }
    );

    await executeAndPrint(
      driver,
      "3B. Descoberta de artistas (Anitta)",
      queries.q3_artist_discovery,
      { artistName: "Anitta" }
    );

    await executeAndPrint(
      driver,
      "4A. Playlist por energia (genero = 'pop')",
      queries.q4_playlist_by_genre,
      { genre: "pop" }
    );

    await executeAndPrint(
      driver,
      "4B. Playlist por energia (agrupada por genero)",
      queries.q4_playlist_grouped_by_genre
    );
  } finally {
    await driver.close();
  }
}

main().catch((error) => {
  console.error("Erro ao executar consultas:", error);
  process.exitCode = 1;
});
