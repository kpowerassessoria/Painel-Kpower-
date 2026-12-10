// Login gate for the standalone (Vercel) panel.
//
// The Muse panel lives inside Muse's own login; this version needs its
// own. Login is Supabase Auth, email + password, created on this screen.
// No preset password, no demo account. The panel itself (App.tsx) is
// unchanged apart from the small "Sair" button in the sidebar, added
// below the nav so a session can be closed.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  getSupabase,
  getSupabaseConfig,
  isSecretKey,
  isSupabaseConfigured,
} from "./supabase";
import kpowerLogo from "./assets/kpower-logo.png";

function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 py-10">
        <div className="card-glow w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center gap-2 text-center">
            <img
              src={kpowerLogo}
              alt="KPower"
              className="logo-lift h-16 w-16 rounded-full object-cover"
            />
            <p className="font-display text-xl font-extrabold">KPOWER</p>
            <p className="text-sm text-[var(--dim)]">Painel Operacional</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

function SetupScreen({ onDone }: { onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !key.trim()) {
      setError("Preencha a URL e a chave publicável.");
      return;
    }
    if (isSecretKey(key)) {
      setError(
        "Essa é a chave secreta. Não use ela aqui — use só a chave publicável (anon).",
      );
      return;
    }
    localStorage.setItem("kpower_supabase_url", url.trim());
    localStorage.setItem("kpower_supabase_key", key.trim());
    onDone();
  };

  return (
    <AuthCard>
      <h1 className="font-display mb-2 text-lg font-bold">
        Ligar o painel ao Supabase
      </h1>
      <p className="mb-4 text-sm text-[var(--dim)]">
        O painel ainda não recebeu a URL e a chave do Supabase da Vercel.
        Coloque as 2 variáveis de ambiente na Vercel (
        <b>NEXT_PUBLIC_SUPABASE_URL</b> e{" "}
        <b>NEXT_PUBLIC_SUPABASE_ANON_KEY</b>) e faça redeploy — ou, só para
        testar, cole os valores abaixo. Eles ficam salvos apenas neste
        navegador. <b>Nunca cole aqui a chave secreta (service_role / sb_secret_).</b>{" "}
        Use só a chave publicável (anon).
      </p>
      <form onSubmit={onSubmit} className="grid gap-3">
        <div>
          <label htmlFor="setup-url">URL do projeto (Supabase)</label>
          <input
            id="setup-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://xxxx.supabase.co"
          />
        </div>
        <div>
          <label htmlFor="setup-key">Chave publicável (anon)</label>
          <input
            id="setup-key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="sb_publishable_..."
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-[var(--bad)]">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]"
        >
          Ligar ao Supabase
        </button>
      </form>
    </AuthCard>
  );
}

function LoginScreen({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const signIn = async () => {
    setError(null);
    setMsg(null);
    if (!email.trim() || !password) {
      setError("Digite o e-mail e a senha.");
      return;
    }
    setBusy(true);
    const sb = getSupabase();
    const { error } = await sb.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      setError(`Não foi possível entrar: ${error.message}`);
      return;
    }
    onDone();
  };

  const signUp = async () => {
    setError(null);
    setMsg(null);
    if (!email.trim() || !password) {
      setError("Digite o e-mail e a senha para criar a conta.");
      return;
    }
    setBusy(true);
    const sb = getSupabase();
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) {
      setError(`Não foi possível criar a conta: ${error.message}`);
      return;
    }
    if (data.session) {
      onDone();
    } else {
      setMsg(
        "Conta criada! Confirme o e-mail se o Supabase pedir, depois volte e clique em Entrar.",
      );
    }
  };

  return (
    <AuthCard>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void signIn();
        }}
      >
        <div>
          <label htmlFor="auth-email">E-mail</label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            autoComplete="email"
          />
        </div>
        <div>
          <label htmlFor="auth-password">Senha</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sua senha"
            autoComplete="current-password"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-[var(--bad)]">
            {error}
          </p>
        )}
        {msg && (
          <p className="text-sm font-medium text-[var(--good)]">{msg}</p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
        >
          Entrar
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void signUp()}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-semibold text-[var(--text)] disabled:opacity-50"
        >
          Criar conta
        </button>
        <p className="mt-2 text-center text-xs text-[var(--dim)]">
          O login é feito pelo Supabase Auth. Nenhuma senha fica guardada no
          código do painel.
        </p>
      </form>
    </AuthCard>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"loading" | "setup" | "login" | "app">(
    "loading",
  );
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSupabaseConfigured()) {
        if (!cancelled) setState("setup");
        return;
      }
      const sb = getSupabase();
      const { data } = await sb.auth.getSession();
      if (!cancelled) setState(data.session ? "app" : "login");
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const sb = getSupabase();
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      setState(session ? "app" : "login");
    });
    return () => sub.subscription.unsubscribe();
  }, [state]);

  if (state === "loading") {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--dim)]">
        <p className="py-10 text-center">Carregando…</p>
      </div>
    );
  }
  if (state === "setup") {
    return <SetupScreen onDone={() => setTick((t) => t + 1)} />;
  }
  if (state === "login") {
    return <LoginScreen onDone={() => setTick((t) => t + 1)} />;
  }
  return <>{children}</>;
}

export async function signOut(): Promise<void> {
  const { url } = getSupabaseConfig();
  if (!url) return;
  await getSupabase().auth.signOut();
}
