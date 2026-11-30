-- Correção (30/11/2026): a proteção contra cartão/senha nos rascunhos dava alarme falso com os códigos do Meta.
-- Códigos de público, interesse, conjunto e pixel têm 15 a 19 dígitos e às vezes passam no teste de cartão (Luhn).
-- Agora, antes do teste de cartão, os números que são um VALOR INTEIRO do JSON (ex.: "120250174036030625" ou 267959)
-- são ignorados. Cartão digitado no meio de um texto (ex.: "cartão 4111 1111 1111 1111") continua sendo barrado.
create or replace function private.ads_builder_sem_segredo(p_text text)
returns void language plpgsql immutable set search_path = '' as $$
declare m text[]; v_text text := p_text; i int;
begin
  if p_text ~ '(^|[^A-Za-z0-9])EAA[A-Za-z0-9]{20,}'
     or p_text ~ 'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}'
     or p_text ~ '(sk|pk|rk)_(live|test)_[A-Za-z0-9]{10,}|sk-[A-Za-z0-9_-]{20,}|ya29\.[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{30,}'
     or p_text ~* '(senha|password|passwd|token|secret|client_secret|api[_-]?key)\s*[:=]\s*\S{4,}' then
    raise exception 'Parece que há uma senha, token ou chave num dos campos. Não coloque senhas, tokens nem dados de pagamento.' using errcode = '22023';
  end if;
  -- Tira os números que ocupam um valor inteiro do JSON (códigos do Meta). Duas passadas para listas como [1,2].
  for i in 1 .. 2 loop
    v_text := regexp_replace(v_text, '(["\[,:] ?)[0-9]{12,30}( ?["\],}])', '\1\2', 'g');
  end loop;
  for m in select regexp_matches(v_text, '(?:\d[ .-]?){15,19}', 'g') loop
    if char_length(regexp_replace(m[1], '\D', '', 'g')) between 15 and 19 and private.ads_builder_luhn(regexp_replace(m[1], '\D', '', 'g')) then
      raise exception 'Parece que há um número de cartão num dos campos. Não coloque dados de pagamento.' using errcode = '22023';
    end if;
  end loop;
end;
$$;
revoke all on function private.ads_builder_sem_segredo(text) from public, anon, authenticated;
