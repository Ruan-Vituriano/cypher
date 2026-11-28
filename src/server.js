import path from "node:path";
import express from "express";
import { ROOT_DIR, createDriver, getNeo4jConfig } from "./config.js";
import {
  getActivityQueries,
  getDatabaseStats,
  getDiscoveryGraph,
  listGenres,
  runCypher,
  searchArtists,
} from "./queryService.js";

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

const app = express();
const driver = createDriver();

app.use(express.json());
app.use(express.static(PUBLIC_DIR));

/**
 * Wraps async route handlers with uniform Neo4j error formatting.
 */
function handleRoute(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      const isConnError =
        error.code === "ServiceUnavailable" ||
        /ECONNREFUSED|Could not perform discovery/i.test(error.message);
      res.status(isConnError ? 503 : 500).json({
        error: isConnError
          ? "O catálogo musical está temporariamente indisponível. Tente novamente em instantes."
          : "Não foi possível carregar os dados agora. Tente novamente.",
      });
    }
  };
}

app.get(
  "/api/health",
  handleRoute(async (_req, res) => {
    await driver.verifyConnectivity();
    const { uri } = getNeo4jConfig();
    res.json({ ok: true, neo4jUri: uri });
  })
);

app.get(
  "/api/stats",
  handleRoute(async (_req, res) => {
    const stats = await getDatabaseStats(driver);
    res.json({ stats });
  })
);

app.get(
  "/api/genres",
  handleRoute(async (_req, res) => {
    const genres = await listGenres(driver);
    res.json({ genres });
  })
);

app.get(
  "/api/artists/search",
  handleRoute(async (req, res) => {
    const q = String(req.query.q || "").trim();
    if (!q) {
      res.json({ artists: [] });
      return;
    }
    const artists = await searchArtists(driver, q);
    res.json({ artists });
  })
);

app.get(
  "/api/queries/collaborators",
  handleRoute(async (_req, res) => {
    const queries = await getActivityQueries();
    const cypher = queries.q1_top_collaborators;
    const rows = await runCypher(driver, cypher);
    res.json({ cypher, rows });
  })
);

app.get(
  "/api/queries/genre-bridges",
  handleRoute(async (_req, res) => {
    const queries = await getActivityQueries();
    const cypher = queries.q2_genre_bridges;
    const rows = await runCypher(driver, cypher);
    res.json({ cypher, rows });
  })
);

app.get(
  "/api/queries/discovery",
  handleRoute(async (req, res) => {
    const artistName = String(req.query.artist || "Coldplay").trim();
    const queries = await getActivityQueries();
    const cypher = queries.q3_artist_discovery;
    const [rows, graph] = await Promise.all([
      runCypher(driver, cypher, { artistName }),
      getDiscoveryGraph(driver, artistName),
    ]);
    res.json({ artistName, cypher, rows, graph });
  })
);

app.get(
  "/api/queries/playlist",
  handleRoute(async (req, res) => {
    const mode = req.query.mode === "grouped" ? "grouped" : "genre";
    const genre = String(req.query.genre || "pop").trim();
    const queries = await getActivityQueries();
    const cypher =
      mode === "grouped" ? queries.q4_playlist_grouped_by_genre : queries.q4_playlist_by_genre;
    const rows = await runCypher(driver, cypher, mode === "grouped" ? {} : { genre });
    res.json({ mode, genre, cypher, rows });
  })
);

const server = app.listen(PORT, () => {
  console.log(`Frontend & API disponiveis em http://localhost:${PORT}`);
});

async function shutdown() {
  server.close();
  await driver.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
