-- Reverte a migração 20261206120000_r4_ri_rows_mais_rapida (Etapa 64, R4): volta a versão anterior de private.ri_rows.
drop function private.ri_rows(uuid);
alter function private.ri_rows_antes_2026_12_06(uuid) rename to ri_rows;
