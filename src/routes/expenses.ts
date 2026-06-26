import { Router, Request, Response } from "express";
import { pool } from "../db";
import { z } from "zod";

const router = Router();

const CATEGORIES = ["Food","Travel","Shopping","Bills","Education","Health","Entertainment","Other"] as const;

const CreateBody = z.object({
  title: z.string().min(1),
  amount: z.number().positive(),
  category: z.enum(CATEGORIES),
  notes: z.string().optional(),
  date: z.string().min(1),
});

const UpdateBody = CreateBody.partial();

function row(r: Record<string,unknown>) {
  return {
    id: String(r.id),
    title: r.title,
    amount: Number(r.amount),
    category: r.category,
    notes: r.notes ?? null,
    date: r.date instanceof Date ? r.date.toISOString() : String(r.date),
    createdAt: r.created_at instanceof Date ? (r.created_at as Date).toISOString() : String(r.created_at),
  };
}

// GET /api/expenses
router.get("/expenses", async (req: Request, res: Response): Promise<void> => {
  const { search, category, sortBy, order } = req.query as Record<string,string>;
  const conditions: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  if (category) { conditions.push(`category = $${idx++}`); values.push(category); }
  if (search) { conditions.push(`title ILIKE $${idx++}`); values.push(`%${search}%`); }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const sort = sortBy === "amount" ? "amount" : "date";
  const dir = order === "asc" ? "ASC" : "DESC";
  const { rows } = await pool.query(`SELECT * FROM expenses ${where} ORDER BY ${sort} ${dir}`, values);
  res.json(rows.map(row));
});

// GET /api/expenses/summary
router.get("/expenses/summary", async (_req: Request, res: Response): Promise<void> => {
  const startOfMonth = new Date(); startOfMonth.setDate(1); startOfMonth.setHours(0,0,0,0);
  const [all, monthly] = await Promise.all([
    pool.query("SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS count FROM expenses"),
    pool.query("SELECT COALESCE(SUM(amount),0) AS total FROM expenses WHERE date >= $1", [startOfMonth]),
  ]);
  const totalExpenses = Number(all.rows[0].total);
  const count = Number(all.rows[0].count);
  const monthlyTotal = Number(monthly.rows[0].total);
  const totalIncome = 50000;
  res.json({ totalExpenses, totalIncome, balance: totalIncome - totalExpenses, monthlyTotal, count });
});

// GET /api/expenses/by-category
router.get("/expenses/by-category", async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await pool.query(
    "SELECT category, SUM(amount) AS total, COUNT(*) AS count FROM expenses GROUP BY category ORDER BY total DESC"
  );
  res.json(rows.map(r => ({ category: r.category, total: Number(r.total), count: Number(r.count) })));
});

// GET /api/expenses/monthly
router.get("/expenses/monthly", async (_req: Request, res: Response): Promise<void> => {
  const { rows } = await pool.query(
    "SELECT TO_CHAR(date,'YYYY-MM') AS month, SUM(amount) AS total FROM expenses GROUP BY month ORDER BY month ASC"
  );
  res.json(rows.map(r => ({ month: r.month, total: Number(r.total) })));
});

// GET /api/expenses/:id
router.get("/expenses/:id", async (req: Request, res: Response): Promise<void> => {
  const { rows } = await pool.query("SELECT * FROM expenses WHERE id = $1", [Number(req.params.id)]);
  if (!rows[0]) { res.status(404).json({ error: "Not found" }); return; }
  res.json(row(rows[0]));
});

// POST /api/expenses
router.post("/expenses", async (req: Request, res: Response): Promise<void> => {
  const parsed = CreateBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { title, amount, category, notes, date } = parsed.data;
  const { rows } = await pool.query(
    "INSERT INTO expenses (title,amount,category,notes,date) VALUES ($1,$2,$3,$4,$5) RETURNING *",
    [title, amount, category, notes ?? null, new Date(date)]
  );
  res.status(201).json(row(rows[0]));
});

// PUT /api/expenses/:id
router.put("/expenses/:id", async (req: Request, res: Response): Promise<void> => {
  const parsed = UpdateBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  const d = parsed.data;
  if (d.title !== undefined) { fields.push(`title=$${idx++}`); values.push(d.title); }
  if (d.amount !== undefined) { fields.push(`amount=$${idx++}`); values.push(d.amount); }
  if (d.category !== undefined) { fields.push(`category=$${idx++}`); values.push(d.category); }
  if (d.notes !== undefined) { fields.push(`notes=$${idx++}`); values.push(d.notes); }
  if (d.date !== undefined) { fields.push(`date=$${idx++}`); values.push(new Date(d.date)); }
  if (!fields.length) { res.status(400).json({ error: "No fields" }); return; }
  values.push(Number(req.params.id));
  const { rows } = await pool.query(
    `UPDATE expenses SET ${fields.join(",")} WHERE id=$${idx} RETURNING *`, values
  );
  if (!rows[0]) { res.status(404).json({ error: "Not found" }); return; }
  res.json(row(rows[0]));
});

// DELETE /api/expenses/:id
router.delete("/expenses/:id", async (req: Request, res: Response): Promise<void> => {
  const { rows } = await pool.query("DELETE FROM expenses WHERE id=$1 RETURNING *", [Number(req.params.id)]);
  if (!rows[0]) { res.status(404).json({ error: "Not found" }); return; }
  res.json({ success: true });
});

export default router;
