import dotenv from "dotenv";
dotenv.config();
import app from "./app";
import { createTable } from "./db";

const port = Number(process.env.PORT) || 5000;

createTable().then(() => {
  app.listen(port, () => console.log(`Server running on http://localhost:${port}`));
}).catch(err => { console.error("DB init failed:", err); process.exit(1); });
