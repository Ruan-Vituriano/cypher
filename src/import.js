import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse";
import neo4j from "neo4j-driver";
import { CSV_PATH, CYPHER_DIR, createDriver, toPlainValue, waitForNeo4j } from "./config.js";
import { loadCypherStatements } from "./cypherLoader.js";

const BATCH_SIZE = 2000;

/**
 * Parses a numeric string returning null if invalid.
 * @param {string | undefined} raw
 * @param {boolean} asInteger
 */
function parseNumber(raw, asInteger = false) {
  if (raw === undefined || raw === null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return asInteger ? neo4j.int(Math.trunc(num)) : num;
}

/**
 * Splits `;`-delimited artist credits into unique, trimmed names.
 * @param {string | undefined} rawArtists
 * @returns {string[]}
 */
function parseArtists(rawArtists) {
  if (!rawArtists) return [];
  const seen = new Set();
  for (const part of rawArtists.split(";")) {
    const name = part.trim();
    if (name) seen.add(name);
  }
  return [...seen];
}

/**
 * Reads `data/dataset.csv` and builds deduplicated collections for batch import.
 */
async function loadNormalizedDataset() {
  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`Arquivo nao encontrado: ${CSV_PATH}. Execute 'npm run download' antes.`);
  }

  const tracksById = new Map();
  const artistsSet = new Set();
  const genresSet = new Set();
  const performedKeys = new Set();
  const performedPairs = [];
  const trackGenreKeys = new Set();
  const trackGenrePairs = [];

  let rowCount = 0;
  let skippedRows = 0;

  const parser = fs.createReadStream(CSV_PATH).pipe(
    parse({
      columns: true,
      skip_empty_lines: true,
      bom: true,
      relax_quotes: true,
    })
  );

  for await (const row of parser) {
    rowCount++;
    const trackId = row.track_id?.trim();
    const trackName = row.track_name?.trim();
    const genre = row.track_genre?.trim();
    const artists = parseArtists(row.artists);

    if (!trackId || !trackName || artists.length === 0) {
      skippedRows++;
      continue;
    }

    // Deduplicate Track nodes by track_id so multi-genre rows never inflate track/feat counts
    if (!tracksById.has(trackId)) {
      tracksById.set(trackId, {
        track_id: trackId,
        name: trackName,
        album_name: row.album_name?.trim() || null,
        popularity: parseNumber(row.popularity, true),
        energy: parseNumber(row.energy),
        danceability: parseNumber(row.danceability),
        duration_ms: parseNumber(row.duration_ms, true),
        explicit: String(row.explicit).toLowerCase() === "true",
        valence: parseNumber(row.valence),
        tempo: parseNumber(row.tempo),
      });
    }

    for (const artistName of artists) {
      artistsSet.add(artistName);
      const perfKey = `${artistName}\u0000${trackId}`;
      if (!performedKeys.has(perfKey)) {
        performedKeys.add(perfKey);
        performedPairs.push({ artist_name: artistName, track_id: trackId });
      }
    }

    if (genre) {
      genresSet.add(genre);
      const genreKey = `${trackId}\u0000${genre}`;
      if (!trackGenreKeys.has(genreKey)) {
        trackGenreKeys.add(genreKey);
        trackGenrePairs.push({ track_id: trackId, genre_name: genre });
      }
    }
  }

  return {
    stats: { rowCount, skippedRows },
    genres: [...genresSet].map((name) => ({ name })),
    artists: [...artistsSet].map((name) => ({ name })),
    tracks: [...tracksById.values()],
    performedPairs,
    trackGenrePairs,
  };
}

/**
 * Executes a parameterized UNWIND Cypher query in fixed-size batches.
 * @param {import("neo4j-driver").Driver} driver
 * @param {string} label
 * @param {Array<Record<string, unknown>>} items
 * @param {string} cypher
 */
async function runInBatches(driver, label, items, cypher) {
  const total = items.length;
  for (let offset = 0; offset < total; offset += BATCH_SIZE) {
    const batch = items.slice(offset, offset + BATCH_SIZE);
    await driver.executeQuery(cypher, { rows: batch });
    const done = Math.min(offset + batch.length, total);
    process.stdout.write(`\r${label}: ${done}/${total}`);
  }
  process.stdout.write("\n");
}

/**
 * Applies Neo4j constraints and indexes from `cypher/01_schema_and_indexes.cypher`.
 * @param {import("neo4j-driver").Driver} driver
 */
async function applySchema(driver) {
  const schemaPath = path.join(CYPHER_DIR, "01_schema_and_indexes.cypher");
  const statements = await loadCypherStatements(schemaPath);
  for (const statement of statements) {
    await driver.executeQuery(statement);
  }
  console.log(`Schema aplicado (${statements.length} instrucoes).`);
}

/**
 * Prints final node and relationship counts from Neo4j.
 * @param {import("neo4j-driver").Driver} driver
 */
async function printDatabaseSummary(driver) {
  const { records } = await driver.executeQuery(`
    CALL () {
      MATCH (a:Artist) RETURN 'Artist' AS label, count(a) AS total
      UNION ALL
      MATCH (t:Track) RETURN 'Track' AS label, count(t) AS total
      UNION ALL
      MATCH (g:Genre) RETURN 'Genre' AS label, count(g) AS total
      UNION ALL
      MATCH ()-[r:PERFORMED]->() RETURN 'PERFORMED' AS label, count(r) AS total
      UNION ALL
      MATCH ()-[r:IN_GENRE]->() RETURN 'IN_GENRE' AS label, count(r) AS total
    }
    RETURN label, total
  `);

  const summary = records.map((record) => ({
    entity: record.get("label"),
    total: toPlainValue(record.get("total")),
  }));
  console.log("\nResumo no Neo4j:");
  console.table(summary);
}

async function main() {
  console.log("Lendo e normalizando data/dataset.csv...");
  const data = await loadNormalizedDataset();
  console.log(
    `CSV processado: ${data.stats.rowCount} linhas (${data.stats.skippedRows} ignoradas) -> ` +
      `${data.tracks.length} faixas unicas, ${data.artists.length} artistas, ${data.genres.length} generos.`
  );

  const driver = createDriver();
  try {
    await waitForNeo4j(driver);
    await applySchema(driver);

    await runInBatches(
      driver,
      "Importando :Genre",
      data.genres,
      "UNWIND $rows AS row MERGE (:Genre {name: row.name})"
    );

    await runInBatches(
      driver,
      "Importando :Artist",
      data.artists,
      "UNWIND $rows AS row MERGE (:Artist {name: row.name})"
    );

    await runInBatches(
      driver,
      "Importando :Track",
      data.tracks,
      `
      UNWIND $rows AS row
      MERGE (t:Track {track_id: row.track_id})
      SET t.name = row.name,
          t.album_name = row.album_name,
          t.popularity = row.popularity,
          t.energy = row.energy,
          t.danceability = row.danceability,
          t.duration_ms = row.duration_ms,
          t.explicit = row.explicit,
          t.valence = row.valence,
          t.tempo = row.tempo
      `
    );

    await runInBatches(
      driver,
      "Criando [:PERFORMED]",
      data.performedPairs,
      `
      UNWIND $rows AS row
      MATCH (a:Artist {name: row.artist_name})
      MATCH (t:Track {track_id: row.track_id})
      MERGE (a)-[:PERFORMED]->(t)
      `
    );

    await runInBatches(
      driver,
      "Criando [:IN_GENRE]",
      data.trackGenrePairs,
      `
      UNWIND $rows AS row
      MATCH (t:Track {track_id: row.track_id})
      MATCH (g:Genre {name: row.genre_name})
      MERGE (t)-[:IN_GENRE]->(g)
      `
    );

    await printDatabaseSummary(driver);
  } finally {
    await driver.close();
  }
}

main().catch((error) => {
  console.error("Erro na importacao:", error);
  process.exitCode = 1;
});
