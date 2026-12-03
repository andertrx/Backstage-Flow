-- Teste da T5.45: marcar VENDA sem valor (03/12/2026). Transação desfeita ("R: N verificações OK").
-- Precisa de: 1 admin ativo e 1 contato ativo (de cliente ativo) com site no Tracking e etapa de venda ("ganha").
do $$
declare
  v_admin uuid; v_ct bigint; v_cli uuid; v_stage uuid; v_ok int := 0; r jsonb; h record; q record; v_sales int;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select k.id, k.client_id into v_ct, v_cli from public.tracking_contacts k
   where k.archived_at is null and k.container_id is not null and private.client_is_active(k.client_id)
     and exists (select 1 from public.tracking_contact_stages s where s.client_id = k.client_id and s.kind = 'ganha' and s.archived_at is null)
   order by k.id limit 1;
  select id into v_stage from public.tracking_contact_stages where client_id = v_cli and kind = 'ganha' and archived_at is null order by position limit 1;
  select sales into v_sales from public.tracking_contacts where id = v_ct;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Sem valor e sem marcar "sem valor": não registra venda nenhuma (nada de venda sem querer)
  declare v_h0 int; v_h1 int; begin
    select count(*) into v_h0 from public.tracking_contact_history where contact_id = v_ct;
    begin perform public.contact_update(v_ct, v_stage, null, null, 'BRL', 'T545-A'); exception when sqlstate '22023' then null; end;
    select count(*) into v_h1 from public.tracking_contact_history where contact_id = v_ct;
    if v_h1 <> v_h0 or (select sales from public.tracking_contacts where id = v_ct) <> v_sales then raise exception 'FALHA 1: registrou venda sem valor sem pedir'; end if;
  end;
  v_ok := v_ok + 1;

  -- 2. Valor E "sem valor" juntos: recusa
  begin perform public.contact_update(v_ct, v_stage, null, 10, 'BRL', 'T545-B', true); raise exception 'FALHA 2: aceitou os dois';
  exception when sqlstate '22023' then v_ok := v_ok + 1; end;

  -- 3. "Sem valor" registra a venda: +1 venda, valor nulo no histórico, Meta recebe a compra com valor 0
  r := public.contact_update(v_ct, v_stage, null, null, 'BRL', 'T545-C', true);
  if (select sales from public.tracking_contacts where id = v_ct) <> v_sales + 1 then raise exception 'FALHA 3a: a venda não foi contada'; end if;
  select * into h from public.tracking_contact_history where contact_id = v_ct and kind = 'venda' and order_id = 'T545-C';
  if h.id is null or h.value_micros is not null then raise exception 'FALHA 3b: o histórico deve guardar valor nulo (%)', h; end if;
  if h.meta_note is null or h.meta_note not like '%Valor não informado%' then raise exception 'FALHA 3c: o histórico deve dizer que o valor não foi informado (%)', h.meta_note; end if;
  reset role; -- a fila do Meta só o servidor lê
  select * into q from public.tracking_capi_queue where client_id = v_cli and event_name = 'Purchase' and custom_data ->> 'order_id' = 'T545-C';
  if q.id is not null and (q.custom_data ->> 'value')::numeric <> 0 then raise exception 'FALHA 3d: o Meta deve receber valor 0 (%)', q.custom_data; end if;
  v_ok := v_ok + 1;
  set local role authenticated;

  -- 4. Mesmo nº de pedido não repete
  begin perform public.contact_update(v_ct, v_stage, null, null, 'BRL', 'T545-C', true); raise exception 'FALHA 4: aceitou pedido repetido';
  exception when sqlstate '23505' then v_ok := v_ok + 1; end;

  -- 5. Moeda inválida recusa; venda com valor continua igual
  begin perform public.contact_update(v_ct, v_stage, null, null, 'XX', 'T545-D', true); raise exception 'FALHA 5: aceitou moeda inválida';
  exception when sqlstate '22023' then v_ok := v_ok + 1; end;
  perform public.contact_update(v_ct, v_stage, null, 7.5, 'BRL', 'T545-E');
  if (select value_micros from public.tracking_contact_history where contact_id = v_ct and order_id = 'T545-E') <> 7500000 then raise exception 'FALHA 6: venda com valor mudou'; end if;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK (desfeito)', v_ok;
end $$;
