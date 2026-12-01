import { Outlet } from "react-router";

/**
 * Área "Criar": rascunhos de campanha e a esteira de criativos.
 * O antigo "Criador de Anúncios" (que montava o pedido para o Claude) saiu em 30/11/2026,
 * então a área não tem mais abas.
 */
export function CreateLayout() {
  return (
    <div className="space-y-6">
      <Outlet />
    </div>
  );
}
