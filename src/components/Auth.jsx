import React, { useState } from 'react';
import { getSupabase } from '../lib/supabaseClient.js';

const inputClass =
  'w-full rounded-xl border border-line bg-panel2 px-4 py-3 text-white placeholder:text-mut';

export default function Auth({ supabaseEnabled, user, profile, onSaveProfile, onInstall, canInstall }) {
  const [mode, setMode] = useState('login'); // login | signup | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const initials = (profile.displayName || user?.email || 'A')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const run = async (action) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (err) {
      setError(translateAuthError(err.message));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (mode === 'signup') {
      run(async () => {
        const { data, error: err } = await (await getSupabase()).auth.signUp({ email, password });
        if (err) throw err;
        if (data.session) {
          setMessage('Conta criada e login feito. Bem-vindo ao AniVerse! 🎉');
        } else {
          setMessage('Conta criada! Confira seu e-mail para confirmar e depois faça login.');
          setMode('login');
        }
      });
    } else if (mode === 'reset') {
      run(async () => {
        const { error: err } = await (await getSupabase()).auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (err) throw err;
        setMessage('Enviamos um link de recuperação para seu e-mail.');
      });
    } else {
      run(async () => {
        const { error: err } = await (await getSupabase()).auth.signInWithPassword({ email, password });
        if (err) throw err;
        setMessage('Login feito! Sua lista agora sincroniza com sua conta.');
      });
    }
  };

  const saveProfile = () =>
    run(async () => {
      await onSaveProfile({ displayName: displayName.trim(), avatarUrl: avatarUrl.trim() });
      setMessage('Perfil salvo. ✅');
    });

  return (
    <div className="mx-auto max-w-2xl animate-fadeUp px-4 pb-12 pt-6 sm:px-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">👤 Perfil</h1>

      {!supabaseEnabled && (
        <div className="mt-5 rounded-3xl border border-amber-400/40 bg-amber-400/10 p-5 text-sm leading-relaxed text-amber-100">
          <p className="font-extrabold">📱 Modo local neste aparelho</p>
          <p className="mt-1">
            O Supabase ainda não foi configurado neste projeto, então favoritos, lista e
            progresso ficam salvos <strong>só neste celular/computador</strong> (localStorage).
            Dá para testar tudo assim. Quando o dono publicar com o Supabase ligado, você cria
            conta com e-mail e senha e sua lista passa a sincronizar entre aparelhos.
          </p>
        </div>
      )}

      <section className="mt-6 rounded-3xl border border-line bg-panel p-5 sm:p-6">
        <div className="flex items-center gap-4">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt="Seu avatar"
              decoding="async"
              width="64"
              height="64"
              className="h-16 w-16 rounded-full border-2 border-neon object-cover"
            />
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-neon to-neon2 text-xl font-black text-white">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold">
              {profile.displayName || (user ? 'Fã de anime' : 'Visitante')}
            </p>
            <p className="truncate text-sm text-mut">
              {user?.email || (supabaseEnabled ? 'Sem login no momento' : 'Modo local — sem conta')}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Nome de exibição</span>
            <input
              className={inputClass}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Como quer ser chamado"
              maxLength={60}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">
              Avatar (URL de imagem, opcional)
            </span>
            <input
              className={inputClass}
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://…/minha-foto.png — vazio usa suas iniciais"
              inputMode="url"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={saveProfile}
            className="rounded-full bg-gradient-to-r from-neon to-neon2 px-6 py-3 font-extrabold text-white shadow-glow transition hover:opacity-90 disabled:opacity-60"
          >
            Salvar perfil
          </button>
        </div>
      </section>

      {canInstall && (
        <section className="mt-5 rounded-3xl border border-line bg-panel p-5 sm:p-6">
          <h2 className="font-extrabold">📲 Instalar o AniVerse</h2>
          <p className="mt-1 text-sm text-mut">
            Instale como aplicativo no celular para abrir direto da tela inicial, com ícone próprio.
          </p>
          <button
            type="button"
            onClick={onInstall}
            className="mt-3 rounded-full bg-white px-6 py-3 font-extrabold text-ink transition hover:bg-purple-100"
          >
            Instalar app
          </button>
        </section>
      )}

      {supabaseEnabled && !user && (
        <section className="mt-5 rounded-3xl border border-line bg-panel p-5 sm:p-6">
          <div className="flex gap-2" role="tablist" aria-label="Acesso">
            {[
              ['login', 'Entrar'],
              ['signup', 'Criar conta'],
              ['reset', 'Recuperar senha'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => { setMode(key); setError(''); setMessage(''); }}
                className={`rounded-full px-4 py-2 text-sm font-bold transition ${
                  mode === key
                    ? 'bg-gradient-to-r from-neon to-neon2 text-white'
                    : 'border border-line bg-panel2 text-gray-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">E-mail</span>
              <input
                className={inputClass}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
                autoComplete="email"
              />
            </label>
            {mode !== 'reset' && (
              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-mut">Senha</span>
                <input
                  className={inputClass}
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
              </label>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-gradient-to-r from-neon to-neon2 px-6 py-3.5 font-extrabold text-white shadow-glow transition hover:opacity-90 disabled:opacity-60"
            >
              {busy
                ? 'Aguarde…'
                : mode === 'signup'
                  ? 'Criar minha conta'
                  : mode === 'reset'
                    ? 'Enviar link de recuperação'
                    : 'Entrar'}
            </button>
          </form>
        </section>
      )}

      {supabaseEnabled && user && (
        <section className="mt-5 rounded-3xl border border-line bg-panel p-5 sm:p-6">
          <p className="text-sm text-gray-300">
            Você está logado. Favoritos, lista e progresso ficam salvos na sua conta e
            protegidos por Row Level Security (só você acessa os seus dados).
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => { await (await getSupabase()).auth.signOut(); setMessage('Você saiu da conta.'); })}
            className="mt-4 rounded-full border border-line bg-panel2 px-6 py-3 font-bold transition hover:border-rose-400 hover:text-rose-300"
          >
            Sair da conta
          </button>
        </section>
      )}

      {message && (
        <p className="mt-5 rounded-2xl border border-emerald-400/40 bg-emerald-400/10 p-4 text-sm font-semibold text-emerald-100">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm font-semibold text-rose-100">
          {error}
        </p>
      )}
    </div>
  );
}

function translateAuthError(message = '') {
  if (/invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(message)) return 'Este e-mail já tem conta. Tente entrar.';
  if (/password/i.test(message) && /6|short/i.test(message)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/email/i.test(message) && /invalid/i.test(message)) return 'Confira o e-mail digitado.';
  if (/rate limit/i.test(message)) return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  return message || 'Algo deu errado. Tente de novo.';
}
