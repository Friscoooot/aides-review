// Configuration publique de l'application.
// SUPABASE_URL et SUPABASE_KEY (clé « publishable » ou « anon ») sont publiques par conception :
// la sécurité repose sur les règles RLS de supabase/schema.sql.
// Ne jamais mettre ici la clé « secret » / « service_role » ni la clé privée VAPID.
window.APP_CONFIG = {
  SUPABASE_URL: "https://epihtvwvhmmclmimpdiy.supabase.co",
  SUPABASE_KEY: "sb_publishable_fJ_wLxMINGnLZ45-KhCNcw_A7vVNgpv",
  VAPID_PUBLIC_KEY: "BIDXFHKAEtiBEPzynBf7sQq8TbAcj0WxRd3KkUNQTBBlrT9UBEU1fzqDLPY2n7U2xVJrJG4sCahEQxA6ULqkP70"
};
