// backend/src/db.js
// Pequeña capa para leer/escribir JSON en disco (fs-extra en CJS).
import fs from "fs-extra";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Carpeta "data" al lado del directorio raíz del backend
export const DATA_DIR = path.resolve(__dirname, "../..", "data");

export async function ensureDataDir() {
  await fs.ensureDir(DATA_DIR);
}

export async function readJSONFile(filePath, fallback) {
  try {
    const exists = await fs.pathExists(filePath);
    if (!exists) return fallback;
    return await fs.readJSON(filePath);
  } catch {
    return fallback;
  }
}

export async function writeJSONFile(filePath, data) {
  await fs.ensureFile(filePath);
  await fs.writeJSON(filePath, data, { spaces: 2 });
}
