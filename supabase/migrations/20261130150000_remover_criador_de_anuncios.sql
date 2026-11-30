-- 30/11/2026 — Pedido do Ander: tirar o Criador de Anúncios (a aba que gerava o pedido para colar no Claude) e apagar os dados dele.
-- Substituído pela esteira ("Subir criativos"), que cria direto no Meta. Tinha 1 modelo e 1 pedido (cerca de 200 kB).
-- FICAM: private.ads_builder_luhn e private.ads_builder_sem_segredo (a trava contra senha/cartão usada pelos rascunhos,
-- pela biblioteca de textos e pelos modelos de campanha). A permissão "ads.builder" continua: é a da área "Criar".
drop function if exists public.ads_builder_modelos();
drop function if exists public.ads_builder_modelo_save(uuid, text, jsonb);
drop function if exists public.ads_builder_modelo_archive(uuid);
drop function if exists public.ads_builder_pedido_add(jsonb, text, bigint);
drop function if exists public.ads_builder_pedidos(jsonb);
drop function if exists private.ads_builder_modelos_impl();
drop function if exists private.ads_builder_modelo_save_impl(uuid, text, jsonb);
drop function if exists private.ads_builder_modelo_archive_impl(uuid);
drop function if exists private.ads_builder_pedido_add_impl(jsonb, text, bigint);
drop function if exists private.ads_builder_pedidos_impl(jsonb);
drop table if exists public.ads_builder_pedidos;
drop table if exists public.ads_builder_modelos;
drop function if exists private.ads_builder_pode();
