import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import neo4j from "neo4j-driver";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "..");
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const CSV_PATH = path.join(DATA_DIR, "dataset.csv");
export const CYPHER_DIR = path.join(ROOT_DIR, "cypher");

dotenv.config({ path: path.join(ROOT_DIR, ".env") });

/**
 * Returns Neo4j connection configuration from environment variables.
 */
export function getNeo4jConfig() {
  return {
    uri: process.env.NEO4J_URI || "bolt://localhost:7687",
    user: process.env.NEO4J_USER || "neo4j",
    password: process.env.NEO4J_PASSWORD || "spotify123",
  };
}

/**
 * Creates a Neo4j driver instance configured from environment variables.
 */
export function createDriver() {
  const { uri, user, password } = getNeo4jConfig();
  return neo4j.driver(uri, neo4j.auth.basic(user, password));
}

/**
 * Polls Neo4j connectivity until it responds or times out.
 * @param {import("neo4j-driver").Driver} driver
 * @param {{ retries?: number, delayMs?: number }} [options]
 */
export async function waitForNeo4j(driver, { retries = 20, delayMs = 3000 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await driver.verifyConnectivity();
      return;
    } catch (error) {
      if (attempt === retries) {
        throw new Error(`Nao foi possivel conectar ao Neo4j apos ${retries} tentativas: ${error.message}`);
      }
      console.log(`Aguardando Neo4j iniciar (tentativa ${attempt}/${retries})...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

/**
 * Recursively converts Neo4j Integer and nested values to plain JS values for display.
 * @param {unknown} value
 * @returns {unknown}
 */
export function toPlainValue(value) {
  if (neo4j.isInt(value)) {
    return value.inSafeRange() ? value.toNumber() : value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(toPlainValue);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, toPlainValue(item)])
    );
  }
  return value;
}
