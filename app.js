/* Painel Operacional KPower — versão Vercel + Supabase
   Nenhuma chave fica no código. A URL e a chave publicável (anon) vêm de
   config.js, gerado na Vercel a partir das variáveis de ambiente
   NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (ver build.js).
   Nunca cole aqui a chave secreta (service_role / sb_secret_). */
let sb = null;
let S = { clients: [], tasks: [], recharges: [], settings: [], budget: [], followups: [], team: [], logs: [], daily: [], monthly: [], campaigns: [] };
let currentTab = 'dashboard';
let clientFilter = 'all';
let selectedRechargeClient = null;

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtBRL(cents) { return (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function fmtDate(d) { if (!d) return '—'; return new Date(d + 'T12:00:00').toLocaleDateString('pt-BR'); }
function todayStr() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function daysActive(createdAt) {
  const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / 86400000);
  if (days <= 0) return 'hoje';
  if (days === 1) return 'há 1 dia';
  return 'há ' + days + ' dias';
}
function show(id, on) { document.getElementById(id).style.display = on ? '' : 'none'; }
function showError(msg) { const b = document.getElementById('error-banner'); b.textContent = msg; b.style.display = ''; }
function hideError() { document.getElementById('error-banner').style.display = 'none'; }

function getConfig() {
  const fromBuild = (window.__SUPABASE_URL && window.__SUPABASE_URL !== '__NEXT_PUBLIC_SUPABASE_URL__') ? window.__SUPABASE_URL : '';
  const fromBuildKey = (window.__SUPABASE_ANON_KEY && window.__SUPABASE_ANON_KEY !== '__NEXT_PUBLIC_SUPABASE_ANON_KEY__') ? window.__SUPABASE_ANON_KEY : '';
  return {
    url: fromBuild || localStorage.getItem('kpower_supabase_url') || '',
    key: fromBuildKey || localStorage.getItem('kpower_supabase_key') || ''
  };
}

async function init() {
  const cfg = getConfig();
  if (!cfg.url || !cfg.key) { show('setup-screen', true); return; }
  if (!window.supabase) { showError('Não foi possível carregar o cliente do Supabase (CDN). Verifique a internet e recarregue.'); return; }
  sb = window.supabase.createClient(cfg.url, cfg.key);
  const { data } = await sb.auth.getSession();
  if (!data.session) { show('auth-screen', true); return; }
  await enterApp(data.session.user);
}

async function enterApp(user) {
  show('auth-screen', false); show('setup-screen', false); show('app', true);
  document.getElementById('user-email').textContent = user.email || '';
  await loadAll();
  setInterval(loadAll, 30000);
}

async function loadAll() {
  if (!sb) return;
  document.getElementById('loading').textContent = 'Carregando dados do Supabase…';
  try {
    const [c, t, r, rs, b, f, tm, lg, d, m, cp] = await Promise.all([
      sb.from('clients').select('*').order('created_at', { ascending: true }),
      sb.from('tasks').select('*').order('created_at', { ascending: true }),
      sb.from('recharges').select('*').order('recharge_date', { ascending: false }),
      sb.from('recharge_settings').select('*'),
      sb.from('budget_entries').select('*').order('entry_date', { ascending: false }),
      sb.from('followups').select('*').order('created_at', { ascending: true }),
      sb.from('team_members').select('*').order('created_at', { ascending: true }),
      sb.from('activity_log').select('*').order('created_at', { ascending: false }),
      sb.from('daily_prospection').select('*').order('prospection_date', { ascending: false }),
      sb.from('monthly_prospection').select('*').order('month', { ascending: true }),
      sb.from('campaigns').select('*').order('created_at', { ascending: true })
    ]);
    const firstErr = [c, t, r, rs, b, f, tm, lg, d, m, cp].find(x => x.error);
    if (firstErr) throw firstErr.error;
    S = { clients: c.data || [], tasks: t.data || [], recharges: r.data || [], settings: rs.data || [], budget: b.data || [], followups: f.data || [], team: tm.data || [], logs: lg.data || [], daily: d.data || [], monthly: m.data || [], campaigns: cp.data || [] };
    hideError();
    document.getElementById('loading').textContent = '';
    renderAll();
  } catch (e) {
    document.getElementById('loading').textContent = '';
    showError('Erro ao ler o Supabase: ' + (e.message || e) + '\nConfira se as tabelas existem (schema.sql já rodado) e se o login foi feito.');
  }
}

async function logAction(text, kind) {
  try { await sb.from('activity_log').insert({ action: text, kind: kind || 'sistema', detail: '' }); } catch (e) { /* log é opcional */ }
}

/* ---------- navegação ---------- */
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTab = btn.dataset.tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.getElementById('tab-' + currentTab).classList.add('active');
    renderAll();
  });
});

/* ---------- render geral ---------- */
function renderAll() {
  renderDashboard(); renderProspeccao(); renderEntrada(); renderContratos(); renderOrcamento(); renderClientes(); renderKanban(); renderRecarga(); renderLogs(); renderEquipe();
  const sel = document.getElementById('task-client');
  const cur = sel.value;
  sel.innerHTML = '<option value="">Sem cliente</option>' + S.clients.filter(c => c.status === 'ativo').map(c => '<option value="' + c.id + '">' + esc(c.name) + '</option>').join('');
  sel.value = cur;
}

function expiringClients() {
  const now = new Date(); const limit = new Date(now.getTime() + 30 * 86400000);
  return S.clients.filter(c => c.expiry_date && !['inativo', 'churn'].includes(c.status) && new Date(c.expiry_date + 'T12:00:00') <= limit);
}
function openTasks() {
  const now = Date.now();
  return S.tasks.filter(t => {
    if (t.status !== 'concluido') return true;
    if (!t.completed_at) return true;
    return (now - new Date(t.completed_at).getTime()) < 48 * 3600000;
  });
}

/* ---------- DASHBOARD ---------- */
function renderDashboard() {
  const active = S.clients.filter(c => c.status === 'ativo');
  const labor = active.reduce((s, c) => s + (c.labor_fee_cents || 0), 0);
  const receitas = S.budget.filter(b => b.type === 'receita').reduce((s, b) => s + (b.amount_cents || 0), 0);
  const despesas = S.budget.filter(b => b.type === 'despesa').reduce((s, b) => s + (b.amount_cents || 0), 0);
  document.getElementById('d-active').textContent = active.length;
  document.getElementById('d-expiring').textContent = expiringClients().length;
  document.getElementById('d-revenue').textContent = fmtBRL(labor + receitas - despesas);
  const open = openTasks();
  document.getElementById('d-tasks').textContent = open.length;
  document.getElementById('d-task-list').innerHTML = open.length
    ? open.map(t => '<div><b>' + esc(t.title) + '</b> — ' + esc(daysActive(t.created_at)) + (t.notes ? '<br><span class="muted">' + esc(t.notes) + '</span>' : '') + '</div>').join('')
    : '<div class="muted">Nenhuma tarefa pendente.</div>';
  // Growth Rate — quantidades reais por mês (jul–dez/2026)
  const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  const labels = { '2026-07': 'jul/26', '2026-08': 'ago/26', '2026-09': 'set/26', '2026-10': 'out/26', '2026-11': 'nov/26', '2026-12': 'dez/26' };
  const rows = months.map(mo => {
    const entered = S.clients.filter(c => c.start_date && c.start_date.startsWith(mo)).length;
    const prospected = S.monthly.filter(p => p.month === mo).reduce((s, p) => s + (p.count || 0), 0);
    const ads = S.budget.filter(b => b.type === 'despesa' && b.category === 'Anúncios' && !b.client_id && b.entry_date && b.entry_date.startsWith(mo)).reduce((s, b) => s + (b.amount_cents || 0), 0);
    return { mo, label: labels[mo], entered, prospected, ads };
  });
  const nov = rows.find(r => r.mo === '2026-11'), dez = rows.find(r => r.mo === '2026-12');
  document.getElementById('d-growth-badge').textContent = 'Em queda: clientes que entraram — ' + dez.entered + ' em dez/26 contra ' + nov.entered + ' em nov/26';
  document.getElementById('d-growth').innerHTML = '<table class="growth-table"><tr><th>Mês</th><th title="Clientes que entraram">Clientes</th><th title="Prospectados no mês">Prospectados</th><th title="Investimentos em anúncios da KPower">Anúncios KPower</th></tr>' +
    rows.map(r => '<tr><td>' + r.label + '</td><td class="blue">' + r.entered + '</td><td>' + r.prospected + '</td><td class="green">' + fmtBRL(r.ads) + '</td></tr>').join('') + '</table>';
}

/* ---------- PROSPECÇÃO ---------- */
function renderProspeccao() {
  const today = todayStr();
  const todayCount = S.daily.filter(d => d.prospection_date === today).reduce((s, d) => s + (d.count || 0), 0);
  document.getElementById('p-today').textContent = todayCount;
  const pending = S.followups.filter(f => f.status === 'pendente');
  document.getElementById('p-followup').textContent = pending.length;
  const byAcc = {};
  S.monthly.forEach(p => { byAcc[p.account] = (byAcc[p.account] || 0) + (p.count || 0); });
  document.getElementById('p-by-account').innerHTML = Object.keys(byAcc).length
    ? Object.entries(byAcc).map(([a, n]) => '<div style="color:' + (a === 'kaykyfarias_' ? 'var(--blue)' : 'var(--orange)') + '"><b>' + (a === 'kaykyfarias_' ? 'Kayky Farias' : a === 'kpowerassessoria' ? 'KPower Assessoria' : esc(a)) + '</b>: ' + n + '</div>').join('')
    : '<div class="muted">Sem dados.</div>';
  const cities = S.campaigns.filter(c => (c.sent || 0) > 0);
  document.getElementById('p-cities').innerHTML = cities.length ? cities.map(c => '<span class="chip">' + esc(c.name) + ' — ' + c.sent + '/' + c.total + '</span>').join('') : '<span class="muted">Nenhuma cidade captada ainda.</span>';
  const byDay = {};
  S.daily.forEach(d => { (byDay[d.prospection_date] = byDay[d.prospection_date] || []).push(d); });
  document.getElementById('p-history').innerHTML = Object.keys(byDay).sort().reverse().map(date => {
    const parts = byDay[date].map(d => (d.account === 'geral' ? 'geral' : '@' + d.account) + ': ' + d.count).join(' · ');
    const total = byDay[date].reduce((s, d) => s + (d.count || 0), 0);
    return '<div><b>' + fmtDate(date) + '</b> — ' + total + ' <span class="muted">(' + esc(parts) + ')</span></div>';
  }).join('') || '<div class="muted">Sem histórico.</div>';
  const catLabel = { interesse: 'Interesse — responder de verdade', sumiu: 'Respondeu e sumiu', aguardando: 'Aguardando nossa resposta', whatsapp: 'Foi para o WhatsApp' };
  document.getElementById('p-followup-list').innerHTML = pending.length
    ? pending.map(f => '<div><span class="followup-cat ' + esc(f.category || 'aguardando') + '">' + esc(catLabel[f.category] || f.category || 'Aguardando nossa resposta') + '</span> — <b>' + esc(f.handle || '') + '</b> ' + esc(f.name || '') + (f.city ? ' (' + esc(f.city) + ')' : '') + (f.observation ? '<br><span class="muted">' + esc(f.observation) + '</span>' : '') + ' <button class="btn-ghost small" onclick="window.__doneFollowup(\'' + f.id + '\')">Concluir</button> <button class="btn-ghost small" onclick="window.__delFollowup(\'' + f.id + '\')">Remover</button></div>').join('')
    : '<div class="muted">Ninguém em follow-up no momento.</div>';
}
window.__doneFollowup = async (id) => { await sb.from('followups').update({ status: 'concluido' }).eq('id', id); await loadAll(); };
window.__delFollowup = async (id) => { if (confirm('Remover do follow-up?')) { await sb.from('followups').delete().eq('id', id); await loadAll(); } };

/* ---------- ENTRADA / CONTRATOS ---------- */
function renderEntrada() {
  const active = S.clients.filter(c => c.status === 'ativo');
  document.getElementById('e-total').textContent = S.clients.length;
  document.getElementById('e-active').textContent = active.length;
  document.getElementById('e-labor').textContent = fmtBRL(active.reduce((s, c) => s + (c.labor_fee_cents || 0), 0));
  document.getElementById('e-list').innerHTML = S.clients.map(c =>
    '<div><b>' + esc(c.name) + '</b> ' + esc(c.handle ? '@' + c.handle : '') + ' — ' + esc(c.city || '') + ' · ' + esc(c.status) + ' · vencimento ' + fmtDate(c.expiry_date) + ' · anúncios ' + fmtBRL(c.monthly_ads_cents) + ' · mão de obra ' + fmtBRL(c.labor_fee_cents) +
    ' <button class="btn-ghost small" onclick="window.__editClient(\'' + c.id + '\')">Editar</button> <button class="btn-ghost small" onclick="window.__delClient(\'' + c.id + '\')">Excluir</button></div>'
  ).join('') || '<div class="muted">Nenhum cliente cadastrado.</div>';
}
window.__editClient = (id) => {
  const c = S.clients.find(x => x.id === id); if (!c) return;
  const f = document.getElementById('form-client');
  f.id.value = c.id; f.name.value = c.name || ''; f.handle.value = c.handle || ''; f.city.value = c.city || '';
  f.start_date.value = c.start_date || ''; f.expiry_date.value = c.expiry_date || ''; f.status.value = c.status || 'ativo';
  f.health.value = c.health || 'bom'; f.monthly_ads.value = (c.monthly_ads_cents || 0) / 100; f.labor_fee.value = (c.labor_fee_cents || 0) / 100;
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
window.__delClient = async (id) => { if (confirm('Excluir este cliente?')) { await sb.from('clients').delete().eq('id', id); await loadAll(); } };

function renderContratos() {
  const total = S.clients.length;
  const active = S.clients.filter(c => c.status === 'ativo').length;
  const expiring = expiringClients().length;
  const expired = S.clients.filter(c => c.status === 'vencido' || (c.expiry_date && new Date(c.expiry_date + 'T12:00:00') < new Date() && !['inativo', 'churn'].includes(c.status) && !expiringClients().includes(c))).length;
  const churn = S.clients.filter(c => c.status === 'churn').length;
  document.getElementById('c-total').textContent = total;
  document.getElementById('c-active').textContent = active;
  document.getElementById('c-expiring').textContent = expiring;
  document.getElementById('c-expired').textContent = expired;
  document.getElementById('c-churn').textContent = churn;
  const max = Math.max(1, total, active, expiring, expired, churn);
  const bar = (label, n, cls) => '<div><span class="bar-label">' + label + '</span><div class="bar ' + cls + '" style="width:' + Math.round(n / max * 100) + '%"></div><b>' + n + '</b></div>';
  document.getElementById('c-chart').innerHTML = bar('Total', total, 'blue') + bar('Ativos', active, '') + bar('Vencendo', expiring, '') + bar('Vencidos', expired, '') + bar('Churn', churn, 'darkred');
}

/* ---------- ORÇAMENTO ---------- */
function renderOrcamento() {
  const mo = todayStr().slice(0, 7);
  const inM = S.budget.filter(b => b.type === 'receita' && b.entry_date && b.entry_date.startsWith(mo)).reduce((s, b) => s + (b.amount_cents || 0), 0);
  const outM = S.budget.filter(b => b.type === 'despesa' && b.entry_date && b.entry_date.startsWith(mo)).reduce((s, b) => s + (b.amount_cents || 0), 0);
  const adsM = S.budget.filter(b => b.type === 'despesa' && b.category === 'Anúncios' && b.entry_date && b.entry_date.startsWith(mo)).reduce((s, b) => s + (b.amount_cents || 0), 0);
  const clientBudget = S.clients.reduce((s, c) => s + (c.ad_spend_cents || 0), 0);
  document.getElementById('o-in').textContent = fmtBRL(inM);
  document.getElementById('o-out').textContent = fmtBRL(outM);
  document.getElementById('o-ads').textContent = fmtBRL(adsM);
  document.getElementById('o-client-budget').textContent = fmtBRL(clientBudget);
  const byCat = {};
  S.budget.filter(b => b.entry_date && b.entry_date.startsWith(mo)).forEach(b => {
    const k = (b.type === 'receita' ? 'Receita' : 'Despesa') + ' — ' + (b.category || 'Sem categoria');
    byCat[k] = (byCat[k] || 0) + (b.amount_cents || 0);
  });
  document.getElementById('o-by-category').innerHTML = Object.keys(byCat).length
    ? Object.entries(byCat).map(([k, v]) => '<div><span style="color:' + (k.startsWith('Receita') ? 'var(--green)' : 'var(--orange)') + '">' + esc(k) + '</span>: ' + fmtBRL(v) + '</div>').join('')
    : '<div class="muted">Nenhum lançamento neste mês.</div>';
  document.getElementById('o-list').innerHTML = S.budget.map(b =>
    '<div>' + fmtDate(b.entry_date) + ' — <b>' + esc(b.type) + '</b> · ' + esc(b.category || '') + ' · ' + fmtBRL(b.amount_cents) + ' ' + esc(b.description || '') + ' <button class="btn-ghost small" onclick="window.__delBudget(\'' + b.id + '\')">Excluir</button></div>'
  ).join('') || '<div class="muted">Nenhum lançamento.</div>';
}
window.__delBudget = async (id) => { if (confirm('Excluir este lançamento?')) { await sb.from('budget_entries').delete().eq('id', id); await loadAll(); } };

/* ---------- CLIENTES ---------- */
function renderClientes() {
  const counts = { bom: 0, observacao: 0, ruim: 0, modificacao: 0 };
  S.clients.forEach(c => { if (counts[c.health] !== undefined) counts[c.health]++; });
  const col = { bom: 'green', observacao: '', ruim: 'red', modificacao: 'blue' };
  const lbl = { bom: 'Bom', observacao: 'Em observação', ruim: 'Ruim', modificacao: 'Modificação recente' };
  document.getElementById('cl-summary').innerHTML = Object.keys(counts).map(k =>
    '<div class="card glow"><div class="card-title ' + col[k] + '">' + lbl[k] + '</div><div class="card-number ' + col[k] + '">' + counts[k] + '</div></div>').join('');
  const list = clientFilter === 'all' ? S.clients : S.clients.filter(c => c.health === clientFilter);
  document.getElementById('cl-list').innerHTML = list.map(c =>
    '<div class="client-card glow-' + esc(c.health || 'bom') + '"><b>' + esc(c.name) + '</b><br><span class="muted">' + esc(c.handle ? '@' + c.handle : '') + ' · ' + esc(c.city || '') + '</span><br><span class="badge ' + esc(c.health || 'bom') + '">' + esc(lbl[c.health] || c.health) + '</span><br><span class="muted">Vencimento: ' + fmtDate(c.expiry_date) + ' · ' + fmtBRL(c.labor_fee_cents) + '/mês</span></div>'
  ).join('') || '<div class="muted">Nenhum cliente nesta categoria.</div>';
}
document.querySelectorAll('#cl-filters button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('#cl-filters button').forEach(x => x.classList.remove('active'));
  b.classList.add('active'); clientFilter = b.dataset.filter; renderClientes();
}));

/* ---------- KANBAN ---------- */
const COLS = [['a_fazer', 'A Fazer'], ['em_andamento', 'Em Andamento'], ['em_revisao', 'Em Revisão'], ['aprovado', 'Aprovado'], ['concluido', 'Concluído']];
function renderKanban() {
  const open = openTasks();
  document.getElementById('kanban').innerHTML = COLS.map(([key, label]) => {
    const items = open.filter(t => t.status === key);
    return '<div class="kanban-col ' + key + '" data-col="' + key + '"><h3>' + label + ' (' + items.length + ')</h3>' +
      items.map(t => '<div class="task" draggable="true" data-id="' + t.id + '"><button class="task-del" onclick="window.__delTask(\'' + t.id + '\')">✕</button><b>' + esc(t.title) + '</b>' + (t.notes ? '<br><span class="muted">' + esc(t.notes) + '</span>' : '') + '<div class="task-days">' + esc(daysActive(t.createdAt || t.created_at)) + '</div></div>').join('') + '</div>';
  }).join('');
  document.querySelectorAll('.task').forEach(el => {
    el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', el.dataset.id); el.classList.add('dragging'); });
    el.addEventListener('dragend', () => el.classList.remove('dragging'));
  });
  document.querySelectorAll('.kanban-col').forEach(col => {
    col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async e => {
      e.preventDefault(); col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain'); const status = col.dataset.col;
      const patch = { status };
      if (status === 'concluido') patch.completed_at = new Date().toISOString(); else patch.completed_at = null;
      await sb.from('tasks').update(patch).eq('id', id);
      await logAction('Tarefa movida para ' + status + '.', 'kanban');
      await loadAll();
    });
  });
}
window.__delTask = async (id) => { if (confirm('Excluir esta tarefa?')) { await sb.from('tasks').delete().eq('id', id); await loadAll(); } };

/* ---------- RECARGA ---------- */
function renderRecarga() {
  document.getElementById('r-list').innerHTML = S.clients.map(c =>
    '<button class="recarga-item ' + (selectedRechargeClient === c.id ? 'selected' : '') + '" onclick="window.__selectRecharge(\'' + c.id + '\')"><span>' + esc(c.name) + '</span><b class="blue">' + fmtBRL(c.ad_spend_cents) + '</b></button>'
  ).join('') || '<div class="muted">Nenhum cliente.</div>';
  if (!selectedRechargeClient) return;
  const c = S.clients.find(x => x.id === selectedRechargeClient); if (!c) return;
  const recs = S.recharges.filter(r => r.client_id === c.id);
  const total = recs.reduce((s, r) => s + (r.amount_cents || 0), 0);
  const setting = S.settings.find(s => s.client_id === c.id);
  const daily = setting ? (setting.daily_usage_cents || 0) : 0;
  let forecastHtml = '<p class="muted">Defina o uso diário para calcular quando o orçamento acaba.</p>';
  if (daily > 0 && recs.length) {
    const last = recs[0];
    const daysSince = Math.max(0, Math.floor((Date.now() - new Date(last.recharge_date + 'T12:00:00').getTime()) / 86400000));
    const remaining = Math.max(0, total - daily * daysSince);
    const daysLeft = Math.floor(remaining / daily);
    const end = new Date(Date.now() + daysLeft * 86400000);
    const temp = daysLeft >= 10 ? 'temp-green' : daysLeft >= 7 ? 'temp-blue' : daysLeft >= 5 ? 'temp-orange' : 'temp-red';
    forecastHtml = '<p>Uso diário: <b>' + fmtBRL(daily) + '</b><br>Restante estimado: <b>' + fmtBRL(remaining) + '</b><br>Dias restantes: <b class="' + temp + '">' + daysLeft + ' dias</b><br>Orçamento acaba em: <b>' + end.toLocaleDateString('pt-BR') + '</b></p>';
  }
  document.getElementById('r-detail').innerHTML =
    '<div class="card-title">' + esc(c.name) + '</div>' +
    '<h3>Histórico de recargas — <span class="green">' + fmtBRL(total) + '</span></h3>' +
    (recs.map(r => '<div>' + fmtDate(r.recharge_date) + ' — <b>' + fmtBRL(r.amount_cents) + '</b> ' + esc(r.note || '') + ' <button class="btn-ghost small" onclick="window.__delRecharge(\'' + r.id + '\')">Excluir</button></div>').join('') || '<div class="muted">Nenhuma recarga registrada.</div>') +
    '<h3>Registrar recarga</h3><form id="form-recharge" class="form-inline"><input name="amount" type="number" step="0.01" min="0" placeholder="Valor (R$)" required><input name="recharge_date" type="date" value="' + todayStr() + '"><input name="note" placeholder="Observação"><button class="btn-primary" type="submit">Registrar</button></form>' +
    '<h3>Uso diário</h3><form id="form-daily" class="form-inline"><input name="daily" type="number" step="0.01" min="0" placeholder="R$ por dia" value="' + (daily / 100) + '"><button class="btn-primary" type="submit">Salvar uso diário</button></form>' +
    forecastHtml;
  document.getElementById('form-recharge').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    await sb.from('recharges').insert({ client_id: c.id, amount_cents: Math.round(parseFloat(f.amount.value) * 100), recharge_date: f.recharge_date.value || todayStr(), note: f.note.value || '' });
    await logAction('Recarga: ' + c.name + ' recarregou em ' + (f.recharge_date.value || todayStr()) + '.', 'recarga');
    await loadAll();
  });
  document.getElementById('form-daily').addEventListener('submit', async e => {
    e.preventDefault();
    const v = Math.round(parseFloat(e.target.daily.value || '0') * 100);
    await sb.from('recharge_settings').upsert({ client_id: c.id, daily_usage_cents: v, updated_at: new Date().toISOString() });
    await loadAll();
  });
}
window.__selectRecharge = (id) => { selectedRechargeClient = id; renderRecarga(); };
window.__delRecharge = async (id) => { if (confirm('Excluir esta recarga?')) { await sb.from('recharges').delete().eq('id', id); await loadAll(); } };

/* ---------- LOGS / EQUIPE ---------- */
function renderLogs() {
  document.getElementById('logs-list').innerHTML = S.logs.map(l =>
    '<div><span class="muted">' + new Date(l.created_at).toLocaleString('pt-BR') + '</span> — ' + esc(l.action) + '</div>'
  ).join('') || '<div class="muted">Nenhum registro.</div>';
}
function renderEquipe() {
  document.getElementById('team-list').innerHTML = S.team.map(m => {
    const photo = m.photo_url
      ? '<img class="team-photo" src="' + esc(m.photo_url) + '" alt="">'
      : '<div class="team-photo-placeholder">◉</div>';
    return '<div class="team-card glow-' + esc(m.color || 'verde') + '">' + photo +
      '<b>' + esc(m.name) + '</b><br><span class="muted">' + esc(m.role || '') + '</span><br><span class="muted">Card: ' + esc(m.color || '') + '</span><br><br>' +
      '<label class="btn-ghost small" style="cursor:pointer">Trocar foto<input type="file" accept="image/*" style="display:none" onchange="window.__uploadPhoto(\'' + m.id + '\', this)"></label> ' +
      '<button class="btn-ghost small" onclick="window.__editTeam(\'' + m.id + '\')">Editar</button></div>';
  }).join('') || '<div class="muted">Nenhum membro da equipe.</div>';
}
window.__uploadPhoto = async (id, input) => {
  const file = input.files && input.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    await sb.from('team_members').update({ photo_url: reader.result }).eq('id', id);
    await loadAll();
  };
  reader.readAsDataURL(file);
};
window.__editTeam = async (id) => {
  const m = S.team.find(x => x.id === id); if (!m) return;
  const name = prompt('Nome:', m.name); if (name === null) return;
  const role = prompt('Cargo:', m.role || ''); if (role === null) return;
  const color = prompt('Cor do card (verde / azul):', m.color || 'verde'); if (color === null) return;
  await sb.from('team_members').update({ name, role, color }).eq('id', id);
  await loadAll();
};

/* ---------- formulários ---------- */
document.getElementById('form-followup').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  await sb.from('followups').insert({ handle: f.handle.value, name: f.name.value || '', category: f.category.value, city: '', status: 'pendente', observation: f.observation.value || '' });
  f.reset(); await loadAll();
});
document.getElementById('form-client').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  const data = { name: f.name.value, handle: f.handle.value || '', city: f.city.value || '', start_date: f.start_date.value || null, expiry_date: f.expiry_date.value || null, status: f.status.value, health: f.health.value, monthly_ads_cents: Math.round(parseFloat(f.monthly_ads.value || '0') * 100), labor_fee_cents: Math.round(parseFloat(f.labor_fee.value || '0') * 100), ad_spend_cents: Math.round(parseFloat(f.monthly_ads.value || '0') * 100) };
  if (f.id.value) { await sb.from('clients').update(data).eq('id', f.id.value); await logAction('Cliente atualizado: ' + data.name + '.', 'cliente'); }
  else { await sb.from('clients').insert(data); await logAction('Cliente criado: ' + data.name + '.', 'cliente'); }
  f.reset(); await loadAll();
});
document.getElementById('btn-client-cancel').addEventListener('click', () => document.getElementById('form-client').reset());
document.getElementById('form-budget').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  await sb.from('budget_entries').insert({ type: f.type.value, category: f.category.value, amount_cents: Math.round(parseFloat(f.amount.value) * 100), description: f.description.value || '', entry_date: f.entry_date.value || todayStr(), client_id: null });
  f.reset(); await loadAll();
});
document.getElementById('form-task').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  await sb.from('tasks').insert({ title: f.title.value, client_id: f.client_id.value || null, client_name: '', status: 'a_fazer', notes: f.notes.value || '' });
  f.reset(); await loadAll();
});

/* ---------- auth ---------- */
document.getElementById('btn-signin').addEventListener('click', async () => {
  const email = document.getElementById('auth-email').value, password = document.getElementById('auth-password').value;
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { const el = document.getElementById('auth-error'); el.textContent = 'Não foi possível entrar: ' + error.message; el.style.display = ''; return; }
  await enterApp(data.user);
});
document.getElementById('btn-signup').addEventListener('click', async () => {
  const email = document.getElementById('auth-email').value, password = document.getElementById('auth-password').value;
  const { data, error } = await sb.auth.signUp({ email, password });
  const msg = document.getElementById('auth-msg');
  if (error) { const el = document.getElementById('auth-error'); el.textContent = 'Não foi possível criar a conta: ' + error.message; el.style.display = ''; return; }
  msg.textContent = data.session ? 'Conta criada! Você já está logado.' : 'Conta criada! Confirme o e-mail se o Supabase pedir, depois volte e clique em Entrar.';
  if (data.session) await enterApp(data.user);
});
document.getElementById('btn-logout').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });
document.getElementById('btn-setup').addEventListener('click', () => {
  const url = document.getElementById('setup-url').value.trim();
  const key = document.getElementById('setup-key').value.trim();
  if (!url || !key) { const el = document.getElementById('setup-error'); el.textContent = 'Preencha a URL e a chave publicável.'; el.style.display = ''; return; }
  if (key.startsWith('sb_secret_') || key.toLowerCase().includes('service_role')) { const el = document.getElementById('setup-error'); el.textContent = 'Essa é a chave secreta. Não use ela aqui — use só a chave publicável (anon).'; el.style.display = ''; return; }
  localStorage.setItem('kpower_supabase_url', url);
  localStorage.setItem('kpower_supabase_key', key);
  location.reload();
});

init();
