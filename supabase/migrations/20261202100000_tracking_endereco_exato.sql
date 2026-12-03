-- 02/12/2026 (pedido do Ander): o site é rastreado pelo ENDEREÇO EXATO que ele cadastra, não só pelo domínio.
-- Ex.: catálogos no mesmo domínio (tabelo.com.br/c/prataeperola e tabelo.com.br/c/outra) não se misturam.
-- allowed_paths guarda cada endereço como "dominio/caminho" (sem https://, sem / no fim, sem ?parâmetros);
-- só domínio ("loja.com.br") = o site inteiro, como antes. Vazio = só o domínio (containers antigos seguem iguais).
-- A conferência é feita no banco (private.tracking_ingest), sem mexer na função track, que atende todos os sites.

alter table public.tracking_containers add column allowed_paths text[] not null default '{}'
  check (cardinality(allowed_paths) <= 20);
comment on column public.tracking_containers.allowed_paths is 'Endereços exatos do site ("dominio/caminho" ou só "dominio"). Vazio = vale o domínio inteiro (allowed_domains). Evento de outra página do mesmo domínio é ignorado.';
grant insert (allowed_paths), update (allowed_paths), select (allowed_paths) on public.tracking_containers to authenticated;

-- A página está dentro de um dos endereços? (domínio igual ou subdomínio; caminho igual ou abaixo dele)
create or replace function private.tracking_url_allowed(p_paths text[], p_url text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  v_host text;
  v_path text;
  e text;
  e_host text;
  e_path text;
begin
  if p_paths is null or cardinality(p_paths) = 0 then return true; end if;
  v_host := lower(substring(coalesce(p_url, '') from '^[a-zA-Z]+://([^/?#:]+)'));
  if v_host is null then return false; end if;
  v_path := lower(rtrim(coalesce(substring(p_url from '^[a-zA-Z]+://[^/?#]+(/[^?#]*)'), ''), '/'));
  foreach e in array p_paths loop
    e_host := lower(split_part(e, '/', 1));
    e_path := lower(rtrim(substr(e, length(split_part(e, '/', 1)) + 1), '/'));
    if (v_host = e_host or v_host like '%.' || e_host)
       and (e_path = '' or v_path = e_path or v_path like e_path || '/%') then
      return true;
    end if;
  end loop;
  return false;
end $$;
revoke all on function private.tracking_url_allowed(text[], text) from public, anon, authenticated;

create or replace function private.tracking_ingest(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_paths text[];
begin
  if not private.client_is_active((p ->> 'client_id')::uuid) then
    return jsonb_build_object('status', 'cliente_desativado');
  end if;
  -- 02/12/2026: só o endereço exato cadastrado (quando há caminho)
  select allowed_paths into v_paths from public.tracking_containers where id = (p ->> 'container_id')::uuid;
  if not private.tracking_url_allowed(v_paths, p -> 'event' ->> 'page_url') then
    return jsonb_build_object('status', 'fora_do_endereco');
  end if;
  return private.tracking_ingest_antes_2026_10_23(p);
end;
$function$;

-- O Ander passou o endereço exato do catálogo da Prata e Pérola em 02/12/2026.
update public.tracking_containers set allowed_paths = array['tabelo.com.br/c/prataeperola']
 where name = 'Catálogo Tabelo' and allowed_domains = array['tabelo.com.br'] and excluded_at is null
   and client_id = (select id from public.clients where name = 'Prata e Pérola' and excluded_at is null limit 1);
