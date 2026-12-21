-- =====================================================================
-- Veille aides publiques : schéma Supabase (idempotent, à exécuter dans
-- SQL Editor). Chaque utilisateur ne voit que ses propres lignes (RLS).
-- =====================================================================

-- a) Préférences d'alertes
create table if not exists public.prefs (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  notify boolean not null default true,
  themes text[] not null default '{}',          -- vide = tous les thèmes
  min_acc int not null default 5,                -- score « accessible » minimum
  min_opp int not null default 8,                -- OU score « potentiel » minimum
  deadlines boolean not null default true,       -- rappels de dates limites des aides suivies
  updated_at timestamptz not null default now()
);

-- b) Suivi personnel des aides
create table if not exists public.suivi (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  aide_id text not null,
  statut text not null default 'a_etudier'
    check (statut in ('a_etudier','prospection','en_cours','gagne','abandonne')),
  favori boolean not null default false,
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, aide_id)
);

-- c) Abonnements push (un par appareil)
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  device text not null default '',
  created_at timestamptz not null default now()
);

alter table public.prefs enable row level security;
alter table public.suivi enable row level security;
alter table public.push_subs enable row level security;

drop policy if exists p_all on public.prefs;
create policy p_all on public.prefs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists s_all on public.suivi;
create policy s_all on public.suivi for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists ps_all on public.push_subs;
create policy ps_all on public.push_subs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.prefs, public.suivi, public.push_subs to authenticated;
revoke all on public.prefs, public.suivi, public.push_subs from anon;
grant select, insert, update, delete on public.prefs, public.suivi, public.push_subs to service_role;

-- Vérifications :
--   * un visiteur non connecté reçoit « permission denied » sur les 3 tables ;
--   * Authentication > Sign In / Providers > Email : désactiver « Allow new users to sign up »
--     (GET /auth/v1/settings doit renvoyer disable_signup = true) ;
--   * Authentication > URL Configuration : Site URL = URL GitHub Pages exacte, avec le / final.

-- =====================================================================
-- v2 : avis partagés de l'équipe (Reda, Nasrat, Samy…) et prénom affiché
-- =====================================================================
alter table public.prefs add column if not exists nom text not null default '';

create table if not exists public.avis (
  aide_id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nom text not null default '',
  verdict text not null default ''
    check (verdict in ('','valide','interesse','a_creuser','non')),
  interet int not null default 0 check (interet between 0 and 5),
  commentaire text not null default '' check (char_length(commentaire) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (aide_id, user_id)
);
alter table public.avis enable row level security;

-- Lecture : tout membre connecté voit les avis de l'équipe (l'inscription est fermée : seuls les invités ont un compte).
drop policy if exists a_read on public.avis;
create policy a_read on public.avis for select to authenticated using (true);
-- Écriture : chacun ne crée, modifie ou supprime que son propre avis.
drop policy if exists a_ins on public.avis;
create policy a_ins on public.avis for insert to authenticated with check (user_id = auth.uid());
drop policy if exists a_upd on public.avis;
create policy a_upd on public.avis for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists a_del on public.avis;
create policy a_del on public.avis for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.avis to authenticated;
revoke all on public.avis from anon;
grant select on public.avis to service_role;

-- v2.1 : le prénom d'un avis vient toujours du profil de son auteur (pas d'usurpation), prénoms uniques, score minimum d'alerte.
alter table public.prefs add column if not exists min_score int not null default 40;
create unique index if not exists prefs_nom_unique on public.prefs (lower(nom)) where nom <> '';
create or replace function public.avis_set_nom() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.nom := coalesce((select nom from public.prefs where user_id = new.user_id), '');
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists avis_nom on public.avis;
create trigger avis_nom before insert or update on public.avis for each row execute function public.avis_set_nom();

-- v2.2 : verdict « clos » (projet déjà essayé, clos pour l'équipe ; rouvrir = nouvel avis plus récent).
alter table public.avis drop constraint if exists avis_verdict_check;
alter table public.avis add constraint avis_verdict_check check (verdict in ('','valide','interesse','a_creuser','non','clos'));

-- v2.3 (21/12/2026, exécuté) : un même compte (partagé) peut porter un avis par membre (Reda, Nasrat, Samy).
create or replace function public.avis_set_nom() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.nom is null or new.nom not in ('Reda','Nasrat','Samy') then
    new.nom := coalesce((select nom from public.prefs where user_id = new.user_id), '');
  end if;
  new.updated_at := now();
  return new;
end $function$;
alter table public.avis drop constraint avis_pkey;
alter table public.avis add constraint avis_pkey primary key (aide_id, user_id, nom);
