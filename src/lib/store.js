// AniVerse — camada de dados do usuário.
// Com Supabase configurado: Auth + tabela user_anime com RLS por usuário.
// Sem Supabase: modo local no aparelho (localStorage), para testar antes.

import { getSupabase, supabaseEnabled } from './supabaseClient.js';

export const LIST_STATUSES = [
  { key: 'watching', label: 'Assistindo', icon: '🔄' },
  { key: 'planning', label: 'Quero assistir', icon: '📺' },
  { key: 'completed', label: 'Concluídos', icon: '✅' },
  { key: 'paused', label: 'Pausados', icon: '⏸️' },
  { key: 'dropped', label: 'Abandonados', icon: '🗑️' },
];

export const statusLabel = (key) => LIST_STATUSES.find((s) => s.key === key)?.label || key;

const LOCAL_ENTRIES_KEY = 'aniverse:user_anime:v1';
const LOCAL_PROFILE_KEY = 'aniverse:profile:v1';

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* aparelho sem espaço: ignora */
  }
}

export function loadLocalEntries() {
  return readLocal(LOCAL_ENTRIES_KEY, {});
}

export function saveLocalEntries(entries) {
  writeLocal(LOCAL_ENTRIES_KEY, entries);
}

export function loadLocalProfile() {
  return readLocal(LOCAL_PROFILE_KEY, { displayName: '', avatarUrl: '' });
}

export function saveLocalProfile(profile) {
  writeLocal(LOCAL_PROFILE_KEY, profile);
}

// ---------- Supabase ----------

export async function fetchRemoteEntries(userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('user_anime')
    .select('media_id,title,cover,status,favorite,progress,total_episodes,updated_at')
    .eq('user_id', userId);
  if (error) throw error;
  const entries = {};
  for (const row of data || []) entries[row.media_id] = row;
  return entries;
}

export async function upsertRemoteEntry(userId, entry) {
  const supabase = await getSupabase();
  const { error } = await supabase.from('user_anime').upsert(
    {
      user_id: userId,
      media_id: entry.media_id,
      title: entry.title,
      cover: entry.cover,
      status: entry.status,
      favorite: Boolean(entry.favorite),
      progress: entry.progress || 0,
      total_episodes: entry.total_episodes ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,media_id' }
  );
  if (error) throw error;
}

export async function deleteRemoteEntry(userId, mediaId) {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from('user_anime')
    .delete()
    .eq('user_id', userId)
    .eq('media_id', mediaId);
  if (error) throw error;
}

export async function fetchRemoteProfile(userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name,avatar_url')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return {
    displayName: data?.display_name || '',
    avatarUrl: data?.avatar_url || '',
  };
}

export async function saveRemoteProfile(userId, profile) {
  const supabase = await getSupabase();
  const { error } = await supabase.from('profiles').upsert({
    id: userId,
    display_name: profile.displayName || null,
    avatar_url: profile.avatarUrl || null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export { supabaseEnabled };
