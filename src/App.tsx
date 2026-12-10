import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Bar,
BarChart,
CartesianGrid,
Cell,
ComposedChart,
LabelList,
Line,
ResponsiveContainer,
Tooltip,
XAxis,
YAxis,
} from "recharts";
import {
Briefcase,
Camera,
Banknote,
Check,
ClipboardList,
FileText,
Inbox,
KanbanSquare,
LayoutDashboard,
Pencil,
Plus,
ScrollText,
Trash2,
Users,
Wallet,
Zap,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { fileToBase64 } from "./fileToBase64";
import { signOut } from "./Auth";
import kpowerLogo from "./assets/kpower-logo.png";

// Field props for the forms (the Muse panel generated these from the
// server action definitions; here they are plain name attributes).
const FIELDS = {
  addFollowup: {
    handle: { name: "handle", required: true },
    name: { name: "name" },
    note: { name: "note" },
  },
  addClient: {
    name: { name: "name", required: true },
    handle: { name: "handle" },
    city: { name: "city" },
    notes: { name: "notes" },
  },
  addRecharge: { note: { name: "note" } },
  addBudgetEntry: {
    label: { name: "label", required: true },
    clientName: { name: "clientName" },
  },
  addTask: {
    title: { name: "title", required: true },
    notes: { name: "notes" },
  },
  addLog: { text: { name: "text", required: true } },
  addTeamMember: {
    name: { name: "name", required: true },
    role: { name: "role" },
  },
  updateTeamMember: {
    name: { name: "name", required: true },
    role: { name: "role" },
  },
} as const;

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type DailyRow = ApiResponse<typeof api, "listProspection">["daily"][number];
type Followup = ApiResponse<typeof api, "listFollowups">["followups"][number];
type Client = ApiResponse<typeof api, "listClients">["clients"][number];
type Recharge = ApiResponse<typeof api, "listRecharges">["recharges"][number];
type BudgetEntry = ApiResponse<typeof api, "listBudget">["entries"][number];
type Task = ApiResponse<typeof api, "listTasks">["tasks"][number];
type TeamMember = ApiResponse<typeof api, "listTeam">["members"][number];
type TeamColor = TeamMember["color"];

type Section =
  | "dashboard"
  | "prospeccao"
  | "entrada"
  | "contratos"
  | "clientes"
  | "recarga"
  | "orcamento"
  | "kanban"
  | "logs"
  | "equipe";

const NAV: { id: Section; label: string; icon: ReactNode; group: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} />, group: "Visão geral" },
  { id: "prospeccao", label: "Prospecção", icon: <Zap size={18} />, group: "Comercial" },
  { id: "entrada", label: "Entrada de Cliente", icon: <Inbox size={18} />, group: "Comercial" },
  { id: "contratos", label: "Contratos", icon: <FileText size={18} />, group: "Comercial" },
  { id: "orcamento", label: "Orçamento", icon: <Wallet size={18} />, group: "Comercial" },
  { id: "clientes", label: "Clientes", icon: <Briefcase size={18} />, group: "Operação" },
  { id: "recarga", label: "Recarga", icon: <Banknote size={18} />, group: "Operação" },
  { id: "kanban", label: "Kanban", icon: <KanbanSquare size={18} />, group: "Operação" },
  { id: "logs", label: "Logs", icon: <ScrollText size={18} />, group: "Sistema" },
  { id: "equipe", label: "Equipe", icon: <Users size={18} />, group: "Sistema" },
];

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function fmtDate(iso: string): string {
  if (!iso) return "—";
  const [y = "", m = "", d = ""] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function daysUntil(iso: string): number | null {
  if (!iso) return null;
  const target = new Date(`${iso}T12:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function todayInputValue(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function Stat({
  label,
  value,
  sub,
  accent,
  toneClass,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
  /** When set, both the label and the number use this colour class. */
  toneClass?: string;
}) {
  return (
    <div className="card-glow card-lift rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <p
        className={`text-xs font-semibold uppercase tracking-wider ${
          toneClass ?? "text-[var(--dim)]"
        }`}
      >
        {label}
      </p>
      <p
        className={`font-display mt-1 text-3xl font-extrabold tabular-nums ${
          toneClass ?? (accent ? "text-[var(--accent)]" : "text-[var(--text)]")
        }`}
      >
        {value}
      </p>
      {sub ? <p className="mt-1 text-sm text-[var(--dim)]">{sub}</p> : null}
    </div>
  );
}

function Panel({
  title,
  children,
  action,
  titleClassName,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  /** Colour class applied only to the panel title. */
  titleClassName?: string;
}) {
  return (
    <section className="card-glow card-lift rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          className={`font-display text-lg font-bold ${
            titleClassName ?? "text-[var(--text)]"
          }`}
        >
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-[var(--border)] px-4 py-6 text-center text-sm text-[var(--dim)]">
      {children}
    </p>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm font-medium text-[var(--bad)]">
      {message}
    </p>
  );
}

const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50";
const btnGhost =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-semibold text-[var(--text)] disabled:opacity-50";
const btnIcon =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--dim)]";

/* Atualização automática: todos os números do painel (clientes ativos,
   contratos vencendo, faturamento líquido, tarefas pendentes, Growth
   Rate, prospecção — hoje, por conta, histórico por dia — e follow-up)
   são recalculados no servidor a partir das linhas gravadas a cada
   leitura. Para eles refletirem na tela sem recarregar, toda query
   refaz a busca a cada 30s, ao voltar o foco/visibilidade e ao
   reconectar. Assim, quando uma atividade é registrada (ex.: um
   contato de prospecção via addProspectionDay, uma entrada de
   cliente, uma tarefa movida, um follow-up), o painel aberto mostra
   o número novo sozinho — inclusive na virada do dia, quando
   "hoje", contratos vencendo e o mês do Growth Rate mudam. */
const AUTO_REFETCH_MS = 30_000;
const autoRefresh = {
  refetchInterval: AUTO_REFETCH_MS,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
} as const;

export function App() {
  const [section, setSection] = useState<Section>("dashboard");
  const queryClient = useQueryClient();

  const seed = useMutation({
    mutationFn: () => api.seedInitialData({}),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  useEffect(() => {
    seed.mutate();
    // Seed exactly once on first load; the action itself is idempotent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rede de segurança da atualização automática: além do
  // refetchInterval de cada query, invalida tudo a cada 30s e sempre
  // que a aba volta a ficar visível/em foco — é o que faz os números
  // virarem sozinhos na virada do dia (meia-noite em
  // America/Sao_Paulo) mesmo com o painel aberto a noite toda.
  useEffect(() => {
    const refreshAll = () => {
      void queryClient.invalidateQueries();
    };
    const id = window.setInterval(refreshAll, AUTO_REFETCH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshAll);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshAll);
    };
  }, [queryClient]);

  const active = NAV.find((n) => n.id === section);

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--text)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col md:flex-row">
        {/* Sidebar — desktop */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-[var(--border)] px-3 pb-6 pt-safe md:flex">
          <div className="flex items-center gap-2 px-2 pb-5 pt-4">
            <img
              src={kpowerLogo}
              alt="KPower"
              className="logo-lift h-9 w-9 shrink-0 rounded-full object-cover"
            />
            <div>
              <p className="font-display text-base font-extrabold leading-tight">
                KPOWER
              </p>
              <p className="text-xs leading-tight text-[var(--dim)]">
                Painel Operacional
              </p>
            </div>
          </div>
          <nav aria-label="Seções do painel" className="flex flex-col gap-4">
            {["Visão geral", "Comercial", "Operação", "Sistema"].map((group) => (
              <div key={group}>
                <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-widest text-[var(--accent)]">
                  {group}
                </p>
                <div className="flex flex-col gap-0.5">
                  {NAV.filter((n) => n.group === group).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setSection(n.id)}
                      aria-current={section === n.id ? "page" : undefined}
                      className={`nav-tab flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-semibold ${
                        section === n.id
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "text-[var(--dim)] hover:text-[var(--text)]"
                      }`}
                    >
                      <span className="nav-tab-icon">{n.icon}</span>
                      {n.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className="mt-auto pt-4">
            <button
              type="button"
              onClick={() => void signOut().then(() => window.location.reload())}
              className="nav-tab flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-semibold text-[var(--dim)] hover:text-[var(--text)]"
            >
              Sair
            </button>
          </div>
        </aside>

        {/* Mobile top bar + section picker */}
        <div className="pt-safe md:hidden">
          <div className="flex items-center gap-2 px-4 pb-2 pt-3">
            <img
              src={kpowerLogo}
              alt="KPower"
              className="logo-lift h-8 w-8 shrink-0 rounded-full object-cover"
            />
            <p className="font-display text-base font-extrabold">KPOWER</p>
            <span className="text-sm text-[var(--dim)]">Painel Operacional</span>
          </div>
          <div className="px-4 pb-3">
            <label htmlFor="section-picker">Seção</label>
            <select
              id="section-picker"
              value={section}
              onChange={(e) => setSection(e.target.value as Section)}
            >
              {NAV.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <main className="min-w-0 flex-1 px-4 pb-10 pt-2 md:px-6 md:pt-6">
          <h1 className="sr-only">{active?.label ?? "Painel"}</h1>
          {section === "dashboard" && <DashboardView />}
          {section === "prospeccao" && <ProspeccaoView />}
          {section === "entrada" && <EntradaView />}
          {section === "contratos" && <ContratosView />}
          {section === "clientes" && <ClientesView />}
          {section === "recarga" && <RecargaView />}
          {section === "orcamento" && <OrcamentoView />}
          {section === "kanban" && <KanbanView />}
          {section === "logs" && <LogsView />}
          {section === "equipe" && <EquipeView />}
        </main>
      </div>
    </div>
  );
}

/* Tooltip do Growth Rate: ao passar o mouse (ou tocar) num mês, mostra
   as quantidades reais daquele mês — clientes que entraram (inteiro),
   prospectados (inteiro) e investimentos em anúncios (em R$). */
function GrowthTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: { clientsEntered: number; prospected: number; adSpendCents: number };
  }>;
  label?: string;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="min-w-44 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm shadow-xl">
      <p className="font-display font-bold text-[var(--text)]">{label}</p>
      <p className="mt-1.5 flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-[var(--dim)]">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--info)]" />
          Clientes que entraram
        </span>
        <strong className="tabular-nums text-[var(--text)]">{point.clientsEntered}</strong>
      </p>
      <p className="mt-1 flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-[var(--dim)]">
          <span className="inline-block h-2 w-2 rounded-full bg-[#f5f5f4]" />
          Prospectados
        </span>
        <strong className="tabular-nums text-[var(--text)]">{point.prospected}</strong>
      </p>
      <p className="mt-1 flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-[var(--dim)]">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--good)]" />
          Investimentos em anúncios da KPower
        </span>
        <strong className="tabular-nums text-[var(--text)]">
          {brl.format(point.adSpendCents / 100)}
        </strong>
      </p>
    </div>
  );
}

/* ------------------------------- Dashboard ------------------------------ */
/* Exclusive layout: clientes ativos, contratos vencendo (derivados da
   entrada de cliente), faturamento líquido, tarefas pendentes e o
   desempenho mês a mês (entradas, prospecção e investimento). */

function DashboardView() {
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: () => api.getDashboard({}), ...autoRefresh });
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api.listTasks({}), ...autoRefresh });
  const queryClient = useQueryClient();
  const moveTask = useMutation({
    mutationFn: (args: { id: string; column: "concluido" | "a_fazer" }) =>
      api.moveTask(args),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  if (dash.isPending) return <p className="py-10 text-[var(--dim)]">Carregando…</p>;
  if (dash.error)
    return (
      <p className="py-10 text-[var(--bad)]">
        Não foi possível carregar o dashboard. Tente recarregar a página.
      </p>
    );
  const d: Dashboard = dash.data;
  const openTasks = (tasks.data?.tasks ?? []).filter((t) => t.column !== "concluido");
  const chartData = d.monthlySeries;
  // Enquanto o investimento for R$ 0,00 em todos os meses, o eixo da
  // direita fica oculto: mostrá-lo faria o gráfico inventar uma escala
  // de centavos (R$ 0,01, R$ 0,02…) que não existe nos dados. A linha
  // continua no zero e o tooltip mostra o valor real do mês.
  const hasInvestment = chartData.some((m) => m.adSpendCents > 0);
  const currentMonth = d.monthlySeries[d.monthlySeries.length - 1];
  const previousMonth = d.monthlySeries[d.monthlySeries.length - 2];
  // Queda/alavancagem a partir das quantidades reais: a entrada de
  // cliente é o que move a KPower, então ela decide primeiro; os
  // prospectados desempatam. Novembro teve 1 cliente e 669
  // prospectados; dezembro, por enquanto, nenhum cliente e 586
  // prospectados (01–09/12) — queda depois da alavancagem de novembro.
  const growthTrend: "queda" | "alavancagem" | "estavel" =
    !currentMonth || !previousMonth
      ? "estavel"
      : currentMonth.clientsEntered !== previousMonth.clientsEntered
        ? currentMonth.clientsEntered > previousMonth.clientsEntered
          ? "alavancagem"
          : "queda"
        : currentMonth.prospected !== previousMonth.prospected
          ? currentMonth.prospected > previousMonth.prospected
            ? "alavancagem"
            : "queda"
          : "estavel";
  const growthBadge =
    currentMonth && previousMonth
      ? growthTrend === "estavel"
        ? `Estável: ${currentMonth.label} igual a ${previousMonth.label}`
        : currentMonth.clientsEntered !== previousMonth.clientsEntered
          ? `${growthTrend === "queda" ? "Em queda" : "Em alavancagem"}: clientes que entraram — ${currentMonth.clientsEntered} em ${currentMonth.label} contra ${previousMonth.clientsEntered} em ${previousMonth.label}`
          : `${growthTrend === "queda" ? "Em queda" : "Em alavancagem"}: prospectados — ${currentMonth.prospected} em ${currentMonth.label} contra ${previousMonth.prospected} em ${previousMonth.label}`
      : "";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Clientes ativos"
          value={String(d.clientsActive)}
          toneClass="text-[var(--info)]"
        />
        <Stat
          label="Contratos vencendo"
          value={String(d.contractsExpiring)}
          toneClass="text-[#fb923c]"
        />
        <Stat
          label="Faturamento líquido"
          value={brl.format(d.monthlyNetRevenueCents / 100)}
          toneClass="text-[var(--good)]"
        />
        <Stat
          label="Tarefas pendentes"
          value={String(d.tasksOpen)}
          sub={`${d.tasksDone} concluídas`}
          toneClass="text-[var(--bad)]"
        />
      </div>

      <Panel title="Tarefas pendentes" titleClassName="text-[var(--bad)]">
        {openTasks.length === 0 ? (
          <EmptyNote>Nenhuma tarefa pendente. Tudo em dia.</EmptyNote>
        ) : (
          <ul className="flex flex-col gap-2">
            {openTasks.map((t) => (
              <li
                key={t.id}
                className="card-lift flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-3"
              >
                <button
                  type="button"
                  aria-label={`Concluir tarefa: ${t.title}`}
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-transparent hover:text-[var(--good)]"
                  onClick={() => moveTask.mutate({ id: t.id, column: "concluido" })}
                >
                  <Check size={15} />
                </button>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{t.title}</p>
                  {t.clientName && (
                    <p className="text-xs font-semibold text-[var(--accent)]">
                      cliente: {t.clientName}
                    </p>
                  )}
                  {t.notes && <p className="text-sm text-[var(--dim)]">{t.notes}</p>}
                  <p className="text-xs text-[var(--dim)]">{taskAgeLabel(t.createdAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Growth Rate da KPower — só este gráfico no desempenho, com as
          quantidades reais de cada mês, sem normalização: clientes que
          entraram e prospectados no eixo da esquerda, investimentos em
          anúncios no eixo da direita, em R$ (oculto enquanto for zero em
          todos os meses). Passar o mouse (ou tocar) num mês abre o
          tooltip com os três valores daquele mês. Abaixo do gráfico vai
          só a legenda — ponto colorido + nome, sem texto explicativo. */}
      <section className="card-glow card-lift rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[var(--text)]">
              Growth Rate da KPower
            </h2>
            <p className="mt-1 max-w-xl text-sm text-[var(--dim)]">
              O crescimento da KPower mês a mês — entrada de clientes,
              prospecção e investimento juntos, não só a prospecção.
            </p>
            {currentMonth && previousMonth && (
              <p className="mt-2 text-sm">
                <span
                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                    growthTrend === "queda"
                      ? "bg-[var(--surface-2)] text-[var(--bad)]"
                      : growthTrend === "alavancagem"
                        ? "bg-[var(--surface-2)] text-[var(--good)]"
                        : "bg-[var(--surface-2)] text-[var(--dim)]"
                  }`}
                >
                  {growthBadge}
                </span>
              </p>
            )}
          </div>
          {currentMonth && (
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--info)]">
                  Clientes que entraram ({currentMonth.label})
                </p>
                <p className="font-display text-2xl font-extrabold tabular-nums sm:text-3xl">
                  {currentMonth.clientsEntered}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--dim)]">
                  Prospectados no mês ({currentMonth.label})
                </p>
                <p className="font-display text-2xl font-extrabold tabular-nums sm:text-3xl">
                  {currentMonth.prospected}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--good)]">
                  Investimentos em anúncios da KPower no mês ({currentMonth.label})
                </p>
                <p className="font-display text-2xl font-extrabold tabular-nums sm:text-3xl">
                  {brl.format(currentMonth.adSpendCents / 100)}
                </p>
              </div>
            </div>
          )}
        </div>
        <div className="mt-5 h-60 w-full" aria-label="Gráfico Growth Rate da KPower com as quantidades reais por mês: clientes que entraram, prospectados e investimentos em anúncios da própria KPower em reais. Passe o mouse ou toque num mês para ver os valores daquele mês">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 6, right: 4, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="#2a2a2a" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "#a1a1aa", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                hide={!hasInvestment}
                domain={[0, "auto"]}
                allowDecimals={false}
                width={64}
                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => brl.format(v / 100)}
              />
              <Tooltip
                content={<GrowthTooltip />}
                cursor={{ stroke: "#2a2a2a", strokeWidth: 1 }}
              />
              <Line yAxisId="left" type="monotone" dataKey="clientsEntered" name="Clientes que entraram" stroke="#60a5fa" strokeWidth={3} dot={{ r: 3.5, fill: "#60a5fa" }} activeDot={{ r: 5 }} />
              <Line yAxisId="left" type="monotone" dataKey="prospected" name="Prospectados" stroke="#f5f5f4" strokeWidth={2.5} dot={{ r: 3, fill: "#f5f5f4" }} activeDot={{ r: 5 }} />
              <Line yAxisId="right" type="monotone" dataKey="adSpendCents" name="Investimentos em anúncios da KPower" stroke="#4ade80" strokeWidth={2.5} dot={{ r: 3, fill: "#4ade80" }} activeDot={{ r: 5 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--dim)]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--info)]" /> Clientes que entraram
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#f5f5f4]" /> Prospectados
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--good)]" /> Investimentos em anúncios da KPower
          </span>
        </div>
      </section>
    </div>
  );
}
/* ------------------------------ Prospecção ------------------------------ */

function ProspeccaoView() {
  const data = useQuery({
    queryKey: ["prospection"],
    queryFn: () => api.listProspection({}),
    ...autoRefresh,
  });
  const followupsData = useQuery({
    queryKey: ["followups"],
    queryFn: () => api.listFollowups({}),
    ...autoRefresh,
  });

  const daily = data.data?.daily ?? [];
  const campaigns = data.data?.campaigns ?? [];
  const todayStr = todayInputValue();
  // "Prospectados hoje": a single number — everyone prospected today,
  // up to now, summed from today's rows in the daily log. No
  // accumulated all-time total next to it.
  const todayTotal = daily
    .filter((r) => r.date === todayStr)
    .reduce((s, r) => s + r.count, 0);
  // Per-account share of today: December's daily rows are stored per
  // account (verified from the DM history — 09/12: 40 @kaykyfarias_ +
  // 33 @kpowerassessoria = 73). A "geral" row is a day total without an
  // account split; if one exists today it is shown separately under
  // the cards instead of being attributed to an account.
  const sumAccount = (account: DailyRow["account"], onlyToday: boolean) =>
    daily
      .filter(
        (r) => r.account === account && (!onlyToday || r.date === todayStr),
      )
      .reduce((s, r) => s + r.count, 0);
  const accountCards = (["kaykyfarias_", "kpowerassessoria"] as const).map(
    (account) => {
      return {
        account,
        label: `@${account}`,
        name: account === "kaykyfarias_" ? "Kayky" : "KPower",
        // Kayky Farias em azul, KPower em laranja (pedido do usuário).
        toneClass:
          account === "kaykyfarias_"
            ? "text-[var(--info)]"
            : "text-[#fb923c]",
        // The card's number is this account's ALL-TIME total — every
        // person ever prospected through it, summed from the stored
        // daily log (nov/26 + dez/26 verified counts: Kayky 794,
        // KPower 461). Not just today.
        total: sumAccount(account, false),
      };
    },
  );
  const followupsPending = (followupsData.data?.followups ?? []).filter(
    (f) => f.status === "pendente",
  ).length;
  const capturedCampaigns = campaigns.filter((c) => c.remaining === 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <Stat
          label="Prospectados hoje"
          value={String(todayTotal)}
          toneClass="text-[var(--info)]"
        />
        <Stat
          label="Em follow-up"
          value={String(followupsPending)}
          toneClass="text-[#c084fc]"
        />
      </div>

      <Panel title="Prospectados por conta">
        <div className="grid gap-4 sm:grid-cols-2">
          {accountCards.map((a) => (
            <div
              key={a.account}
              className="card-lift rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-4"
            >
              <p
                className={`text-xs font-semibold uppercase tracking-wider ${a.toneClass}`}
              >
                {a.name} · {a.label}
              </p>
              <p
                className={`font-display mt-1 text-4xl font-extrabold tabular-nums ${a.toneClass}`}
              >
                {a.total}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Cidades captadas" titleClassName="text-[var(--good)]">
        {capturedCampaigns.length === 0 ? (
          <EmptyNote>Nenhuma cidade captada ainda.</EmptyNote>
        ) : (
          <div className="flex flex-wrap gap-2">
            {capturedCampaigns.map((c) => (
              <span
                key={c.id}
                className="rounded-full bg-[var(--good)] px-3 py-1 text-xs font-bold text-[#0a0a0a]"
              >
                {c.name} · {c.total} abordados
              </span>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Histórico por dia" titleClassName="text-[var(--bad)]">
        {daily.length === 0 ? (
          <EmptyNote>
            Nenhuma prospecção registrada ainda. Quando um contato for feito no
            Instagram, ele entra aqui automaticamente.
          </EmptyNote>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {daily.map((r: DailyRow) => (
              <li key={r.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-display text-xl font-extrabold tabular-nums text-[var(--bad)]">
                      {r.count}
                    </span>{" "}
                    <span className="font-semibold">
                      {r.account === "geral" ? "Total do dia" : `@${r.account}`}
                    </span>{" "}
                    <span className="text-[var(--dim)]">· {fmtDate(r.date)}</span>
                  </p>
                  {r.note && <p className="mt-0.5 text-sm text-[var(--dim)]">{r.note}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <FollowupsPanel />
    </div>
  );
}

/* ------------------------------ Follow-ups ------------------------------ */
/* The follow-up queue lives inside Prospecção: it is the "em follow-up"
   count there. Entrada de Cliente (Comercial) is a separate view below. */

const FOLLOWUP_CATEGORIES: Record<
  Followup["category"],
  { label: string; hint: string; colorClass: string }
> = {
  aguardando_resposta: {
    label: "Aguardando nossa resposta",
    hint: "A pessoa falou por último. Responder ela, não é follow-up genérico.",
    colorClass: "text-[var(--accent)]",
  },
  interesse: {
    label: "Interesse — responder de verdade",
    hint: "Pediu informação ou mostrou interesse. Prioridade máxima.",
    colorClass: "text-[var(--good)]",
  },
  sumiu: {
    label: "Respondeu e sumiu",
    hint: "Mensagem: “Bom dia, NOME! Conseguiu ver minha mensagem?”",
    colorClass: "text-[var(--bad)]",
  },
  whatsapp: {
    label: "Foi para o WhatsApp",
    hint: "Conferir o WhatsApp antes de mandar qualquer follow-up no Instagram.",
    colorClass: "text-[var(--good)]",
  },
};

function FollowupsPanel() {
  const queryClient = useQueryClient();
  const data = useQuery({
    queryKey: ["followups"],
    queryFn: () => api.listFollowups({}),
    ...autoRefresh,
  });
  const [handle, setHandle] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Followup["category"]>("sumiu");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["followups"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const add = useMutation({
    mutationFn: () =>
      api.addFollowup({ handle: handle.trim(), name: name.trim(), category, note: note.trim() }),
    onSuccess: () => {
      setHandle("");
      setName("");
      setNote("");
      setFormError(null);
      invalidate();
    },
    onError: () => setFormError("Não foi possível adicionar. Confira o @ e tente de novo."),
  });

  const setStatus = useMutation({
    mutationFn: (args: { id: string; status: "pendente" | "feito" }) =>
      api.setFollowupStatus(args),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteFollowup({ id }),
    onSuccess: invalidate,
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!handle.trim()) {
      setFormError("Informe o @ da pessoa.");
      return;
    }
    add.mutate();
  };

  const followups = data.data?.followups ?? [];
  const order: Followup["category"][] = [
    "interesse",
    "aguardando_resposta",
    "sumiu",
    "whatsapp",
  ];

  return (
    <>
      <Panel title="Adicionar ao follow-up">
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="f-handle">@ do Instagram</label>
            <input
              id="f-handle"
              {...FIELDS.addFollowup.handle}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="ex.: estudiotattoo"
            />
          </div>
          <div>
            <label htmlFor="f-name">Nome</label>
            <input
              id="f-name"
              {...FIELDS.addFollowup.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome da pessoa/estúdio"
            />
          </div>
          <div>
            <label htmlFor="f-category">Situação</label>
            <select
              id="f-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as Followup["category"])}
            >
              {order.map((c) => (
                <option key={c} value={c}>
                  {FOLLOWUP_CATEGORIES[c].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-note">Observação</label>
            <input
              id="f-note"
              {...FIELDS.addFollowup.note}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="O que aconteceu na conversa"
            />
          </div>
          <div className="flex items-end">
            <button type="submit" className={btnPrimary} disabled={add.isPending}>
              <Plus size={16} /> Adicionar
            </button>
          </div>
          <div className="sm:col-span-2 lg:col-span-5">
            <FormError message={formError} />
          </div>
        </form>
      </Panel>

      <Panel title="Em follow-up" titleClassName="text-[#c084fc]">
        {followups.length === 0 ? (
          <EmptyNote>Fila vazia. Quando alguém responder e sumir, adicione aqui.</EmptyNote>
        ) : (
          <div className="flex flex-col gap-6">
            {order.map((cat) => {
              const items = followups.filter((f) => f.category === cat);
              if (items.length === 0) return null;
              return (
                <div key={cat}>
                  <h3
                    className={`font-display text-sm font-bold uppercase tracking-wide ${FOLLOWUP_CATEGORIES[cat].colorClass}`}
                  >
                    {FOLLOWUP_CATEGORIES[cat].label}
                  </h3>
                  <p className="text-xs text-[var(--dim)]">{FOLLOWUP_CATEGORIES[cat].hint}</p>
                  <ul className="mt-2 flex flex-col divide-y divide-[var(--border)]">
                    {items.map((f) => (
                      <li key={f.id} className="flex items-start gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm">
                            <a
                              href={`https://www.instagram.com/${f.handle}/`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-semibold text-[var(--text)] underline decoration-[var(--accent)] underline-offset-4"
                            >
                              @{f.handle}
                            </a>
                            {f.name && <span className="text-[var(--dim)]"> — {f.name}</span>}
                            {f.city && <span className="text-[var(--dim)]"> · {f.city}</span>}
                            {f.status === "feito" && (
                              <span className="ml-2 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs font-bold text-[var(--good)]">
                                FEITO
                              </span>
                            )}
                          </p>
                          {f.note && <p className="mt-0.5 text-sm text-[var(--dim)]">{f.note}</p>}
                        </div>
                        <button
                          type="button"
                          className={btnIcon}
                          aria-label={
                            f.status === "pendente"
                              ? `Marcar follow-up de @${f.handle} como feito`
                              : `Reabrir follow-up de @${f.handle}`
                          }
                          onClick={() =>
                            setStatus.mutate({
                              id: f.id,
                              status: f.status === "pendente" ? "feito" : "pendente",
                            })
                          }
                        >
                          <Check size={15} className={f.status === "feito" ? "text-[var(--good)]" : ""} />
                        </button>
                        <button
                          type="button"
                          className={btnIcon}
                          aria-label={`Remover @${f.handle} da fila`}
                          onClick={() => remove.mutate(f.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </>
  );
}

/* --------------------------- Entrada de Cliente -------------------------- */

const CLIENT_STATUS: Record<Client["status"], string> = {
  ativo: "Ativo",
  inativo: "Inativo",
  vencendo: "Vencendo",
  vencido: "Vencido",
  churn: "Churn",
};

const CLIENT_HEALTH: Record<Client["health"], string> = {
  bom: "Bom",
  observacao: "Observação",
  ruim: "Ruim",
  modificacao_recente: "Modificação recente",
};

function EntradaView() {
  const queryClient = useQueryClient();
  const data = useQuery({ queryKey: ["clients"], queryFn: () => api.listClients({}), ...autoRefresh });
  const [editing, setEditing] = useState<Client | null>(null);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [city, setCity] = useState("");
  const [status, setStatus] = useState<Client["status"]>("ativo");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [adSpend, setAdSpend] = useState("");
  const [laborFee, setLaborFee] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["clients"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["logs"] });
  };

  const resetForm = () => {
    setEditing(null);
    setName("");
    setHandle("");
    setCity("");
    setStatus("ativo");
    setStartDate("");
    setEndDate("");
    setAdSpend("");
    setLaborFee("");
    setNotes("");
    setFormError(null);
  };

  const toCents = (v: string) => {
    const n = Math.round(Number(v.replace(",", ".")) * 100);
    return Number.isNaN(n) || n < 0 ? 0 : n;
  };

  const save = useMutation({
    mutationFn: async () => {
      const base = {
        name: name.trim(),
        handle: handle.trim(),
        city: city.trim(),
        status,
        startDate,
        endDate,
        adSpendCents: toCents(adSpend),
        laborFeeCents: toCents(laborFee),
        notes: notes.trim(),
      };
      if (editing) {
        return await api.updateClient({ id: editing.id, ...base, health: editing.health });
      }
      return await api.addClient({ ...base, health: "bom" });
    },
    onSuccess: () => {
      resetForm();
      invalidate();
    },
    onError: () => setFormError("Não foi possível salvar a entrada do cliente. Confira os campos."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteClient({ id }),
    onSuccess: invalidate,
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Informe o cliente que está entrando.");
      return;
    }
    save.mutate();
  };

  const clients = data.data?.clients ?? [];
  const active = clients.filter((c) => c.status === "ativo");
  const monthlyLabor = active.reduce((s, c) => s + c.laborFeeCents, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat
          label="Clientes cadastrados"
          value={String(clients.length)}
          toneClass="text-[var(--info)]"
        />
        <Stat
          label="Ativos"
          value={String(active.length)}
          toneClass="text-[#c084fc]"
        />
        <Stat
          label="Mão de obra ativa / mês"
          value={brl.format(monthlyLabor / 100)}
          toneClass="text-[var(--good)]"
        />
      </div>

      <Panel title={editing ? "Editar entrada do cliente" : "Nova entrada de cliente"}>
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="ec-name">Cliente</label>
            <input
              id="ec-name"
              {...FIELDS.addClient.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do cliente/estúdio"
            />
          </div>
          <div>
            <label htmlFor="ec-handle">@ do Instagram</label>
            <input
              id="ec-handle"
              {...FIELDS.addClient.handle}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="ex.: estudiotattoo"
            />
          </div>
          <div>
            <label htmlFor="ec-city">Cidade</label>
            <input
              id="ec-city"
              {...FIELDS.addClient.city}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ec-start">Início (entrou em)</label>
            <input
              id="ec-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ec-end">Vencimento</label>
            <input
              id="ec-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ec-status">Status</label>
            <select
              id="ec-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as Client["status"])}
            >
              {Object.entries(CLIENT_STATUS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ec-ads">Valor mensal de anúncios (R$)</label>
            <input
              id="ec-ads"
              inputMode="decimal"
              value={adSpend}
              onChange={(e) => setAdSpend(e.target.value.replace(/[^0-9.,]/g, ""))}
              placeholder="Ex.: 1000"
            />
          </div>
          <div>
            <label htmlFor="ec-labor">Taxa de mão de obra (R$ / mês)</label>
            <input
              id="ec-labor"
              inputMode="decimal"
              value={laborFee}
              onChange={(e) => setLaborFee(e.target.value.replace(/[^0-9.,]/g, ""))}
              placeholder="Ex.: 1500"
            />
          </div>
          <div>
            <label htmlFor="ec-notes">Observações</label>
            <input
              id="ec-notes"
              {...FIELDS.addClient.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <button type="submit" className={btnPrimary} disabled={save.isPending}>
              <Plus size={16} /> {editing ? "Salvar alterações" : "Registrar entrada"}
            </button>
            {editing && (
              <button type="button" className={btnGhost} onClick={resetForm}>
                Cancelar edição
              </button>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <FormError message={formError} />
          </div>
        </form>
      </Panel>

      <Panel title="Clientes que entraram" titleClassName="text-[var(--info)]">
        {clients.length === 0 ? (
          <EmptyNote>
            Nenhuma entrada registrada ainda. Quando um cliente fechar, registre a entrada
            dele no formulário acima — início, vencimento, status, anúncios e mão de obra.
          </EmptyNote>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {clients.map((c) => {
              const days = daysUntil(c.endDate);
              return (
                <li key={c.id} className="flex flex-wrap items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {c.name}
                      {c.handle && (
                        <>
                          {" "}
                          <a
                            href={`https://www.instagram.com/${c.handle}/`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-normal text-[var(--dim)] underline decoration-[var(--accent)] underline-offset-4"
                          >
                            @{c.handle}
                          </a>
                        </>
                      )}
                      {c.city && <span className="font-normal text-[var(--dim)]"> · {c.city}</span>}
                    </p>
                    <p className="text-sm text-[var(--dim)]">
                      {c.startDate && `início ${fmtDate(c.startDate)}`}
                      {c.endDate && ` · vence ${fmtDate(c.endDate)}`}
                      {days !== null && days >= 0 && c.status !== "churn" && c.status !== "inativo"
                        ? ` · faltam ${days} dias`
                        : ""}
                      {days !== null && days < 0 && c.status !== "churn" && c.status !== "inativo"
                        ? " · vencido"
                        : ""}
                    </p>
                    <p className="text-sm text-[var(--dim)]">
                      Anúncios {brl.format(c.adSpendCents / 100)}/mês · mão de obra{" "}
                      {brl.format(c.laborFeeCents / 100)}/mês · total{" "}
                      {brl.format((c.adSpendCents + c.laborFeeCents) / 100)}/mês
                    </p>
                    {c.notes && <p className="text-sm text-[var(--dim)]">{c.notes}</p>}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                      c.status === "ativo"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)] text-[var(--dim)]"
                    }`}
                  >
                    {CLIENT_STATUS[c.status]}
                  </span>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => {
                      setEditing(c);
                      setName(c.name);
                      setHandle(c.handle);
                      setCity(c.city);
                      setStatus(c.status);
                      setStartDate(c.startDate);
                      setEndDate(c.endDate);
                      setAdSpend(String(c.adSpendCents / 100));
                      setLaborFee(String(c.laborFeeCents / 100));
                      setNotes(c.notes);
                    }}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className={btnIcon}
                    aria-label={`Excluir entrada de ${c.name}`}
                    onClick={() => remove.mutate(c.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}



/* ------------------------------- Contratos ------------------------------ */
/* Sem cadastro próprio nesta aba: o contrato é a Entrada de Cliente
   (Comercial), que já registra @, cidade, vencimento, status, valor
   mensal de anúncios e taxa de mão de obra. Aqui ficam somente os
   totais derivados das entradas gravadas — total, ativos, vencendo,
   vencidos e churn — e um gráfico com esses totais. Os números são
   recalculados a cada leitura (getContractStats) e a aba usa o
   autoRefresh, então mudam sozinhos quando uma entrada muda. */

function ContractTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: { label: string; value: number; color: string } }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm shadow-xl">
      <p className="flex items-center gap-1.5 text-[var(--dim)]">
        <span
          className="inline-block h-2 w-2 rounded-full"
          style={{ background: point.color }}
        />
        {point.label}
      </p>
      <p className="font-display mt-0.5 text-lg font-extrabold tabular-nums text-[var(--text)]">
        {point.value}
      </p>
    </div>
  );
}

function ContratosView() {
  const data = useQuery({
    queryKey: ["contractStats"],
    queryFn: () => api.getContractStats({}),
    ...autoRefresh,
  });

  if (data.isPending)
    return <p className="py-10 text-[var(--dim)]">Carregando…</p>;
  if (data.error)
    return (
      <p className="py-10 text-[var(--bad)]">
        Não foi possível carregar os contratos. Tente recarregar a página.
      </p>
    );

  const s = data.data;
  const stats = [
    { label: "Total", value: s.total, color: "#60a5fa" },
    { label: "Ativos", value: s.ativos, color: "#4ade80" },
    { label: "Vencendo", value: s.vencendo, color: "#fb923c" },
    { label: "Vencidos", value: s.vencidos, color: "#f87171" },
    { label: "Churn", value: s.churn, color: "#991b1b" },
  ];
  const maxValue = Math.max(1, ...stats.map((st) => st.value));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((st) => (
          <div
            key={st.label}
            className="card-glow card-lift rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <p
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: st.color }}
            >
              {st.label}
            </p>
            <p
              className="font-display mt-1 text-3xl font-extrabold tabular-nums"
              style={{ color: st.color }}
            >
              {st.value}
            </p>
          </div>
        ))}
      </div>

      <Panel title="Contratos">
        <div
          className="h-64 w-full"
          aria-label="Gráfico de contratos: total de contratos, ativos, vencendo, vencidos e churn, derivados da Entrada de Cliente"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats} margin={{ top: 20, right: 4, bottom: 0, left: -24 }}>
              <CartesianGrid stroke="#2a2a2a" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "#a1a1aa", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, maxValue]}
                tick={{ fill: "#a1a1aa", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<ContractTooltip />}
                cursor={{ fill: "rgba(217, 156, 39, 0.08)" }}
              />
              <Bar dataKey="value" name="Contratos" radius={[6, 6, 0, 0]} maxBarSize={72}>
                {stats.map((st) => (
                  <Cell key={st.label} fill={st.color} />
                ))}
                <LabelList
                  dataKey="value"
                  position="top"
                  fill="#ffffff"
                  fontSize={15}
                  fontWeight={700}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------- Clientes ------------------------------- */
/* Operação: cada cliente é categorizado pela saúde — bom, observação, ruim
   ou modificação recente. Os dados comerciais (início, vencimento, valores)
   são os mesmos da Entrada de Cliente. */

const HEALTH_STYLES: Record<Client["health"], string> = {
  bom: "text-[var(--good)]",
  observacao: "text-[var(--accent)]",
  ruim: "text-[var(--bad)]",
  modificacao_recente: "text-[var(--info)]",
};

/* Sombreamento em volta de cada cliente na cor da sua saúde: bom = verde,
   observação = amarelo, ruim = vermelho, modificação recente = azul. */
const HEALTH_GLOW: Record<Client["health"], string> = {
  bom: "health-glow-bom",
  observacao: "health-glow-observacao",
  ruim: "health-glow-ruim",
  modificacao_recente: "health-glow-modificacao",
};

function ClientesView() {
  const queryClient = useQueryClient();
  const data = useQuery({ queryKey: ["clients"], queryFn: () => api.listClients({}), ...autoRefresh });
  const [editing, setEditing] = useState<Client | null>(null);
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [city, setCity] = useState("");
  const [status, setStatus] = useState<Client["status"]>("ativo");
  const [health, setHealth] = useState<Client["health"]>("bom");
  const [notes, setNotes] = useState("");
  const [healthFilter, setHealthFilter] = useState<Client["health"] | "todos">("todos");
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["clients"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["logs"] });
  };

  const resetForm = () => {
    setEditing(null);
    setName("");
    setHandle("");
    setCity("");
    setStatus("ativo");
    setHealth("bom");
    setNotes("");
    setFormError(null);
  };

  const save = useMutation({
    mutationFn: async () => {
      if (editing) {
        return await api.updateClient({
          id: editing.id,
          name: name.trim(),
          handle: handle.trim(),
          city: city.trim(),
          status,
          startDate: editing.startDate,
          endDate: editing.endDate,
          adSpendCents: editing.adSpendCents,
          laborFeeCents: editing.laborFeeCents,
          health,
          notes: notes.trim(),
        });
      }
      return await api.addClient({
        name: name.trim(),
        handle: handle.trim(),
        city: city.trim(),
        status,
        health,
        notes: notes.trim(),
      });
    },
    onSuccess: () => {
      resetForm();
      invalidate();
    },
    onError: () => setFormError("Não foi possível salvar o cliente."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteClient({ id }),
    onSuccess: invalidate,
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Informe o nome do cliente.");
      return;
    }
    save.mutate();
  };

  const clients = data.data?.clients ?? [];
  const healthCounts = (Object.keys(CLIENT_HEALTH) as Client["health"][]).map(
    (h) => ({ health: h, count: clients.filter((c) => c.health === h).length }),
  );
  const visible =
    healthFilter === "todos"
      ? clients
      : clients.filter((c) => c.health === healthFilter);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Bom"
          value={String(clients.filter((c) => c.health === "bom").length)}
          toneClass="text-[var(--good)]"
        />
        <Stat
          label="Em observação"
          value={String(clients.filter((c) => c.health === "observacao").length)}
          toneClass="text-[var(--accent)]"
        />
        <Stat
          label="Ruim"
          value={String(clients.filter((c) => c.health === "ruim").length)}
          toneClass="text-[var(--bad)]"
        />
        <Stat
          label="Modificação recente"
          value={String(clients.filter((c) => c.health === "modificacao_recente").length)}
          toneClass="text-[var(--info)]"
        />
      </div>

      <Panel title={editing ? "Editar cliente" : "Novo cliente"}>
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="cl-name">Nome</label>
            <input
              id="cl-name"
              {...FIELDS.addClient.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do cliente/estúdio"
            />
          </div>
          <div>
            <label htmlFor="cl-handle">@ do Instagram</label>
            <input
              id="cl-handle"
              {...FIELDS.addClient.handle}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="ex.: estudiotattoo"
            />
          </div>
          <div>
            <label htmlFor="cl-city">Cidade</label>
            <input
              id="cl-city"
              {...FIELDS.addClient.city}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="cl-status">Status do contrato</label>
            <select
              id="cl-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as Client["status"])}
            >
              {Object.entries(CLIENT_STATUS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cl-health">Saúde do cliente</label>
            <select
              id="cl-health"
              value={health}
              onChange={(e) => setHealth(e.target.value as Client["health"])}
            >
              {Object.entries(CLIENT_HEALTH).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cl-notes">Observações</label>
            <input
              id="cl-notes"
              {...FIELDS.addClient.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <button type="submit" className={btnPrimary} disabled={save.isPending}>
              <Plus size={16} /> {editing ? "Salvar alterações" : "Adicionar cliente"}
            </button>
            {editing && (
              <button type="button" className={btnGhost} onClick={resetForm}>
                Cancelar edição
              </button>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <FormError message={formError} />
          </div>
        </form>
      </Panel>

      <Panel title="Clientes por saúde">
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar clientes por saúde">
          <button
            type="button"
            onClick={() => setHealthFilter("todos")}
            aria-pressed={healthFilter === "todos"}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${
              healthFilter === "todos"
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface-2)] text-[var(--dim)]"
            }`}
          >
            Todos · {clients.length}
          </button>
          {healthCounts.map(({ health: h, count }) => (
            <button
              key={h}
              type="button"
              onClick={() => setHealthFilter(h)}
              aria-pressed={healthFilter === h}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                healthFilter === h
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)] text-[var(--dim)]"
              }`}
            >
              {CLIENT_HEALTH[h]} · {count}
            </button>
          ))}
        </div>
        {clients.length === 0 ? (
          <EmptyNote>
            Nenhum cliente cadastrado ainda. Os clientes entram aqui conforme forem
            registrados na Entrada de Cliente.
          </EmptyNote>
        ) : visible.length === 0 ? (
          <EmptyNote>Nenhum cliente nessa categoria de saúde.</EmptyNote>
        ) : (
          <ul className="flex flex-col gap-4">
            {visible.map((c) => (
              <li
                key={c.id}
                className={`${HEALTH_GLOW[c.health]} card-lift flex flex-wrap items-start gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] p-3 sm:p-4`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {c.name}
                    {c.handle && (
                      <>
                        {" "}
                        <a
                          href={`https://www.instagram.com/${c.handle}/`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-normal text-[var(--dim)] underline decoration-[var(--accent)] underline-offset-4"
                        >
                          @{c.handle}
                        </a>
                      </>
                    )}
                  </p>
                  <p className="text-sm text-[var(--dim)]">
                    Contrato: {CLIENT_STATUS[c.status]}
                    {c.city && ` · ${c.city}`}
                    {c.endDate && ` · vence ${fmtDate(c.endDate)}`}
                  </p>
                  {c.notes && <p className="text-sm text-[var(--dim)]">{c.notes}</p>}
                </div>
                <span
                  className={`rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs font-bold ${HEALTH_STYLES[c.health]}`}
                >
                  {CLIENT_HEALTH[c.health]}
                </span>
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() => {
                    setEditing(c);
                    setName(c.name);
                    setHandle(c.handle);
                    setCity(c.city);
                    setStatus(c.status);
                    setHealth(c.health);
                    setNotes(c.notes);
                  }}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className={btnIcon}
                  aria-label={`Excluir cliente ${c.name}`}
                  onClick={() => remove.mutate(c.id)}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}


/* -------------------------------- Recarga ------------------------------- */
/* Operação: histórico de recargas de cada cliente. À esquerda, todos os
   clientes — só o nome e, à direita do card, o total que o cliente vai
   investir em anúncios (adSpendCents dele, vindo da Entrada de Cliente);
   sem @, sem cidade, sem total recarregado e sem data da última recarga
   nessa lista. Clicando num cliente, o painel da direita mostra quanto
   ele recarregou e quando, o uso diário dele e — calculado
   automaticamente a partir da última recarga e do uso diário — quando
   esse orçamento acaba. O total que ele já recarregou aparece ao lado
   do título "Histórico de recargas" nesse painel. A cor (temperatura)
   segue os dias que faltam pra acabar: 10 ou mais = verde, 7–9 = azul,
   5–6 = laranja, 4 ou menos = vermelho. Sem cards de estatísticas no
   topo da aba (total recarregado / recargas registradas / clientes com
   recarga foram removidos a pedido do usuário). */

type RechargeTemp = "verde" | "azul" | "laranja" | "vermelho";

function tempForDaysLeft(daysLeft: number): RechargeTemp {
  if (daysLeft >= 10) return "verde";
  if (daysLeft >= 7) return "azul";
  if (daysLeft >= 5) return "laranja";
  return "vermelho";
}

const RECHARGE_GLOW: Record<RechargeTemp, string> = {
  verde: "recharge-glow-verde",
  azul: "recharge-glow-azul",
  laranja: "recharge-glow-laranja",
  vermelho: "recharge-glow-vermelho",
};

const RECHARGE_TEXT: Record<RechargeTemp, string> = {
  verde: "text-[var(--good)]",
  azul: "text-[var(--info)]",
  laranja: "text-[#fb923c]",
  vermelho: "text-[var(--bad)]",
};

const RECHARGE_DOT: Record<RechargeTemp, string> = {
  verde: "bg-[var(--good)]",
  azul: "bg-[var(--info)]",
  laranja: "bg-[#fb923c]",
  vermelho: "bg-[var(--bad)]",
};

type RechargeForecast = {
  daysLeft: number;
  endsOn: string;
  remainingCents: number;
  temp: RechargeTemp;
};

function shiftDateStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function calendarDaysBetween(fromDate: string, toDate: string): number {
  return Math.round(
    (new Date(`${toDate}T12:00:00`).getTime() -
      new Date(`${fromDate}T12:00:00`).getTime()) /
      86_400_000,
  );
}

/** Previsão da ÚLTIMA recarga: quantos dias ela dura no ritmo do uso
 * diário, quanto ainda resta hoje e quando acaba. Sem uso diário
 * definido (ou sem recarga), não há previsão — retorna null. */
function rechargeForecast(
  latest: Recharge | undefined,
  dailyUsageCents: number,
  today: string,
): RechargeForecast | null {
  if (!latest || dailyUsageCents <= 0) return null;
  const totalDays = latest.amountCents / dailyUsageCents;
  const elapsed = Math.max(0, calendarDaysBetween(latest.date, today));
  const remainingFloat = totalDays - elapsed;
  const daysLeft = remainingFloat <= 0 ? 0 : Math.ceil(remainingFloat);
  return {
    daysLeft,
    endsOn: shiftDateStr(latest.date, Math.ceil(totalDays)),
    remainingCents:
      remainingFloat <= 0
        ? 0
        : Math.min(latest.amountCents, Math.round(dailyUsageCents * remainingFloat)),
    temp: tempForDaysLeft(daysLeft),
  };
}

function daysLeftLabel(daysLeft: number): string {
  if (daysLeft <= 0) return "Orçamento acabou";
  if (daysLeft === 1) return "Falta 1 dia";
  return `Faltam ${daysLeft} dias`;
}

function RecargaView() {
  const queryClient = useQueryClient();
  const clientsData = useQuery({
    queryKey: ["clients"],
    queryFn: () => api.listClients({}),
    ...autoRefresh,
  });
  const data = useQuery({
    queryKey: ["recharges"],
    queryFn: () => api.listRecharges({}),
    ...autoRefresh,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInputValue());
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [dailyInput, setDailyInput] = useState("");
  const [dailyError, setDailyError] = useState<string | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["recharges"] });
    queryClient.invalidateQueries({ queryKey: ["logs"] });
  };

  const clients = clientsData.data?.clients ?? [];
  const recharges = data.data?.recharges ?? [];
  const summaries = data.data?.summaries ?? [];
  const settings = data.data?.settings ?? [];
  const today = todayInputValue();

  const summaryByClient = new Map(summaries.map((s) => [s.clientId, s]));
  const dailyByClient = new Map(
    settings.map((s) => [s.clientId, s.dailyUsageCents]),
  );
  const latestByClient = new Map<string, Recharge>();
  for (const r of recharges) {
    if (!latestByClient.has(r.clientId)) latestByClient.set(r.clientId, r);
  }
  const forecastByClient = new Map<string, RechargeForecast>();
  for (const c of clients) {
    const f = rechargeForecast(
      latestByClient.get(c.id),
      dailyByClient.get(c.id) ?? 0,
      today,
    );
    if (f) forecastByClient.set(c.id, f);
  }

  const selected =
    clients.find((c) => c.id === selectedId) ?? clients[0] ?? null;
  const selectedRecharges = selected
    ? recharges.filter((r) => r.clientId === selected.id)
    : [];
  const selectedDaily = selected ? (dailyByClient.get(selected.id) ?? 0) : 0;
  const selectedForecast = selected
    ? (forecastByClient.get(selected.id) ?? null)
    : null;
  const selectedSummary = selected
    ? summaryByClient.get(selected.id)
    : undefined;

  // Ao trocar de cliente, o campo de uso diário mostra o valor dele.
  useEffect(() => {
    if (selected) {
      const d = dailyByClient.get(selected.id) ?? 0;
      setDailyInput(d > 0 ? String(d / 100).replace(".", ",") : "");
      setDailyError(null);
      setFormError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  const add = useMutation({
    mutationFn: () =>
      api.addRecharge({
        clientId: selected?.id ?? "",
        amountCents: Math.round(Number(amount.replace(",", ".")) * 100),
        date,
        note: note.trim(),
      }),
    onSuccess: () => {
      setAmount("");
      setNote("");
      setFormError(null);
      invalidate();
    },
    onError: () =>
      setFormError("Não foi possível registrar a recarga. Confira o valor e a data."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteRecharge({ id }),
    onSuccess: invalidate,
  });

  const saveDaily = useMutation({
    mutationFn: () =>
      api.setRechargeDailyUsage({
        clientId: selected?.id ?? "",
        dailyUsageCents: Math.round(
          Number(dailyInput.replace(",", ".")) * 100,
        ),
      }),
    onSuccess: () => {
      setDailyError(null);
      invalidate();
    },
    onError: () => setDailyError("Não foi possível salvar o uso diário."),
  });

  const onSubmitRecharge = (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const v = Number(amount.replace(",", "."));
    if (!amount || Number.isNaN(v) || v <= 0) {
      setFormError("Informe o valor da recarga, maior que zero.");
      return;
    }
    if (!date) {
      setFormError("Informe a data da recarga.");
      return;
    }
    add.mutate();
  };

  const onSubmitDaily = (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const v = Number(dailyInput.replace(",", "."));
    if (dailyInput.trim() === "" || Number.isNaN(v) || v < 0) {
      setDailyError("Informe quanto o cliente usa por dia (0 limpa o valor).");
      return;
    }
    saveDaily.mutate();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_430px]">
        {/* Esquerda: todos os clientes */}
        <Panel title="Clientes">
          {clients.length === 0 ? (
            <EmptyNote>
              Nenhum cliente cadastrado ainda. Os clientes entram aqui conforme
              forem registrados na Entrada de Cliente.
            </EmptyNote>
          ) : (
            <ul className="flex flex-col gap-3">
              {clients.map((c) => {
                const f = forecastByClient.get(c.id);
                const isSelected = selected?.id === c.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      aria-pressed={isSelected}
                      className={`card-lift w-full rounded-[var(--radius)] border bg-[var(--surface-2)] p-3 text-left sm:p-4 ${
                        f ? RECHARGE_GLOW[f.temp] : "card-glow"
                      } ${
                        isSelected
                          ? "border-[var(--accent)]"
                          : "border-[var(--border)]"
                      }`}
                    >
                      <span className="flex flex-wrap items-start gap-3">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">
                            {c.name}
                          </span>
                          {f && (
                            <span
                              className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${RECHARGE_TEXT[f.temp]}`}
                            >
                              <span
                                className={`inline-block h-2.5 w-2.5 rounded-full ${RECHARGE_DOT[f.temp]}`}
                              />
                              {daysLeftLabel(f.daysLeft)} — acaba{" "}
                              {fmtDate(f.endsOn)}
                            </span>
                          )}
                        </span>
                        <span className="font-display text-base font-extrabold tabular-nums text-[var(--info)]">
                          {brl.format(c.adSpendCents / 100)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {/* Direita: histórico do cliente selecionado */}
        <section className="card-glow rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 lg:sticky lg:top-6">
          {!selected ? (
            <>
              <h2 className="font-display mb-4 text-lg font-bold">Recarga</h2>
              <EmptyNote>Selecione um cliente para ver as recargas dele.</EmptyNote>
            </>
          ) : (
            <>
              <div className="mb-4">
                <h2 className="font-display text-lg font-bold">{selected.name}</h2>
              </div>

              {selectedForecast && (
                <div
                  className={`${RECHARGE_GLOW[selectedForecast.temp]} card-lift mb-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] p-3`}
                >
                  <p
                    className={`flex items-center gap-1.5 text-sm font-bold ${RECHARGE_TEXT[selectedForecast.temp]}`}
                  >
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full ${RECHARGE_DOT[selectedForecast.temp]}`}
                    />
                    {daysLeftLabel(selectedForecast.daysLeft)}
                  </p>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Última recarga acaba em {fmtDate(selectedForecast.endsOn)} ·
                    ainda restam {brl.format(selectedForecast.remainingCents / 100)}{" "}
                    no ritmo de {brl.format(selectedDaily / 100)}/dia.
                  </p>
                </div>
              )}

              <form onSubmit={onSubmitDaily} className="mb-4 grid gap-3">
                <div>
                  <label htmlFor="rec-daily">Uso diário do cliente (R$/dia)</label>
                  <div className="flex gap-2">
                    <input
                      id="rec-daily"
                      inputMode="decimal"
                      value={dailyInput}
                      onChange={(e) =>
                        setDailyInput(e.target.value.replace(/[^0-9.,]/g, ""))
                      }
                      placeholder="Ex.: 30"
                    />
                    <button
                      type="submit"
                      className={`${btnGhost} shrink-0`}
                      disabled={saveDaily.isPending}
                    >
                      Salvar
                    </button>
                  </div>
                </div>
                <FormError message={dailyError} />
              </form>

              <form
                onSubmit={onSubmitRecharge}
                className="mb-4 grid gap-3 border-t border-[var(--border)] pt-4"
              >
                <p className="font-display text-sm font-bold">Nova recarga</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rec-amount">Valor (R$)</label>
                    <input
                      id="rec-amount"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) =>
                        setAmount(e.target.value.replace(/[^0-9.,]/g, ""))
                      }
                      placeholder="Ex.: 300"
                    />
                  </div>
                  <div>
                    <label htmlFor="rec-date">Data da recarga</label>
                    <input
                      id="rec-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="rec-note">Observação (opcional)</label>
                  <input
                    id="rec-note"
                    {...FIELDS.addRecharge.note}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className={btnPrimary}
                  disabled={add.isPending}
                >
                  <Plus size={16} /> Registrar recarga
                </button>
                <FormError message={formError} />
              </form>

              <div className="border-t border-[var(--border)] pt-4">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <p className="font-display text-sm font-bold">
                    Histórico de recargas
                  </p>
                  <span className="font-display text-base font-extrabold tabular-nums text-[var(--good)]">
                    {brl.format((selectedSummary?.totalCents ?? 0) / 100)}
                  </span>
                </div>
                {selectedRecharges.length === 0 ? (
                  <EmptyNote>
                    Nenhuma recarga registrada pra esse cliente ainda. Registre a
                    primeira no formulário acima.
                  </EmptyNote>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {selectedRecharges.map((r, idx) => {
                      const isLatest = idx === 0;
                      const f = isLatest ? selectedForecast : null;
                      return (
                        <li
                          key={r.id}
                          className={`card-lift flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] p-3 ${
                            f ? RECHARGE_GLOW[f.temp] : ""
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-base font-extrabold tabular-nums">
                              {brl.format(r.amountCents / 100)}
                            </p>
                            <p className="text-sm text-[var(--dim)]">
                              Recarregou em {fmtDate(r.date)}
                              {selectedDaily > 0 &&
                                ` · usa ${brl.format(selectedDaily / 100)}/dia`}
                            </p>
                            {f && (
                              <p
                                className={`mt-0.5 flex items-center gap-1.5 text-sm font-semibold ${RECHARGE_TEXT[f.temp]}`}
                              >
                                <span
                                  className={`inline-block h-2.5 w-2.5 rounded-full ${RECHARGE_DOT[f.temp]}`}
                                />
                                {daysLeftLabel(f.daysLeft)} — acaba{" "}
                                {fmtDate(f.endsOn)}
                              </p>
                            )}
                            {r.note && (
                              <p className="text-sm text-[var(--dim)]">{r.note}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            className={btnIcon}
                            aria-label={`Excluir recarga de ${brl.format(r.amountCents / 100)} de ${fmtDate(r.date)}`}
                            onClick={() => remove.mutate(r.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/* ------------------------------- Orçamento ------------------------------ */

const BUDGET_CATEGORIES: Record<BudgetEntry["category"], string> = {
  anuncios: "Anúncios",
  verba: "Verba de cliente",
  despesa: "Despesa",
  receita: "Receita",
  outros: "Outros",
};

function OrcamentoView() {
  const queryClient = useQueryClient();
  const data = useQuery({ queryKey: ["budget"], queryFn: () => api.listBudget({}), ...autoRefresh });
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<BudgetEntry["kind"]>("despesa");
  const [category, setCategory] = useState<BudgetEntry["category"]>("despesa");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInputValue());
  const [clientName, setClientName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["budget"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["logs"] });
  };

  const add = useMutation({
    mutationFn: () =>
      api.addBudgetEntry({
        label: label.trim(),
        kind,
        category,
        amountCents: Math.round(Number(amount.replace(",", ".")) * 100),
        date,
        clientName: clientName.trim(),
      }),
    onSuccess: () => {
      setLabel("");
      setAmount("");
      setClientName("");
      setFormError(null);
      invalidate();
    },
    onError: () => setFormError("Não foi possível lançar. Confira o valor e a data."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteBudgetEntry({ id }),
    onSuccess: invalidate,
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      setFormError("Descreva o lançamento (ex.: Impulsionamento — Estúdio X).");
      return;
    }
    const v = Number(amount.replace(",", "."));
    if (!amount || Number.isNaN(v) || v <= 0) {
      setFormError("Informe um valor maior que zero.");
      return;
    }
    add.mutate();
  };

  const entries = data.data?.entries ?? [];
  const month = todayInputValue().slice(0, 7);
  const monthEntries = entries.filter((e) => e.date.startsWith(month));
  const monthIn = monthEntries
    .filter((e) => e.kind === "receita")
    .reduce((s, e) => s + e.amountCents, 0);
  const monthOut = monthEntries
    .filter((e) => e.kind === "despesa")
    .reduce((s, e) => s + e.amountCents, 0);
  const monthAds = monthEntries
    .filter((e) => e.category === "anuncios")
    .reduce((s, e) => s + e.amountCents, 0);
  const monthVerba = monthEntries
    .filter((e) => e.category === "verba")
    .reduce((s, e) => s + e.amountCents, 0);
  const monthByCategory = (Object.keys(BUDGET_CATEGORIES) as BudgetEntry["category"][])
    .map((cat) => ({
      category: cat,
      total: monthEntries
        .filter((e) => e.category === cat)
        .reduce((s, e) => s + e.amountCents, 0),
    }))
    .filter((x) => x.total > 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Entrou no mês"
          value={brl.format(monthIn / 100)}
          toneClass="text-[var(--good)]"
        />
        <Stat
          label="Saiu no mês"
          value={brl.format(monthOut / 100)}
          toneClass="text-[var(--bad)]"
        />
        <Stat
          label="Gasto em anúncios no mês"
          value={brl.format(monthAds / 100)}
          toneClass="text-[var(--info)]"
        />
        <Stat
          label="Verba de clientes no mês"
          value={brl.format(monthVerba / 100)}
          sub="verba movimentada para os clientes"
          toneClass="text-[#fb923c]"
        />
      </div>

      {monthByCategory.length > 0 && (
        <Panel title="Mês por categoria" titleClassName="text-[#c084fc]">
          <div className="flex flex-wrap gap-2">
            {monthByCategory.map((x) => (
              <span
                key={x.category}
                className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-bold text-[var(--dim)]"
              >
                {BUDGET_CATEGORIES[x.category]} · {brl.format(x.total / 100)}
              </span>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Novo lançamento">
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="b-label">Descrição</label>
            <input
              id="b-label"
              {...FIELDS.addBudgetEntry.label}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex.: Impulsionamento — cliente X"
            />
          </div>
          <div>
            <label htmlFor="b-kind">Tipo</label>
            <select
              id="b-kind"
              value={kind}
              onChange={(e) => {
                const k = e.target.value as BudgetEntry["kind"];
                setKind(k);
                setCategory(k === "receita" ? "receita" : "despesa");
              }}
            >
              <option value="despesa">Despesa</option>
              <option value="receita">Receita</option>
            </select>
          </div>
          <div>
            <label htmlFor="b-category">Categoria</label>
            <select
              id="b-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as BudgetEntry["category"])}
            >
              {Object.entries(BUDGET_CATEGORIES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="b-amount">Valor (R$)</label>
            <input
              id="b-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ""))}
              placeholder="Ex.: 50"
            />
          </div>
          <div>
            <label htmlFor="b-date">Data</label>
            <input
              id="b-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="b-client">Cliente (opcional)</label>
            <input
              id="b-client"
              {...FIELDS.addBudgetEntry.clientName}
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <button type="submit" className={btnPrimary} disabled={add.isPending}>
              <Plus size={16} /> Lançar
            </button>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <FormError message={formError} />
          </div>
        </form>
      </Panel>

      <Panel title="Lançamentos">
        {entries.length === 0 ? (
          <EmptyNote>
            Nenhum lançamento ainda. Registre aqui a verba de impulsionamento, as despesas
            e as receitas dos clientes conforme forem acontecendo — tudo fica categorizado.
          </EmptyNote>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {entries.map((e) => (
              <li key={e.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{e.label}</p>
                  <p className="text-sm text-[var(--dim)]">
                    {fmtDate(e.date)}
                    {e.clientName && ` · ${e.clientName}`}
                  </p>
                  <span className="mt-1 inline-block rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">
                    {BUDGET_CATEGORIES[e.category]}
                  </span>
                </div>
                <p
                  className={`font-display text-base font-extrabold tabular-nums ${
                    e.kind === "receita" ? "text-[var(--good)]" : "text-[#fb923c]"
                  }`}
                >
                  {e.kind === "receita" ? "+" : "−"} {brl.format(e.amountCents / 100)}
                </p>
                <button
                  type="button"
                  className={btnIcon}
                  aria-label={`Excluir lançamento ${e.label}`}
                  onClick={() => remove.mutate(e.id)}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}


/* -------------------------------- Kanban -------------------------------- */
/* A cor de cada coluna é a "saúde" da tarefa: A Fazer vermelho, Em
   Andamento laranja, Em Revisão cinza, Aprovado azul, Concluído verde.
   A cor pinta o cabeçalho da coluna E cada cartão de tarefa — e muda
   junto quando a tarefa é arrastada para outra coluna. Sem sombreado
   amarelo dentro do quadro: a cor do cartão é a cor da sua coluna. */

const TASK_COLUMNS: { id: Task["column"]; label: string; color: string }[] = [
  { id: "a_fazer", label: "A Fazer", color: "#f87171" },
  { id: "em_andamento", label: "Em Andamento", color: "#fb923c" },
  { id: "em_revisao", label: "Em Revisão", color: "#9ca3af" },
  { id: "aprovado", label: "Aprovado", color: "#60a5fa" },
  { id: "concluido", label: "Concluído", color: "#4ade80" },
];

const TASK_COLUMN_COLOR = new Map<Task["column"], string>(
  TASK_COLUMNS.map((c) => [c.id, c.color]),
);

/** Quantos dias a tarefa está em atividade: dias corridos de
 * calendário (America/Sao_Paulo) entre o dia da criação e hoje —
 * criada hoje = "hoje", amanhã = "há 1 dia", e assim por diante.
 * Sem prazo definido por ninguém: a contagem anda sozinha. */
function taskAgeLabel(createdAtIso: string): string {
  const dayFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const createdDay = dayFmt.format(new Date(createdAtIso));
  const today = dayFmt.format(new Date());
  const diff = Math.round(
    (new Date(`${today}T12:00:00`).getTime() -
      new Date(`${createdDay}T12:00:00`).getTime()) /
      86_400_000,
  );
  if (diff <= 0) return "hoje";
  if (diff === 1) return "há 1 dia";
  return `há ${diff} dias`;
}

type DragState = {
  task: Task;
  x: number;
  y: number;
  width: number;
  over: Task["column"] | null;
};

function KanbanView() {
  const queryClient = useQueryClient();
  const data = useQuery({ queryKey: ["tasks"], queryFn: () => api.listTasks({}), ...autoRefresh });
  const clients = useQuery({
    queryKey: ["clients"],
    queryFn: () => api.listClients({}),
    ...autoRefresh,
  });
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [taskClient, setTaskClient] = useState("");
  const [search, setSearch] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<{
    task: Task;
    startX: number;
    startY: number;
    width: number;
    active: boolean;
    over: Task["column"] | null;
  } | null>(null);

  // O seletor de cliente da nova tarefa lista só os clientes ATIVOS
  // (status "ativo" da Entrada de Cliente) — hoje, o Felipe Lopes.
  const activeClients = (clients.data?.clients ?? []).filter(
    (c) => c.status === "ativo",
  );

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const add = useMutation({
    mutationFn: () =>
      api.addTask({
        title: title.trim(),
        notes: notes.trim(),
        clientName: taskClient.trim(),
      }),
    onSuccess: () => {
      setTitle("");
      setNotes("");
      setTaskClient("");
      setFormError(null);
      invalidate();
    },
    onError: () => setFormError("Não foi possível criar a tarefa."),
  });

  const move = useMutation({
    mutationFn: (args: { id: string; column: Task["column"] }) => api.moveTask(args),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteTask({ id }),
    onSuccess: invalidate,
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError("Dê um título à tarefa.");
      return;
    }
    add.mutate();
  };

  /* Arrastar e soltar de verdade: clicar no cartão e arrastar com o
     mouse (ou o dedo). Um fantasma do cartão segue o ponteiro com uma
     leve inclinação/escala, a coluna sob o ponteiro acende na cor
     dela, e ao soltar a tarefa muda de coluna (e de cor). */
  const onCardPointerDown = (e: ReactPointerEvent<HTMLElement>, task: Task) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      task,
      startX: e.clientX,
      startY: e.clientY,
      width: rect.width,
      active: false,
      over: null,
    };

    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) < 6) return;
        d.active = true;
      }
      const el = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest<HTMLElement>("[data-kanban-column]");
      const over = el?.dataset.kanbanColumn;
      d.over =
        over === "a_fazer" ||
        over === "em_andamento" ||
        over === "em_revisao" ||
        over === "aprovado" ||
        over === "concluido"
          ? over
          : null;
      setDrag({
        task: d.task,
        x: ev.clientX,
        y: ev.clientY,
        width: d.width,
        over: d.over,
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (d?.active && d.over && d.over !== d.task.column) {
        move.mutate({ id: d.task.id, column: d.over });
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const tasks = data.data?.tasks ?? [];
  const query = search.trim().toLowerCase();
  const visibleTasks = query
    ? tasks.filter(
        (t) =>
          t.title.toLowerCase().includes(query) ||
          t.clientName.toLowerCase().includes(query) ||
          t.notes.toLowerCase().includes(query),
      )
    : tasks;

  const ghostColor = drag
    ? (TASK_COLUMN_COLOR.get(drag.over ?? drag.task.column) ?? "#9ca3af")
    : "#9ca3af";

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Nova tarefa">
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="t-title">Título</label>
            <input
              id="t-title"
              {...FIELDS.addTask.title}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Criar campanha do cliente X"
            />
          </div>
          <div>
            <label htmlFor="t-client">Cliente</label>
            <select
              id="t-client"
              value={taskClient}
              onChange={(e) => setTaskClient(e.target.value)}
            >
              <option value="">Selecione o cliente</option>
              {activeClients.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button type="submit" className={btnPrimary} disabled={add.isPending}>
              <Plus size={16} /> Nova tarefa
            </button>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label htmlFor="t-notes">Detalhes</label>
            <input
              id="t-notes"
              {...FIELDS.addTask.notes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <FormError message={formError} />
          </div>
        </form>
      </Panel>

      <div>
        <label htmlFor="k-search">Buscar por cliente ou tarefa</label>
        <input
          id="k-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Ex.: nome do cliente — filtra os cartões do quadro"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {TASK_COLUMNS.map((col) => {
          const colTasks = visibleTasks.filter((t) => t.column === col.id);
          const isOver = drag !== null && drag.over === col.id && drag.task.column !== col.id;
          return (
            <section
              key={col.id}
              data-kanban-column={col.id}
              aria-label={`Coluna ${col.label}`}
              className={`${drag ? "" : "card-lift"} rounded-[var(--radius)] border bg-[var(--surface)] p-3`}
              style={{
                borderColor: isOver ? col.color : "var(--border)",
                boxShadow: isOver
                  ? `0 0 0 2px ${col.color}, 0 0 24px ${col.color}55`
                  : `0 0 0 1px ${col.color}30`,
              }}
            >
              <h2
                className="font-display flex items-center justify-between text-sm font-bold uppercase tracking-wide"
                style={{ color: col.color }}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: col.color }}
                    aria-hidden
                  />
                  {col.label}
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-xs tabular-nums"
                  style={{ backgroundColor: `${col.color}26`, color: col.color }}
                >
                  {colTasks.length}
                </span>
              </h2>
              <div className="mt-3 flex flex-col gap-2">
                {colTasks.length === 0 && (
                  <p className="py-3 text-center text-xs text-[var(--dim)]">Nada aqui.</p>
                )}
                {colTasks.map((t) => {
                  const color = TASK_COLUMN_COLOR.get(t.column) ?? "#9ca3af";
                  const isDragging = drag?.task.id === t.id;
                  return (
                    <article
                      key={t.id}
                      onPointerDown={(e) => onCardPointerDown(e, t)}
                      aria-label={`Tarefa: ${t.title}. Arraste para mover de coluna.`}
                      className={`touch-none select-none rounded-lg border bg-[var(--surface-2)] p-3 ${
                        isDragging
                          ? "opacity-40"
                          : "card-lift cursor-grab active:cursor-grabbing"
                      }`}
                      style={{
                        borderColor: color,
                        boxShadow: `0 0 0 1px ${color}59, 0 0 14px ${color}30`,
                      }}
                    >
                      <p className="text-sm font-semibold">{t.title}</p>
                      {t.clientName && (
                        <p
                          className="mt-1 inline-block rounded-full bg-[var(--bg)] px-2 py-0.5 text-xs font-bold"
                          style={{ color }}
                        >
                          cliente: {t.clientName}
                        </p>
                      )}
                      {t.notes && (
                        <p className="mt-1 text-xs text-[var(--dim)]">{t.notes}</p>
                      )}
                      <div className="mt-2 flex items-center gap-1.5">
                        <span
                          className="rounded-full px-2 py-0.5 text-xs font-semibold"
                          style={{ backgroundColor: `${color}26`, color }}
                        >
                          {taskAgeLabel(t.createdAt)}
                        </span>
                        <span className="flex-1" />
                        <button
                          type="button"
                          className={btnIcon}
                          aria-label={`Excluir tarefa ${t.title}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => remove.mutate(t.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <p className="flex items-center gap-2 text-xs text-[var(--dim)]">
        <ClipboardList size={13} /> As tarefas abertas também aparecem em “Tarefas pendentes”
        no Dashboard.
      </p>

      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-50 rounded-lg border bg-[var(--surface-2)] p-3"
          style={{
            width: drag.width,
            transform: `translate(${drag.x - drag.width / 2}px, ${drag.y - 24}px) rotate(2deg) scale(1.03)`,
            borderColor: ghostColor,
            boxShadow: `0 0 0 1px ${ghostColor}, 0 18px 36px rgba(0, 0, 0, 0.55)`,
          }}
        >
          <p className="text-sm font-semibold">{drag.task.title}</p>
          {drag.task.clientName && (
            <p className="mt-1 text-xs font-bold" style={{ color: ghostColor }}>
              cliente: {drag.task.clientName}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/* --------------------------------- Logs --------------------------------- */

function LogsView() {
  const queryClient = useQueryClient();
  const data = useQuery({
    queryKey: ["logs", 100],
    queryFn: () => api.listLogs({ limit: 100 }),
    ...autoRefresh,
  });
  const [text, setText] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: () => api.addLog({ text: text.trim() }),
    onSuccess: () => {
      setText("");
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: () => setFormError("Não foi possível registrar o log."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setFormError("Escreva o que aconteceu antes de registrar.");
      return;
    }
    add.mutate();
  };

  const logs = data.data?.logs ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Registrar no log">
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="log-text">O que aconteceu</label>
            <input
              id="log-text"
              {...FIELDS.addLog.text}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ex.: Conta restrita no Instagram às 15h15"
            />
          </div>
          <div className="flex items-end">
            <button type="submit" className={btnPrimary} disabled={add.isPending}>
              <Plus size={16} /> Registrar
            </button>
          </div>
        </form>
        <FormError message={formError} />
      </Panel>

      <Panel title="Histórico de atividades" titleClassName="text-[var(--bad)]">
        {logs.length === 0 ? (
          <EmptyNote>Nenhum log ainda.</EmptyNote>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--border)]">
            {logs.map((l) => (
              <li key={l.id} className="py-3">
                <p className="text-sm">{l.text}</p>
                <p className="text-xs text-[var(--dim)]">
                  {new Date(l.createdAt).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  · {l.kind}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/* -------------------------------- Equipe -------------------------------- */

const TEAM_GLOW: Record<TeamColor, string> = {
  azul: "team-glow-azul",
  verde: "team-glow-verde",
  padrao: "card-glow",
};

const TEAM_COLOR_LABEL: Record<TeamColor, string> = {
  azul: "Azul",
  verde: "Verde",
  padrao: "Padrão (âmbar)",
};

function memberInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

function EquipeView() {
  const queryClient = useQueryClient();
  const data = useQuery({ queryKey: ["team"], queryFn: () => api.listTeam({}), ...autoRefresh });
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editColor, setEditColor] = useState<TeamColor>("padrao");
  const [editError, setEditError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // Prévia local imediata da foto escolhida: o card mostra na hora a foto
  // que a pessoa selecionou (object URL do arquivo) enquanto o envio vai
  // ao servidor; quando a lista volta com a URL nova da foto, a prévia é
  // descartada. Sem isso, o card continuava mostrando a foto antiga até
  // o refetch terminar.
  const [photoPreview, setPhotoPreview] = useState<{
    id: string;
    url: string;
    forUrl: string | null;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoTargetRef = useRef<string | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["team"] });

  const add = useMutation({
    mutationFn: () => api.addTeamMember({ name: name.trim(), role: role.trim() }),
    onSuccess: () => {
      setName("");
      setRole("");
      setFormError(null);
      invalidate();
    },
    onError: () => setFormError("Não foi possível adicionar o membro."),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteTeamMember({ id }),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async () =>
      editingId != null
        ? await api.updateTeamMember({
            id: editingId,
            name: editName.trim(),
            role: editRole.trim(),
            color: editColor,
          })
        : { ok: true as const },
    onSuccess: () => {
      setEditingId(null);
      setEditError(null);
      invalidate();
    },
    onError: () => setEditError("Não foi possível salvar as alterações."),
  });

  const setPhoto = useMutation({
    mutationFn: async (args: { id: string; dataBase64: string; mimeType: string }) =>
      await api.setTeamMemberPhoto(args),
    onSuccess: () => {
      setPhotoError(null);
      invalidate();
    },
    onError: (error) => {
      setPhotoPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
      setPhotoError(
        error instanceof Error ? error.message : "Não foi possível enviar a foto.",
      );
    },
  });

  const removePhoto = useMutation({
    mutationFn: (id: string) => api.removeTeamMemberPhoto({ id }),
    onSuccess: (_data, id) => {
      setPhotoPreview((prev) => {
        if (prev && prev.id === id) {
          URL.revokeObjectURL(prev.url);
          return null;
        }
        return prev;
      });
      invalidate();
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Informe o nome do membro da equipe.");
      return;
    }
    add.mutate();
  };

  const startEdit = (m: TeamMember) => {
    setEditingId(m.id);
    setEditName(m.name);
    setEditRole(m.role);
    setEditColor(m.color);
    setEditError(null);
  };

  const onEditSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      setEditError("Informe o nome do membro da equipe.");
      return;
    }
    update.mutate();
  };

  const pickPhoto = (id: string) => {
    photoTargetRef.current = id;
    fileInputRef.current?.click();
  };

  const onPhotoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const id = photoTargetRef.current;
    if (!file || id == null) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      setPhotoError("Formato de foto não suportado: use JPG, PNG, WebP ou GIF.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoError("A foto é muito grande: use uma imagem de até 10 MB.");
      return;
    }
    // Mostra a foto escolhida imediatamente, antes de o envio terminar.
    const current = (data.data?.members ?? []).find((m) => m.id === id);
    setPhotoPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return { id, url: URL.createObjectURL(file), forUrl: current?.photoUrl ?? null };
    });
    setPhotoError(null);
    const { dataBase64, mimeType } = await fileToBase64(file);
    setPhoto.mutate({ id, dataBase64, mimeType });
  };

  const members = data.data?.members ?? [];

  // Quando a URL nova da foto chega do servidor, a prévia local já
  // cumpriu o papel: libera o object URL e volta a mostrar a do servidor.
  useEffect(() => {
    if (!photoPreview) return;
    const member = members.find((m) => m.id === photoPreview.id);
    if (!member || member.photoUrl !== photoPreview.forUrl) {
      URL.revokeObjectURL(photoPreview.url);
      setPhotoPreview(null);
    }
  }, [members, photoPreview]);

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        aria-label="Enviar foto do membro da equipe"
        onChange={onPhotoFile}
      />
      <Panel title="Adicionar membro">
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="tm-name">Nome</label>
            <input
              id="tm-name"
              {...FIELDS.addTeamMember.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="tm-role">Função</label>
            <input
              id="tm-role"
              {...FIELDS.addTeamMember.role}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Ex.: Gestor de tráfego"
            />
          </div>
          <div className="flex items-end">
            <button type="submit" className={btnPrimary} disabled={add.isPending}>
              <Plus size={16} /> Adicionar
            </button>
          </div>
          <div className="sm:col-span-3">
            <FormError message={formError} />
          </div>
        </form>
      </Panel>

      <Panel title="Equipe">
        <FormError message={photoError} />
        {members.length === 0 ? (
          <EmptyNote>Nenhum membro cadastrado.</EmptyNote>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {members.map((m) => {
              // Enquanto o envio não volta do servidor (photoUrl ainda é o
              // antigo), mostra a prévia local da foto escolhida; quando a
              // URL nova chega, ela assume e a prévia é liberada.
              const previewActive =
                photoPreview != null &&
                photoPreview.id === m.id &&
                m.photoUrl === photoPreview.forUrl;
              const shownPhotoUrl = previewActive ? photoPreview.url : m.photoUrl;
              return (
              <li
                key={m.id}
                className={`card-lift rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] p-4 ${TEAM_GLOW[m.color]}`}
              >
                <div className="flex items-start gap-3">
                  {shownPhotoUrl ? (
                    <img
                      src={shownPhotoUrl}
                      alt={`Foto de ${m.name}`}
                      className="h-14 w-14 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-display text-base font-extrabold text-[var(--on-accent)]">
                      {memberInitials(m.name)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold">{m.name}</p>
                    {m.role && <p className="text-sm text-[var(--dim)]">{m.role}</p>}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className={btnIcon}
                      aria-label={`Adicionar ou trocar a foto de ${m.name}`}
                      onClick={() => pickPhoto(m.id)}
                      disabled={setPhoto.isPending}
                    >
                      <Camera size={15} />
                    </button>
                    <button
                      type="button"
                      className={btnIcon}
                      aria-label={`Editar ${m.name}`}
                      onClick={() => startEdit(m)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className={btnIcon}
                      aria-label={`Remover ${m.name} da equipe`}
                      onClick={() => remove.mutate(m.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                {m.photoUrl && (
                  <button
                    type="button"
                    className="mt-2 text-xs font-semibold text-[var(--dim)] underline"
                    aria-label={`Remover a foto de ${m.name}`}
                    onClick={() => removePhoto.mutate(m.id)}
                  >
                    Remover foto
                  </button>
                )}
                {editingId === m.id && (
                  <form onSubmit={onEditSubmit} className="mt-4 flex flex-col gap-3 border-t border-[var(--border)] pt-4">
                    <div>
                      <label htmlFor={`tm-edit-name-${m.id}`}>Nome</label>
                      <input
                        id={`tm-edit-name-${m.id}`}
                        {...FIELDS.updateTeamMember.name}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor={`tm-edit-role-${m.id}`}>Função</label>
                      <input
                        id={`tm-edit-role-${m.id}`}
                        {...FIELDS.updateTeamMember.role}
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value)}
                        placeholder="Ex.: CEO da KPower"
                      />
                    </div>
                    <div>
                      <label htmlFor={`tm-edit-color-${m.id}`}>Cor do card</label>
                      <select
                        id={`tm-edit-color-${m.id}`}
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value as TeamColor)}
                      >
                        {(Object.keys(TEAM_COLOR_LABEL) as TeamColor[]).map((c) => (
                          <option key={c} value={c}>
                            {TEAM_COLOR_LABEL[c]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <FormError message={editError} />
                    <div className="flex gap-2">
                      <button type="submit" className={btnPrimary} disabled={update.isPending}>
                        <Check size={16} /> Salvar
                      </button>
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={() => setEditingId(null)}
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}
              </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
