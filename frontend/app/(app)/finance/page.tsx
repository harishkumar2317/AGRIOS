"use client";

import * as React from "react";
import { Plus, Trash2, Wallet, Download, TrendingUp, TrendingDown, IndianRupee } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, Line, ComposedChart } from "recharts";
import { financeApi, reportExportUrl } from "@/lib/api";
import type { Expense, FinanceSummary, HarvestRecord, SalesRecord } from "@/lib/types";
import { useFarm } from "@/lib/farm-context";
import { useApi, useMutation } from "@/hooks/use-api";
import { useLabels } from "@/lib/use-labels";
import { useToast } from "@/components/ui/toast";
import { formatCurrency, formatDate, todayISO } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { LoadingState, ErrorState, EmptyState } from "@/components/data-states";

const PIE_COLORS = ["#166534", "#22c55e", "#84cc16", "#f59e0b", "#0ea5e9", "#8b5cf6", "#ef4444", "#64748b"];

const expenseSchema = z.object({
  category: z.string().min(1, "Category required"),
  amount: z.coerce.number().positive("Amount must be > 0"),
  expense_date: z.string().min(1, "Date required"),
  description: z.string().optional(),
  crop_id: z.string().optional(),
});
const incomeSchema = z.object({
  commodity: z.string().min(2, "Commodity required"),
  quantity: z.coerce.number().positive("Quantity must be > 0"),
  unit: z.string().min(1),
  price_per_unit: z.coerce.number().positive("Price must be > 0"),
  sale_date: z.string().min(1, "Date required"),
  market: z.string().optional(),
  buyer: z.string().optional(),
  notes: z.string().optional(),
});

type ExpenseForm = z.input<typeof expenseSchema>;
type IncomeForm = z.input<typeof incomeSchema>;

export default function FinancePage() {
  const { selectedFarmId, selectedFarm } = useFarm();
  const toast = useToast();
  const L = useLabels({
    en: { title: "Farm Finance", sub: "Track expenses, income, and profit. Data is stored in the database.", addExpense: "Add expense", addIncome: "Add income", exportCsv: "Export CSV", exportPdf: "Export PDF", totalExpenses: "Total expenses", totalIncome: "Total income", netProfit: "Net profit", records: "records", expenses: "Expenses", income: "Income", harvests: "Harvests", noData: "No records yet.", month: "Monthly cash flow", byCategory: "Expense by category" },
    ta: { title: "பண்ணை நிதி", sub: "செலவு, வருமானம், லாபம் கண்காணிப்பு.", addExpense: "செலவு சேர்", addIncome: "வருமானம் சேர்", exportCsv: "CSV ஏற்றுமதி", exportPdf: "PDF ஏற்றுமதி", totalExpenses: "மொத்த செலவு", totalIncome: "மொத்த வருமானம்", netProfit: "நிகர லாபம்", records: "பதிவுகள்", expenses: "செலவுகள்", income: "வருமானம்", harvests: "அறுவடைகள்", noData: "பதிவுகள் இல்லை.", month: "மாதாந்திர பணப்போக்கு", byCategory: "வகை வாரியாக செலவு" },
  });

  const [tab, setTab] = React.useState("expenses");
  const [expOpen, setExpOpen] = React.useState(false);
  const [incOpen, setIncOpen] = React.useState(false);
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");

  const summary = useApi<FinanceSummary>(() => financeApi.summary({ farm_id: selectedFarmId ?? undefined, from: from || undefined, to: to || undefined }), [selectedFarmId, from, to]);
  const expenses = useApi<Expense[]>(() => financeApi.expenses({ farm_id: selectedFarmId ?? undefined }), [selectedFarmId]);
  const income = useApi<SalesRecord[]>(() => financeApi.income({ farm_id: selectedFarmId ?? undefined }), [selectedFarmId]);
  const harvests = useApi<HarvestRecord[]>(() => financeApi.harvests({ farm_id: selectedFarmId ?? undefined }), [selectedFarmId]);

  const expForm = useForm<ExpenseForm>({ resolver: zodResolver(expenseSchema), defaultValues: { category: "seeds", amount: 0, expense_date: todayISO(), description: "" } });
  const incForm = useForm<IncomeForm>({ resolver: zodResolver(incomeSchema), defaultValues: { commodity: "", quantity: 0, unit: "kg", price_per_unit: 0, sale_date: todayISO(), market: "", buyer: "", notes: "" } });

  const saveExpense = useMutation(async (v: ExpenseForm) => {
    await financeApi.addExpense({ ...v, amount: Number(v.amount), expense_date: v.expense_date, farm_id: selectedFarmId ?? undefined, category: v.category as any });
  });
  const saveIncome = useMutation(async (v: IncomeForm) => {
    await financeApi.addIncome({ ...v, quantity: Number(v.quantity), price_per_unit: Number(v.price_per_unit), farm_id: selectedFarmId ?? undefined });
  });

  async function submitExpense(v: ExpenseForm) {
    try { await saveExpense.run(v); toast.success("Expense saved"); setExpOpen(false); expForm.reset({ category: "seeds", amount: 0, expense_date: todayISO(), description: "" }); summary.reload(); expenses.reload(); }
    catch (e: unknown) { toast.error(e instanceof Error ? e.message : "Failed to save expense"); }
  }
  async function submitIncome(v: IncomeForm) {
    try { await saveIncome.run(v); toast.success("Income saved"); setIncOpen(false); incForm.reset({ commodity: "", quantity: 0, unit: "kg", price_per_unit: 0, sale_date: todayISO(), market: "", buyer: "", notes: "" }); summary.reload(); income.reload(); }
    catch (e: unknown) { toast.error(e instanceof Error ? e.message : "Failed to save income"); }
  }
  async function delExpense(id: number) {
    if (!confirm("Delete this expense?")) return;
    try { await financeApi.removeExpense(id); toast.success("Deleted"); summary.reload(); expenses.reload(); } catch (e: unknown) { toast.error(e instanceof Error ? e.message : "Delete failed"); }
  }
  async function delIncome(id: number) {
    if (!confirm("Delete this income record?")) return;
    try { await financeApi.removeIncome(id); toast.success("Deleted"); summary.reload(); income.reload(); } catch (e: unknown) { toast.error(e instanceof Error ? e.message : "Delete failed"); }
  }

  const s = summary.data;
  const profit = s?.net_profit ?? 0;
  const exportCsv = reportExportUrl("finance", "csv", selectedFarmId ?? undefined);
  const exportPdf = reportExportUrl("finance", "pdf", selectedFarmId ?? undefined);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Wallet className="size-6 text-primary" />{L.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L.sub}{selectedFarm ? ` — ${selectedFarm.name}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={exportCsv} className="inline-flex"><Button variant="outline"><Download className="size-4" />{L.exportCsv}</Button></a>
          <a href={exportPdf} className="inline-flex"><Button variant="outline"><Download className="size-4" />{L.exportPdf}</Button></a>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs font-medium text-muted-foreground flex items-center gap-1"><TrendingDown className="size-3.5 text-destructive" />{L.totalExpenses}</p><p className="mt-1 text-2xl font-bold">{formatCurrency(s?.total_expenses ?? 0)}</p><p className="text-xs text-muted-foreground">{s?.expense_count ?? 0} {L.records}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium text-muted-foreground flex items-center gap-1"><TrendingUp className="size-3.5 text-success" />{L.totalIncome}</p><p className="mt-1 text-2xl font-bold">{formatCurrency(s?.total_income ?? 0)}</p><p className="text-xs text-muted-foreground">{s?.income_count ?? 0} {L.records}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-medium text-muted-foreground flex items-center gap-1"><IndianRupee className="size-3.5" />{L.netProfit}</p><p className={`mt-1 text-2xl font-bold ${profit >= 0 ? "text-success" : "text-destructive"}`}>{formatCurrency(profit)}</p><p className="text-xs text-muted-foreground">{profit >= 0 ? "Profit" : "Loss"}</p></CardContent></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">{L.month}</CardTitle><CardDescription>Income vs expenses by month (server-calculated).</CardDescription></CardHeader>
          <CardContent className="h-72">
            {s?.monthly?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={s.monthly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: any) => formatCurrency(Number(v ?? 0))} />
                  <Legend />
                  <Bar dataKey="expenses" fill="#ef4444" radius={[4,4,0,0]} name="Expenses" />
                  <Bar dataKey="income" fill="#22c55e" radius={[4,4,0,0]} name="Income" />
                  <Line type="monotone" dataKey="profit" stroke="#166534" strokeWidth={2} name="Profit" />
                </ComposedChart>
              </ResponsiveContainer>
            ) : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No monthly data yet.</div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">{L.byCategory}</CardTitle></CardHeader>
          <CardContent className="h-72">
            {s?.expense_by_category?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={s.expense_by_category} dataKey="amount" nameKey="category" outerRadius={90} label={(e: any) => e.category}>
                    {s.expense_by_category.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: any) => formatCurrency(Number(v ?? 0))} />
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No expense categories yet.</div>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div><CardTitle className="text-base">Records</CardTitle><CardDescription>Manage expenses, income and harvests.</CardDescription></div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setExpOpen(true)}><Plus className="size-4" />{L.addExpense}</Button>
            <Button size="sm" variant="secondary" onClick={() => setIncOpen(true)}><Plus className="size-4" />{L.addIncome}</Button>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="expenses">{L.expenses}</TabsTrigger>
              <TabsTrigger value="income">{L.income}</TabsTrigger>
              <TabsTrigger value="harvests">{L.harvests}</TabsTrigger>
            </TabsList>
            <TabsContent value="expenses">
              {expenses.loading ? <LoadingState rows={4} /> : !expenses.data?.length ? <EmptyState title={L.noData} /> : (
                <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead><TableHead></TableHead></TableRow></TableHeader>
                  <TableBody>{expenses.data.map((e) => (<TableRow key={e.id}><TableCell>{formatDate(e.expense_date)}</TableCell><TableCell><Badge variant="outline">{e.category}</Badge></TableCell><TableCell className="text-muted-foreground">{e.description || "—"}</TableCell><TableCell className="text-right font-medium">{formatCurrency(e.amount)}</TableCell><TableCell className="text-right"><Button variant="ghost" size="icon-sm" onClick={() => delExpense(e.id)}><Trash2 className="size-4 text-destructive" /></Button></TableCell></TableRow>))}</TableBody>
                </Table>
              )}
            </TabsContent>
            <TabsContent value="income">
              {income.loading ? <LoadingState rows={4} /> : !income.data?.length ? <EmptyState title={L.noData} /> : (
                <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Commodity</TableHead><TableHead>Qty</TableHead><TableHead>Price/unit</TableHead><TableHead className="text-right">Total</TableHead><TableHead></TableHead></TableRow></TableHeader>
                  <TableBody>{income.data.map((r) => (<TableRow key={r.id}><TableCell>{formatDate(r.sale_date)}</TableCell><TableCell>{r.commodity}</TableCell><TableCell>{r.quantity} {r.unit}</TableCell><TableCell>{formatCurrency(r.price_per_unit)}</TableCell><TableCell className="text-right font-medium">{formatCurrency(r.total_amount)}</TableCell><TableCell className="text-right"><Button variant="ghost" size="icon-sm" onClick={() => delIncome(r.id)}><Trash2 className="size-4 text-destructive" /></Button></TableCell></TableRow>))}</TableBody>
                </Table>
              )}
            </TabsContent>
            <TabsContent value="harvests">
              {harvests.loading ? <LoadingState rows={4} /> : !harvests.data?.length ? <EmptyState title={L.noData} /> : (
                <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Commodity</TableHead><TableHead>Quantity</TableHead><TableHead>Notes</TableHead></TableRow></TableHeader>
                  <TableBody>{harvests.data.map((h) => (<TableRow key={h.id}><TableCell>{formatDate(h.harvest_date)}</TableCell><TableCell>{(h as any).commodity || (h as any).crop_name || "—"}</TableCell><TableCell>{h.quantity} {h.unit}</TableCell><TableCell className="text-muted-foreground">{h.notes || "—"}</TableCell></TableRow>))}</TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Dialog open={expOpen} onOpenChange={setExpOpen} title="Add expense" description="Saved to the database.">
        <form onSubmit={expForm.handleSubmit(submitExpense)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label required>Category</Label><Select value={expForm.watch("category")} onChange={(e)=>expForm.setValue("category", e.target.value)} options={["seeds","fertilizer","labour","irrigation","pesticide","equipment","transport","other"].map(v=>({value:v,label:v}))} /></div>
            <div className="space-y-1.5"><Label required>Amount (₹)</Label><Input type="number" step="0.01" {...expForm.register("amount")} /><p className="text-xs text-destructive">{expForm.formState.errors.amount?.message}</p></div>
            <div className="space-y-1.5"><Label required>Date</Label><Input type="date" {...expForm.register("expense_date")} /></div>
            <div className="space-y-1.5"><Label>Description</Label><Input {...expForm.register("description")} placeholder="Optional" /></div>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={()=>setExpOpen(false)}>Cancel</Button><Button type="submit" disabled={saveExpense.pending}>{saveExpense.pending?"Saving...":"Save expense"}</Button></DialogFooter>
        </form>
      </Dialog>

      <Dialog open={incOpen} onOpenChange={setIncOpen} title="Add income / sale" description="Saved to the database.">
        <form onSubmit={incForm.handleSubmit(submitIncome)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label required>Commodity</Label><Input {...incForm.register("commodity")} placeholder="e.g. Tomato" /><p className="text-xs text-destructive">{incForm.formState.errors.commodity?.message}</p></div>
            <div className="space-y-1.5"><Label required>Quantity</Label><Input type="number" step="0.01" {...incForm.register("quantity")} /></div>
            <div className="space-y-1.5"><Label required>Unit</Label><Input {...incForm.register("unit")} placeholder="kg" /></div>
            <div className="space-y-1.5"><Label required>Price per unit (₹)</Label><Input type="number" step="0.01" {...incForm.register("price_per_unit")} /></div>
            <div className="space-y-1.5"><Label required>Sale date</Label><Input type="date" {...incForm.register("sale_date")} /></div>
            <div className="space-y-1.5"><Label>Market / buyer</Label><Input {...incForm.register("market")} placeholder="Optional" /></div>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={()=>setIncOpen(false)}>Cancel</Button><Button type="submit" disabled={saveIncome.pending}>{saveIncome.pending?"Saving...":"Save income"}</Button></DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
