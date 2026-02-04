import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import prisma from "./db.js";

const app = express();
const port = process.env.PORT || 8080;

app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(morgan("dev"));

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: "connected" });
  } catch (error) {
    res.status(500).json({ ok: false, error: error?.message || "DB error" });
  }
});

app.listen(port, () => {
  console.log(`API Workbench server running on :${port}`);
});
