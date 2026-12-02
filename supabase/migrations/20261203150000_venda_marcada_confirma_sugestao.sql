-- 03/12/2026 — Marcou a venda de uma pessoa, em QUALQUER tela (conversa, Contatos, frases do WhatsApp, sistema de vendas):
-- a sugestão da IA dessa pessoa deixa de ficar pendente (vira "confirmada") e some da lista de Vendas sugeridas.
-- Antes só saía da lista quem marcava pela própria conversa da sugestão; marcando em Contatos, a pessoa continuava em "Para conferir".
-- Não apaga nada: a sugestão confirmada continua guardada por 30 dias (como antes) e some sozinha depois.
-- Falha aqui NUNCA pode impedir a venda: qualquer erro é gravado em error_logs e a venda segue.

create or replace function private.wa_suggestions_confirm_on_sale()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'venda' then return new; end if;
  begin
    update public.tracking_wa_suggestions s
       set status = 'confirmada', decided_by = new.by_user, decided_at = now(), expires_at = now() + interval '30 days'
     where s.client_id = new.client_id and s.status = 'pendente'
       and (s.contact_id = new.contact_id
            or exists (select 1 from public.tracking_contacts k
                        where k.id = new.contact_id and (k.ph_hash = s.wa_hash or k.wa_hash = s.wa_hash)));
  exception when others then
    insert into public.error_logs (source, code, user_message, technical)
    values ('servidor', 'WA_SUGGESTION_CONFIRM_FAILED', 'Não foi possível tirar a sugestão da IA da lista depois da venda.', left(sqlerrm, 300));
  end;
  return new;
end $$;
revoke all on function private.wa_suggestions_confirm_on_sale() from public, anon, authenticated;

create trigger tracking_contact_history_confirma_sugestao
  after insert on public.tracking_contact_history
  for each row execute function private.wa_suggestions_confirm_on_sale();
