import { Router } from "express";
import expensesRouter from "./expenses";

const router = Router();
router.get("/healthz", (_req, res) => res.json({ status: "ok" }));
router.use(expensesRouter);
export default router;
