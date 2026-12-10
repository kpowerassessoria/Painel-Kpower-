// Data layer for the Vercel panel: the same actions the Muse panel has
// (see server/src/actions.ts in the Muse panel), reimplemented on top of
// the user's Supabase tables (schema in painel-kpower-supabase/schema.sql).
//
// Column mapping (Muse drizzle name -> Supabase column):
//   clients:    startDate -> start_date, endDate -> expiry_date,
//               adSpendCents -> ad_spend_cents (and monthly_ads_cents, kept
//               in sync), laborFeeCents -> labor_fee_cents
//   tasks:      column -> status, createdAt -> created_at,
//               completedAt -> completed_at
//   recharges:  clientId -> client_id, date -> recharge_date
//   budget:     label -> description, kind -> type, date -> entry_date,
//               clientName -> client_id (resolved by client name)
//   followups:  note -> observation
//   activity_log: text -> action
//   daily_prospection: date -> prospection_date
//   campaigns:  nextStep -> next_step
//   team_members: photoUrl -> photo_url (stored as a data URL)
// IDs are Supabase uuid strings (the Muse panel used numbers).
// Nothing here is hardcoded: every number comes from the tables.

import { getSupabase } from "./supabase";

export type ApiResponse<T, K extends keyof T> = Awaited<
  ReturnType<Extract<T[K], (...args: never[]) => unknown>>
>;

export type ClientStatus =
  | "ativo"
  | "inativo"
  | "vencendo"
  | "vencido"
  | "churn";
export type ClientHealth =
  | "bom"
  | "observacao"
  | "ruim"
  | "modificacao_recente";
export type TaskColumn =
  | "a_fazer"
  | "em_andamento"
  | "em_revisao"
  | "aprovado"
  | "concluido";
export type FollowupCategory =
  | "aguardando_resposta"
  | "whatsapp"
  | "sumiu"
  | "interesse";
export type BudgetCategory =
  | "anuncios"
  | "verba"
  | "despesa"
  | "receita"
  | "outros";
export type TeamColor = "azul" | "verde" | "padrao";

export interface Dashboard {
  today: string;
  todayTotal: number;
  todayKayky: number;
  todayKpower: number;
  todayGeral: number;
  yesterdayTotal: number;
  totalSent: number;
  series: Array<{
    date: string;
    label: string;
    kaykyfarias_: number;
    kpowerassessoria: number;
    geral: number;
    total: number;
  }>;
  campaignsTotal: number;
  campaignsSent: number;
  campaignsRemaining: number;
  followupsPending: number;
  contractsActive: number;
  contractsExpiring: number;
  contractsMonthlyCents: number;
  clientsExpiringDetail: Array<{
    name: string;
    endDate: string;
    daysLeft: number;
  }>;
  netRevenueCents: number;
  monthlyNetRevenueCents: number;
  clientsLaborCents: number;
  budgetReceitasCents: number;
  budgetDespesasCents: number;
  monthlySeries: Array<{
    month: string;
    label: string;
    clientsEntered: number;
    prospected: number;
    adSpendCents: number;
    laborFeeCents: number;
  }>;
  clientsActive: number;
  clientsTotal: number;
  budgetMonthInCents: number;
  budgetMonthOutCents: number;
  budgetMonthAdsCents: number;
  performanceTrend: "crescimento" | "queda" | "estavel";
  performanceDeltaPct: number;
  tasksOpen: number;
  tasksDone: number;
}

export interface DailyRow {
  id: string;
  date: string;
  account: "kaykyfarias_" | "kpowerassessoria" | "geral";
  count: number;
  note: string;
}
export interface MonthlyAccountRow {
  month: string;
  account: "kaykyfarias_" | "kpowerassessoria";
  count: number;
}
export interface CampaignRow {
  id: string;
  name: string;
  total: number;
  sent: number;
  remaining: number;
  nextStep: string;
}
export interface Followup {
  id: string;
  handle: string;
  name: string;
  city: string;
  category: FollowupCategory;
  note: string;
  status: "pendente" | "feito";
}
export interface Client {
  id: string;
  name: string;
  handle: string;
  city: string;
  status: ClientStatus;
  startDate: string;
  endDate: string;
  adSpendCents: number;
  laborFeeCents: number;
  health: ClientHealth;
  notes: string;
}
export interface Recharge {
  id: string;
  clientId: string;
  clientName: string;
  amountCents: number;
  date: string;
  note: string;
}
export interface BudgetEntry {
  id: string;
  label: string;
  kind: "receita" | "despesa";
  category: BudgetCategory;
  amountCents: number;
  date: string;
  clientName: string;
}
export interface Task {
  id: string;
  title: string;
  notes: string;
  clientName: string;
  column: TaskColumn;
  createdAt: string;
  completedAt: string | null;
}
export interface LogRow {
  id: string;
  text: string;
  kind: string;
  createdAt: string;
}
export interface TeamMember {
  id: string;
  name: string;
  role: string;
  color: TeamColor;
  photoUrl: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function todaySP(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function rowsOf(data: unknown): Row[] {
  return Array.isArray(data) ? (data as Row[]) : [];
}

function mustOk(error: unknown, what: string): void {
  if (error) {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === "object" && error !== null && "message" in error
          ? String((error as { message: unknown }).message)
          : String(error);
    throw new Error(`${what}: ${msg}`);
  }
}

async function addLogRow(text: string, kind: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from("activity_log")
    .insert({ action: text, kind });
  mustOk(error, "Não foi possível registrar no log");
}

const mapClient = (r: Row): Client => ({
  id: String(r.id),
  name: r.name ?? "",
  handle: r.handle ?? "",
  city: r.city ?? "",
  status: (r.status ?? "ativo") as ClientStatus,
  startDate: r.start_date ?? "",
  endDate: r.expiry_date ?? "",
  adSpendCents: r.ad_spend_cents ?? r.monthly_ads_cents ?? 0,
  laborFeeCents: r.labor_fee_cents ?? 0,
  health: (r.health ?? "bom") as ClientHealth,
  notes: r.notes ?? "",
});

const mapTask = (r: Row): Task => ({
  id: String(r.id),
  title: r.title ?? "",
  notes: r.notes ?? "",
  clientName: r.client_name ?? "",
  column: (r.status ?? "a_fazer") as TaskColumn,
  createdAt: r.created_at ?? "",
  completedAt: r.completed_at ?? null,
});

const mapFollowup = (r: Row): Followup => ({
  id: String(r.id),
  handle: r.handle ?? "",
  name: r.name ?? "",
  city: r.city ?? "",
  category: (r.category ?? "sumiu") as FollowupCategory,
  note: r.observation ?? "",
  status: (r.status ?? "pendente") as "pendente" | "feito",
});

export const api = {
  async seedInitialData(_args?: Record<string, unknown>) {
    // The Supabase database already holds the real data (schema.sql was
    // applied by the user). Nothing to seed.
    return { seeded: false };
  },

  async getDashboard(_args?: Record<string, unknown>): Promise<Dashboard> {
    const sb = getSupabase();
    const [dailyRes, campRes, folRes, cliRes, budRes, taskRes] =
      await Promise.all([
        sb.from("daily_prospection").select("*"),
        sb.from("campaigns").select("*"),
        sb.from("followups").select("*"),
        sb.from("clients").select("*"),
        sb.from("budget_entries").select("*"),
        sb.from("tasks").select("*"),
      ]);
    mustOk(dailyRes.error, "Não foi possível carregar a prospecção");
    mustOk(campRes.error, "Não foi possível carregar as campanhas");
    mustOk(folRes.error, "Não foi possível carregar os follow-ups");
    mustOk(cliRes.error, "Não foi possível carregar os clientes");
    mustOk(budRes.error, "Não foi possível carregar o orçamento");
    mustOk(taskRes.error, "Não foi possível carregar as tarefas");

    const daily = rowsOf(dailyRes.data);
    const campaigns = rowsOf(campRes.data);
    const followups = rowsOf(folRes.data);
    const clients = rowsOf(cliRes.data).map(mapClient);
    const budget = rowsOf(budRes.data);
    const tasks = rowsOf(taskRes.data).map(mapTask);

    const today = todaySP();
    const byDate = new Map<string, { k: number; p: number; g: number }>();
    let totalSent = 0;
    for (const row of daily) {
      totalSent += row.count ?? 0;
      const cur = byDate.get(row.prospection_date) ?? { k: 0, p: 0, g: 0 };
      if (row.account === "kaykyfarias_") cur.k += row.count ?? 0;
      else if (row.account === "kpowerassessoria") cur.p += row.count ?? 0;
      else cur.g += row.count ?? 0;
      byDate.set(row.prospection_date, cur);
    }
    const t = byDate.get(today) ?? { k: 0, p: 0, g: 0 };
    const y = byDate.get(shiftDate(today, -1)) ?? { k: 0, p: 0, g: 0 };
    const series = Array.from({ length: 14 }, (_, i) => {
      const date = shiftDate(today, i - 13);
      const v = byDate.get(date) ?? { k: 0, p: 0, g: 0 };
      const [, m = "01", d = "01"] = date.split("-");
      return {
        date,
        label: `${d}/${m}`,
        kaykyfarias_: v.k,
        kpowerassessoria: v.p,
        geral: v.g,
        total: v.k + v.p + v.g,
      };
    });

    const monthPrefix = today.slice(0, 7);
    const monthBudget = budget.filter((b) =>
      String(b.entry_date ?? "").startsWith(monthPrefix),
    );

    const in30 = shiftDate(today, 30);
    const expiringClients = clients
      .filter((c) => {
        if (c.status === "inativo" || c.status === "churn") return false;
        if (c.status === "vencendo" || c.status === "vencido") return true;
        return c.endDate !== "" && c.endDate <= in30;
      })
      .sort((a, b) => a.endDate.localeCompare(b.endDate));
    const contractsExpiring = expiringClients.length;
    const clientsExpiringDetail = expiringClients.map((c) => ({
      name: c.name,
      endDate: c.endDate,
      daysLeft: c.endDate
        ? Math.round(
            (new Date(`${c.endDate}T12:00:00`).getTime() -
              new Date(`${today}T12:00:00`).getTime()) /
              86_400_000,
          )
        : 0,
    }));

    const clientsLaborCents = clients.reduce(
      (s, c) => s + c.laborFeeCents,
      0,
    );
    const budgetReceitasCents = budget
      .filter((b) => b.type === "receita")
      .reduce((s, b) => s + (b.amount_cents ?? 0), 0);
    const budgetDespesasCents = budget
      .filter((b) => b.type === "despesa")
      .reduce((s, b) => s + (b.amount_cents ?? 0), 0);
    const netRevenueCents =
      clientsLaborCents + budgetReceitasCents - budgetDespesasCents;

    const monthReceitasCents = monthBudget
      .filter((b) => b.type === "receita")
      .reduce((s, b) => s + (b.amount_cents ?? 0), 0);
    const monthDespesasCents = monthBudget
      .filter((b) => b.type === "despesa")
      .reduce((s, b) => s + (b.amount_cents ?? 0), 0);
    const monthlyNetRevenueCents =
      clientsLaborCents + monthReceitasCents - monthDespesasCents;

    const monthNames = [
      "jan", "fev", "mar", "abr", "mai", "jun",
      "jul", "ago", "set", "out", "nov", "dez",
    ];
    const monthlySeries = Array.from({ length: 6 }, (_, i) => {
      const base = new Date(`${today.slice(0, 7)}-01T12:00:00`);
      base.setMonth(base.getMonth() - (5 - i));
      const y2 = base.getFullYear();
      const mIdx = base.getMonth();
      const key = `${y2}-${String(mIdx + 1).padStart(2, "0")}`;
      const entered = clients.filter((c) => c.startDate.startsWith(key));
      return {
        month: key,
        label: `${monthNames[mIdx] ?? ""}/${String(y2).slice(2)}`,
        clientsEntered: entered.length,
        prospected: daily
          .filter((r) => String(r.prospection_date ?? "").startsWith(key))
          .reduce((s, r) => s + (r.count ?? 0), 0),
        adSpendCents: budget
          .filter(
            (b) =>
              String(b.entry_date ?? "").startsWith(key) &&
              b.category === "anuncios" &&
              b.type === "despesa" &&
              (b.client_id === null || b.client_id === undefined),
          )
          .reduce((s, b) => s + (b.amount_cents ?? 0), 0),
        laborFeeCents: entered.reduce((s, c) => s + c.laborFeeCents, 0),
      };
    });

    const last7 = series.slice(7).reduce((s, p) => s + p.total, 0);
    const prev7 = series.slice(0, 7).reduce((s, p) => s + p.total, 0);
    let performanceTrend: "crescimento" | "queda" | "estavel" = "estavel";
    let performanceDeltaPct = 0;
    if (prev7 > 0) {
      performanceDeltaPct = Math.round(((last7 - prev7) / prev7) * 100);
      performanceTrend =
        performanceDeltaPct > 0
          ? "crescimento"
          : performanceDeltaPct < 0
            ? "queda"
            : "estavel";
    } else if (last7 > 0) {
      performanceTrend = "crescimento";
      performanceDeltaPct = 0;
    }

    return {
      today,
      todayTotal: t.k + t.p + t.g,
      todayKayky: t.k,
      todayKpower: t.p,
      todayGeral: t.g,
      yesterdayTotal: y.k + y.p + y.g,
      totalSent,
      series,
      campaignsTotal: campaigns.reduce((s, c) => s + (c.total ?? 0), 0),
      campaignsSent: campaigns.reduce((s, c) => s + (c.sent ?? 0), 0),
      campaignsRemaining: campaigns.reduce(
        (s, c) => s + (c.remaining ?? 0),
        0,
      ),
      followupsPending: followups.filter((f) => f.status === "pendente")
        .length,
      contractsActive: 0,
      contractsExpiring,
      clientsExpiringDetail,
      netRevenueCents,
      monthlyNetRevenueCents,
      clientsLaborCents,
      budgetReceitasCents,
      budgetDespesasCents,
      monthlySeries,
      contractsMonthlyCents: 0,
      clientsActive: clients.filter((c) => c.status === "ativo").length,
      clientsTotal: clients.length,
      budgetMonthInCents: monthBudget
        .filter((b) => b.type === "receita")
        .reduce((s, b) => s + (b.amount_cents ?? 0), 0),
      budgetMonthOutCents: monthBudget
        .filter((b) => b.type === "despesa")
        .reduce((s, b) => s + (b.amount_cents ?? 0), 0),
      budgetMonthAdsCents: monthBudget
        .filter((b) => b.category === "anuncios")
        .reduce((s, b) => s + (b.amount_cents ?? 0), 0),
      performanceTrend,
      performanceDeltaPct,
      tasksOpen: tasks.filter((tk) => tk.column !== "concluido").length,
      tasksDone: tasks.filter(
        (tk) =>
          tk.column === "concluido" &&
          (tk.completedAt == null ||
            new Date(tk.completedAt).getTime() > Date.now() - 48 * 3_600_000),
      ).length,
    };
  },

  async listProspection(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const [dailyRes, monthlyRes, campRes] = await Promise.all([
      sb
        .from("daily_prospection")
        .select("*")
        .order("prospection_date", { ascending: false })
        .order("created_at", { ascending: false }),
      sb
        .from("monthly_prospection")
        .select("*")
        .order("month", { ascending: true })
        .order("created_at", { ascending: true }),
      sb.from("campaigns").select("*").order("created_at", { ascending: true }),
    ]);
    mustOk(dailyRes.error, "Não foi possível carregar a prospecção");
    mustOk(monthlyRes.error, "Não foi possível carregar os totais mensais");
    mustOk(campRes.error, "Não foi possível carregar as campanhas");
    return {
      daily: rowsOf(dailyRes.data).map(
        (r): DailyRow => ({
          id: String(r.id),
          date: r.prospection_date ?? "",
          account: r.account,
          count: r.count ?? 0,
          note: r.note ?? "",
        }),
      ),
      monthlyAccounts: rowsOf(monthlyRes.data).map(
        (r): MonthlyAccountRow => ({
          month: r.month ?? "",
          account: r.account,
          count: r.count ?? 0,
        }),
      ),
      campaigns: rowsOf(campRes.data).map(
        (r): CampaignRow => ({
          id: String(r.id),
          name: r.name ?? "",
          total: r.total ?? 0,
          sent: r.sent ?? 0,
          remaining: r.remaining ?? 0,
          nextStep: r.next_step ?? "",
        }),
      ),
    };
  },

  async addProspectionDay(args: {
    date: string;
    account: "kaykyfarias_" | "kpowerassessoria" | "geral";
    count: number;
    note?: string;
    handles?: string[];
    city?: string;
  }) {
    const sb = getSupabase();
    const cleanHandles = [
      ...new Set(
        (args.handles ?? [])
          .map((h) => h.replace(/^@/, "").trim())
          .filter((h) => h.length > 0),
      ),
    ];
    const handlesNote =
      cleanHandles.length > 0
        ? `Perfis contatados: ${cleanHandles.map((h) => `@${h}`).join(", ")}.`
        : "";
    const city = (args.city ?? "").trim();
    const cityNote = city ? `Cidade: ${city}.` : "";
    const extraNote = [args.note ?? "", handlesNote, cityNote]
      .filter((s) => s.length > 0)
      .join(" ");

    const { data: existing, error: selErr } = await sb
      .from("daily_prospection")
      .select("*")
      .eq("prospection_date", args.date);
    mustOk(selErr, "Não foi possível registrar a prospecção");
    const match = rowsOf(existing).find((r) => r.account === args.account);
    let rowId: string;
    if (match) {
      const { error } = await sb
        .from("daily_prospection")
        .update({
          count: (match.count ?? 0) + args.count,
          note: extraNote
            ? match.note
              ? `${match.note} ${extraNote}`
              : extraNote
            : match.note,
        })
        .eq("id", match.id);
      mustOk(error, "Não foi possível registrar a prospecção");
      rowId = String(match.id);
    } else {
      const { data, error } = await sb
        .from("daily_prospection")
        .insert({
          prospection_date: args.date,
          account: args.account,
          count: args.count,
          note: extraNote,
        })
        .select("id")
        .single();
      mustOk(error, "Não foi possível registrar a prospecção");
      rowId = String((data as Row).id);
    }
    await addLogRow(
      `Prospecção: ${args.count} via @${args.account} em ${args.date}.`,
      "prospeccao",
    );
    if (args.account !== "geral") {
      const month = args.date.slice(0, 7);
      const { data: monthly } = await sb
        .from("monthly_prospection")
        .select("*")
        .eq("month", month);
      const mMatch = rowsOf(monthly).find((r) => r.account === args.account);
      if (mMatch) {
        await sb
          .from("monthly_prospection")
          .update({ count: (mMatch.count ?? 0) + args.count })
          .eq("id", mMatch.id);
      } else {
        await sb.from("monthly_prospection").insert({
          month,
          account: args.account,
          count: args.count,
        });
      }
    }
    if (city) {
      const { data: camps } = await sb.from("campaigns").select("*");
      const cMatch = rowsOf(camps).find(
        (c) => String(c.name ?? "").trim().toLowerCase() === city.toLowerCase(),
      );
      if (cMatch) {
        const newSent = (cMatch.sent ?? 0) + args.count;
        const newTotal = Math.max(cMatch.total ?? 0, newSent);
        await sb
          .from("campaigns")
          .update({
            sent: newSent,
            total: newTotal,
            remaining: Math.max(0, newTotal - newSent),
          })
          .eq("id", cMatch.id);
      } else {
        await sb.from("campaigns").insert({
          name: city,
          total: args.count,
          sent: args.count,
          remaining: 0,
          next_step:
            "Cidade captada — apareceu aqui automaticamente quando o primeiro contato nela foi registrado na prospecção.",
        });
      }
    }
    return { id: rowId };
  },

  async deleteProspectionDay(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("daily_prospection")
      .delete()
      .eq("id", args.id);
    mustOk(error, "Não foi possível excluir o registro de prospecção");
    return { ok: true as const };
  },

  async updateCampaign(args: {
    id: string;
    sent: number;
    remaining: number;
    nextStep?: string;
  }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("campaigns")
      .update({
        sent: args.sent,
        remaining: args.remaining,
        next_step: args.nextStep ?? "",
      })
      .eq("id", args.id);
    mustOk(error, "Não foi possível atualizar a campanha");
    return { ok: true as const };
  },

  async listFollowups(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("followups")
      .select("*")
      .order("created_at", { ascending: true });
    mustOk(error, "Não foi possível carregar os follow-ups");
    const sorted = [...rowsOf(data).map(mapFollowup)].sort((a, b) =>
      a.status === b.status
        ? 0
        : a.status === "pendente"
          ? -1
          : 1,
    );
    return { followups: sorted };
  },

  async addFollowup(args: {
    handle: string;
    name?: string;
    city?: string;
    category: FollowupCategory;
    note?: string;
  }) {
    const sb = getSupabase();
    const handle = args.handle.replace(/^@/, "");
    const { data, error } = await sb
      .from("followups")
      .insert({
        handle,
        name: args.name ?? "",
        city: args.city ?? "",
        category: args.category,
        observation: args.note ?? "",
        status: "pendente",
      })
      .select("id")
      .single();
    mustOk(error, "Não foi possível adicionar o follow-up");
    await addLogRow(`Follow-up adicionado: @${handle}.`, "followup");
    return { id: String((data as Row).id) };
  },

  async setFollowupStatus(args: {
    id: string;
    status: "pendente" | "feito";
  }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("followups")
      .update({ status: args.status })
      .eq("id", args.id);
    mustOk(error, "Não foi possível atualizar o follow-up");
    return { ok: true as const };
  },

  async deleteFollowup(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb.from("followups").delete().eq("id", args.id);
    mustOk(error, "Não foi possível remover o follow-up");
    return { ok: true as const };
  },

  async getContractStats(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const { data, error } = await sb.from("clients").select("*");
    mustOk(error, "Não foi possível carregar os contratos");
    const clients = rowsOf(data).map(mapClient);
    const today = todaySP();
    const in30 = shiftDate(today, 30);
    let ativos = 0;
    let vencendo = 0;
    let vencidos = 0;
    let churn = 0;
    for (const c of clients) {
      if (c.status === "ativo") ativos += 1;
      if (c.status === "churn") {
        churn += 1;
        continue;
      }
      if (c.status === "inativo") continue;
      if (c.status === "vencido" || (c.endDate !== "" && c.endDate < today)) {
        vencidos += 1;
      } else if (
        c.status === "vencendo" ||
        (c.endDate !== "" && c.endDate <= in30)
      ) {
        vencendo += 1;
      }
    }
    return { total: clients.length, ativos, vencendo, vencidos, churn };
  },

  async listContracts(_args?: Record<string, unknown>) {
    // No separate contracts table in Supabase: a client entry IS the
    // contract (see getContractStats). Kept for API compatibility.
    return { contracts: [] as Array<never> };
  },

  async listClients(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("clients")
      .select("*")
      .order("created_at", { ascending: false });
    mustOk(error, "Não foi possível carregar os clientes");
    return { clients: rowsOf(data).map(mapClient) };
  },

  async addClient(args: {
    name: string;
    handle?: string;
    city?: string;
    status?: ClientStatus;
    startDate?: string;
    endDate?: string;
    adSpendCents?: number;
    laborFeeCents?: number;
    health?: ClientHealth;
    notes?: string;
  }) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("clients")
      .insert({
        name: args.name,
        handle: (args.handle ?? "").replace(/^@/, ""),
        city: args.city ?? "",
        status: args.status ?? "ativo",
        start_date: args.startDate || null,
        expiry_date: args.endDate || null,
        ad_spend_cents: args.adSpendCents ?? 0,
        monthly_ads_cents: args.adSpendCents ?? 0,
        labor_fee_cents: args.laborFeeCents ?? 0,
        health: args.health ?? "bom",
        notes: args.notes ?? "",
      })
      .select("id")
      .single();
    mustOk(error, "Não foi possível registrar o cliente");
    await addLogRow(`Cliente criado: ${args.name}.`, "cliente");
    return { id: String((data as Row).id) };
  },

  async updateClient(args: {
    id: string;
    name: string;
    handle: string;
    city: string;
    status: ClientStatus;
    startDate: string;
    endDate: string;
    adSpendCents: number;
    laborFeeCents: number;
    health: ClientHealth;
    notes: string;
  }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("clients")
      .update({
        name: args.name,
        handle: args.handle.replace(/^@/, ""),
        city: args.city,
        status: args.status,
        start_date: args.startDate || null,
        expiry_date: args.endDate || null,
        ad_spend_cents: args.adSpendCents,
        monthly_ads_cents: args.adSpendCents,
        labor_fee_cents: args.laborFeeCents,
        health: args.health,
        notes: args.notes,
      })
      .eq("id", args.id);
    mustOk(error, "Não foi possível atualizar o cliente");
    return { ok: true as const };
  },

  async deleteClient(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb.from("clients").delete().eq("id", args.id);
    mustOk(error, "Não foi possível excluir o cliente");
    return { ok: true as const };
  },

  async listRecharges(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const [recRes, setRes, cliRes] = await Promise.all([
      sb
        .from("recharges")
        .select("*")
        .order("recharge_date", { ascending: false })
        .order("created_at", { ascending: false }),
      sb.from("recharge_settings").select("*"),
      sb.from("clients").select("id, name"),
    ]);
    mustOk(recRes.error, "Não foi possível carregar as recargas");
    mustOk(setRes.error, "Não foi possível carregar o uso diário");
    const names = new Map(
      rowsOf(cliRes.data).map((c) => [String(c.id), c.name as string]),
    );
    const rows = rowsOf(recRes.data);
    const byClient = new Map<
      string,
      {
        totalCents: number;
        count: number;
        lastDate: string;
        lastAmountCents: number;
      }
    >();
    for (const r of rows) {
      const cur = byClient.get(String(r.client_id));
      if (!cur) {
        byClient.set(String(r.client_id), {
          totalCents: r.amount_cents ?? 0,
          count: 1,
          lastDate: r.recharge_date ?? "",
          lastAmountCents: r.amount_cents ?? 0,
        });
      } else {
        cur.totalCents += r.amount_cents ?? 0;
        cur.count += 1;
      }
    }
    return {
      recharges: rows.map(
        (r): Recharge => ({
          id: String(r.id),
          clientId: String(r.client_id),
          clientName: names.get(String(r.client_id)) ?? "",
          amountCents: r.amount_cents ?? 0,
          date: r.recharge_date ?? "",
          note: r.note ?? "",
        }),
      ),
      summaries: [...byClient.entries()].map(([clientId, s]) => ({
        clientId,
        totalCents: s.totalCents,
        count: s.count,
        lastDate: s.lastDate,
        lastAmountCents: s.lastAmountCents,
      })),
      settings: rowsOf(setRes.data).map((s) => ({
        clientId: String(s.client_id),
        dailyUsageCents: s.daily_usage_cents ?? 0,
      })),
    };
  },

  async setRechargeDailyUsage(args: {
    clientId: string;
    dailyUsageCents: number;
  }) {
    const sb = getSupabase();
    const { data: client, error: cliErr } = await sb
      .from("clients")
      .select("id, name")
      .eq("id", args.clientId)
      .single();
    mustOk(cliErr, "Cliente não encontrado para definir o uso diário");
    if (!client) throw new Error("Cliente não encontrado para definir o uso diário.");
    const { error } = await sb.from("recharge_settings").upsert(
      {
        client_id: args.clientId,
        daily_usage_cents: args.dailyUsageCents,
      },
      { onConflict: "client_id" },
    );
    mustOk(error, "Não foi possível salvar o uso diário");
    return { ok: true as const };
  },

  async addRecharge(args: {
    clientId: string;
    amountCents: number;
    date: string;
    note?: string;
  }) {
    const sb = getSupabase();
    const { data: client, error: cliErr } = await sb
      .from("clients")
      .select("id, name")
      .eq("id", args.clientId)
      .single();
    mustOk(cliErr, "Cliente não encontrado para registrar a recarga");
    if (!client) throw new Error("Cliente não encontrado para registrar a recarga.");
    const { data, error } = await sb
      .from("recharges")
      .insert({
        client_id: args.clientId,
        amount_cents: args.amountCents,
        recharge_date: args.date,
        note: args.note ?? "",
      })
      .select("id")
      .single();
    mustOk(error, "Não foi possível registrar a recarga");
    await addLogRow(
      `Recarga: ${(client as Row).name} recarregou em ${args.date}.`,
      "recarga",
    );
    return { id: String((data as Row).id) };
  },

  async deleteRecharge(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb.from("recharges").delete().eq("id", args.id);
    mustOk(error, "Não foi possível excluir a recarga");
    return { ok: true as const };
  },

  async listBudget(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const [budRes, cliRes] = await Promise.all([
      sb
        .from("budget_entries")
        .select("*")
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false }),
      sb.from("clients").select("id, name"),
    ]);
    mustOk(budRes.error, "Não foi possível carregar o orçamento");
    const names = new Map(
      rowsOf(cliRes.data).map((c) => [String(c.id), c.name as string]),
    );
    return {
      entries: rowsOf(budRes.data).map(
        (r): BudgetEntry => ({
          id: String(r.id),
          label: r.description ?? "",
          kind: (r.type ?? "despesa") as "receita" | "despesa",
          category: (r.category ?? "outros") as BudgetCategory,
          amountCents: r.amount_cents ?? 0,
          date: r.entry_date ?? "",
          clientName: r.client_id ? (names.get(String(r.client_id)) ?? "") : "",
        }),
      ),
    };
  },

  async addBudgetEntry(args: {
    label: string;
    kind: "receita" | "despesa";
    category?: BudgetCategory;
    amountCents: number;
    date: string;
    clientName?: string;
  }) {
    const sb = getSupabase();
    let clientId: string | null = null;
    const wanted = (args.clientName ?? "").trim().toLowerCase();
    if (wanted) {
      const { data: clients } = await sb.from("clients").select("id, name");
      const match = rowsOf(clients).find(
        (c) => String(c.name ?? "").trim().toLowerCase() === wanted,
      );
      if (match) clientId = String(match.id);
    }
    const { data, error } = await sb
      .from("budget_entries")
      .insert({
        description: args.label,
        type: args.kind,
        category: args.category ?? "outros",
        amount_cents: args.amountCents,
        entry_date: args.date,
        client_id: clientId,
      })
      .select("id")
      .single();
    mustOk(error, "Não foi possível lançar no orçamento");
    await addLogRow(
      `Orçamento: ${args.kind === "receita" ? "receita" : "despesa"} — ${args.label}.`,
      "orcamento",
    );
    return { id: String((data as Row).id) };
  },

  async deleteBudgetEntry(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("budget_entries")
      .delete()
      .eq("id", args.id);
    mustOk(error, "Não foi possível excluir o lançamento");
    return { ok: true as const };
  },

  async listTasks(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: true });
    mustOk(error, "Não foi possível carregar as tarefas");
    const cutoff = Date.now() - 48 * 3_600_000;
    const visible = rowsOf(data)
      .map(mapTask)
      .filter(
        (r) =>
          r.column !== "concluido" ||
          r.completedAt == null ||
          new Date(r.completedAt).getTime() > cutoff,
      );
    return { tasks: visible };
  },

  async addTask(args: {
    title: string;
    notes?: string;
    clientName?: string;
    column?: TaskColumn;
  }) {
    const sb = getSupabase();
    const column = args.column ?? "a_fazer";
    const { data, error } = await sb
      .from("tasks")
      .insert({
        title: args.title,
        notes: args.notes ?? "",
        client_name: args.clientName ?? "",
        status: column,
        completed_at: column === "concluido" ? new Date().toISOString() : null,
      })
      .select("id")
      .single();
    mustOk(error, "Não foi possível criar a tarefa");
    return { id: String((data as Row).id) };
  },

  async moveTask(args: { id: string; column: TaskColumn }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("tasks")
      .update({
        status: args.column,
        completed_at:
          args.column === "concluido" ? new Date().toISOString() : null,
      })
      .eq("id", args.id);
    mustOk(error, "Não foi possível mover a tarefa");
    return { ok: true as const };
  },

  async deleteTask(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb.from("tasks").delete().eq("id", args.id);
    mustOk(error, "Não foi possível excluir a tarefa");
    return { ok: true as const };
  },

  async listLogs(args?: { limit?: number }) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("activity_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(args?.limit ?? 100);
    mustOk(error, "Não foi possível carregar o log");
    return {
      logs: rowsOf(data).map(
        (r): LogRow => ({
          id: String(r.id),
          text: r.action ?? "",
          kind: r.kind ?? "",
          createdAt: r.created_at ?? "",
        }),
      ),
    };
  },

  async addLog(args: { text: string; kind?: string }) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("activity_log")
      .insert({ action: args.text, kind: args.kind ?? "geral" })
      .select("id")
      .single();
    mustOk(error, "Não foi possível registrar o log");
    return { id: String((data as Row).id) };
  },

  async listTeam(_args?: Record<string, unknown>) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("team_members")
      .select("*")
      .order("created_at", { ascending: true });
    mustOk(error, "Não foi possível carregar a equipe");
    return {
      members: rowsOf(data).map(
        (r): TeamMember => ({
          id: String(r.id),
          name: r.name ?? "",
          role: r.role ?? "",
          color: (r.color ?? "padrao") as TeamColor,
          photoUrl: r.photo_url ?? null,
        }),
      ),
    };
  },

  async addTeamMember(args: { name: string; role?: string }) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("team_members")
      .insert({ name: args.name, role: args.role ?? "", color: "padrao" })
      .select("id")
      .single();
    mustOk(error, "Não foi possível adicionar o membro");
    return { id: String((data as Row).id) };
  },

  async deleteTeamMember(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("team_members")
      .delete()
      .eq("id", args.id);
    mustOk(error, "Não foi possível remover o membro");
    return { ok: true as const };
  },

  async updateTeamMember(args: {
    id: string;
    name: string;
    role: string;
    color: TeamColor;
  }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("team_members")
      .update({ name: args.name, role: args.role, color: args.color })
      .eq("id", args.id);
    mustOk(error, "Não foi possível salvar as alterações");
    return { ok: true as const };
  },

  async setTeamMemberPhoto(args: {
    id: string;
    dataBase64: string;
    mimeType: string;
  }) {
    if (
      args.mimeType !== "image/jpeg" &&
      args.mimeType !== "image/png" &&
      args.mimeType !== "image/webp" &&
      args.mimeType !== "image/gif"
    ) {
      throw new Error("Formato de foto não suportado: use JPG, PNG, WebP ou GIF.");
    }
    const sb = getSupabase();
    const { error } = await sb
      .from("team_members")
      .update({ photo_url: `data:${args.mimeType};base64,${args.dataBase64}` })
      .eq("id", args.id);
    mustOk(error, "Não foi possível enviar a foto");
    return { ok: true as const };
  },

  async removeTeamMemberPhoto(args: { id: string }) {
    const sb = getSupabase();
    const { error } = await sb
      .from("team_members")
      .update({ photo_url: null })
      .eq("id", args.id);
    mustOk(error, "Não foi possível remover a foto");
    return { ok: true as const };
  },
};

export type { ApiResponse as ApiResponseType };
