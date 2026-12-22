import { createClient } from '@supabase/supabase-js';

// Só a chave anon/public vai para o frontend. A service_role NUNCA entra aqui.
// Sem as variáveis, o AniVerse roda em modo local (localStorage no aparelho).
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseEnabled = Boolean(url && anonKey);
export const supabase = supabaseEnabled ? createClient(url, anonKey) : null;
