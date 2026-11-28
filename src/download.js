import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import AdmZip from "adm-zip";
import { CSV_PATH, DATA_DIR } from "./config.js";

const KAGGLE_DATASET_URL =
  "https://www.kaggle.com/api/v1/datasets/download/maharshipandya/-spotify-tracks-dataset";
const ZIP_PATH = path.join(DATA_DIR, "spotify-tracks-dataset.zip");

/**
 * Downloads the Kaggle Spotify tracks dataset archive and extracts `dataset.csv`.
 */
async function downloadDataset() {
  const force = process.argv.includes("--force");

  await fsp.mkdir(DATA_DIR, { recursive: true });

  if (fs.existsSync(CSV_PATH) && !force) {
    console.log(`Dataset ja existe em ${CSV_PATH}. Use --force para baixar novamente.`);
    return;
  }

  console.log(`Baixando dataset do Kaggle: ${KAGGLE_DATASET_URL}`);
  const response = await fetch(KAGGLE_DATASET_URL, { redirect: "follow" });

  if (!response.ok || !response.body) {
    throw new Error(`Falha ao baixar dataset: HTTP ${response.status} ${response.statusText}`);
  }

  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(ZIP_PATH));
  console.log(`Arquivo ZIP salvo em ${ZIP_PATH}. Extraindo CSV...`);

  const zip = new AdmZip(ZIP_PATH);
  const csvEntry = zip.getEntries().find((entry) => entry.entryName.endsWith(".csv"));

  if (!csvEntry) {
    throw new Error("Nenhum arquivo CSV encontrado dentro do ZIP baixado.");
  }

  await fsp.writeFile(CSV_PATH, csvEntry.getData());
  await fsp.unlink(ZIP_PATH);
  console.log(`Dataset extraido com sucesso em ${CSV_PATH}`);
}

downloadDataset().catch((error) => {
  console.error("Erro no download:", error);
  process.exitCode = 1;
});
