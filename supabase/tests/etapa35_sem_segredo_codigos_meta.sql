-- Correção 30/11/2026: códigos do Meta (valor inteiro do JSON) não podem disparar o alarme de cartão; cartão em texto continua barrado.
-- Resultado esperado: "R: 4 verificações OK".
do $$
declare ok int := 0;
begin
  perform private.ads_builder_sem_segredo('{"audienceIds":["4111111111111111","120250174036030625"],"fb_pixel":[4111111111111111],"key":4111111111111111}');
  ok := ok + 1;
  begin perform private.ads_builder_sem_segredo('{"primaryText":"meu cartão 4111 1111 1111 1111 ok"}'); raise exception 'FALHOU: cartão no texto passou';
  exception when sqlstate '22023' then ok := ok + 1; end;
  begin perform private.ads_builder_sem_segredo('{"primaryText":"4111111111111111 compre"}'); raise exception 'FALHOU: cartão colado no texto passou';
  exception when sqlstate '22023' then ok := ok + 1; end;
  begin perform private.ads_builder_sem_segredo('{"x":"token: abcdefgh"}'); raise exception 'FALHOU: token passou';
  exception when sqlstate '22023' then ok := ok + 1; end;
  raise exception 'R: % verificações OK', ok;
end $$;
