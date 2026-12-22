-- Katana CRM: privilégios das tabelas para a chave secreta (migração 0002).
-- Rode uma vez no SQL Editor do Supabase, depois da 0001. É idempotente.
-- Nos projetos novos, tabelas criadas por SQL não vêm com permissão para o papel
-- service_role (o da chave secreta usada pelo servidor local). Sem isto, toda
-- consulta falha com "permission denied for table" (código 42501).
-- Só o service_role recebe acesso: anon e authenticated (a chave publicável) não
-- ganham nada, e a segurança por linha da 0001 continua ligada e sem regras.

grant select, insert, update, delete
  on table public.crm_leads, public.crm_capturas, public.crm_config
  to service_role;
