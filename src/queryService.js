import path from "node:path";
import { CYPHER_DIR, toPlainValue } from "./config.js";
import { loadNamedQueries } from "./cypherLoader.js";

let cachedQueries = null;

/**
 * Loads and caches named Cypher queries from `cypher/queries.cypher`.
 * @returns {Promise<Record<string, string>>}
 */
export async function getActivityQueries() {
  if (!cachedQueries) {
    cachedQueries = await loadNamedQueries(path.join(CYPHER_DIR, "queries.cypher"));
  }
  return cachedQueries;
}

/**
 * Executes a Cypher query and returns plain JS record objects.
 * @param {import("neo4j-driver").Driver} driver
 * @param {string} cypher
 * @param {Record<string, unknown>} [params]
 * @returns {Promise<Array<Record<string, unknown>>>}
 */
export async function runCypher(driver, cypher, params = {}) {
  const { records } = await driver.executeQuery(cypher, params);
  return records.map((record) => {
    const obj = {};
    for (const key of record.keys) {
      obj[key] = toPlainValue(record.get(key));
    }
    return obj;
  });
}

/**
 * Returns total counts for all node labels and relationship types in the graph.
 * @param {import("neo4j-driver").Driver} driver
 */
export async function getDatabaseStats(driver) {
  return runCypher(
    driver,
    `
    CALL () {
      MATCH (a:Artist) RETURN 'Artist' AS entity, count(a) AS total
      UNION ALL
      MATCH (t:Track) RETURN 'Track' AS entity, count(t) AS total
      UNION ALL
      MATCH (g:Genre) RETURN 'Genre' AS entity, count(g) AS total
      UNION ALL
      MATCH ()-[r:PERFORMED]->() RETURN 'PERFORMED' AS entity, count(r) AS total
      UNION ALL
      MATCH ()-[r:IN_GENRE]->() RETURN 'IN_GENRE' AS entity, count(r) AS total
    }
    RETURN entity, total
    `
  );
}

/**
 * Lists all genre names sorted alphabetically.
 * @param {import("neo4j-driver").Driver} driver
 */
export async function listGenres(driver) {
  const rows = await runCypher(driver, "MATCH (g:Genre) RETURN g.name AS name ORDER BY name ASC");
  return rows.map((row) => row.name);
}

/**
 * Searches artist names by case-insensitive substring.
 * @param {import("neo4j-driver").Driver} driver
 * @param {string} queryText
 */
export async function searchArtists(driver, queryText) {
  const rows = await runCypher(
    driver,
    `
    MATCH (a:Artist)
    WHERE toLower(a.name) CONTAINS toLower($q)
    RETURN a.name AS name
    ORDER BY size(a.name) ASC, a.name ASC
    LIMIT 15
    `,
    { q: queryText }
  );
  return rows.map((row) => row.name);
}

/**
 * Builds a small 2-hop collaboration network for visualizing artist discovery.
 * @param {import("neo4j-driver").Driver} driver
 * @param {string} artistName
 */
export async function getDiscoveryGraph(driver, artistName) {
  const rows = await runCypher(
    driver,
    `
    MATCH (target:Artist {name: $artistName})-[:PERFORMED]->(:Track)<-[:PERFORMED]-(partner:Artist)
    WHERE partner <> target
    WITH DISTINCT target, partner
    MATCH (partner)-[:PERFORMED]->(:Track)<-[:PERFORMED]-(foaf:Artist)
    WHERE foaf <> partner
      AND foaf <> target
      AND NOT (target)-[:PERFORMED]->(:Track)<-[:PERFORMED]-(foaf)
    WITH target, partner, foaf
    LIMIT 45
    RETURN target.name AS target, partner.name AS partner, foaf.name AS recommended
    `,
    { artistName }
  );

  const nodesMap = new Map();
  const edges = [];
  const edgeKeys = new Set();

  const addNode = (id, role) => {
    if (!nodesMap.has(id)) nodesMap.set(id, { id, label: id, role });
  };
  const addEdge = (source, target) => {
    const key = [source, target].sort().join("\u0000");
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push({ source, target });
    }
  };

  for (const row of rows) {
    addNode(row.target, "target");
    addNode(row.partner, "partner");
    addNode(row.recommended, "recommended");
    addEdge(row.target, row.partner);
    addEdge(row.partner, row.recommended);
  }

  return {
    nodes: [...nodesMap.values()],
    edges,
  };
}
