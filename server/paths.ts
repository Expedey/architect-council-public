import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const COUNCIL_DIR = path.join(ROOT, "council");
export const DATA_DIR = process.env.COUNCIL_DATA_DIR || path.join(ROOT, "data");
export const RUNS_DIR = path.join(DATA_DIR, "runs");
export const DIST_DIR = path.join(ROOT, "dist");
export const PORT = Number(process.env.PORT || 4317);
export const HOST = "127.0.0.1";
