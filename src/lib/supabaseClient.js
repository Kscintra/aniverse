// Só a chave anon/public vai para o frontend. A service_role NUNCA entra aqui.
// Sem as variáveis, o AniVerse roda em modo local (localStorage no aparelho).
//
// Performance: a biblioteca do Supabase é pesada, então ela NÃO entra no
// pacote inicial. Ela só é baixada (chunk separado) quando algo realmente
// precisa dela — sessão, login ou sincronizar a lista.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseEnabled = Boolean(url && anonKey);

let clientPromise = null;

export function getSupabase() {
  if (!supabaseEnabled) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(url, anonKey)
    );
  }
  return clientPromise;
}
