import { agoraBrasiliaLocal, brasiliaParaIso, CONTATO_TIPOS, dataHoraBr, tipoContatoTexto } from "@backstage/shared";
import { Undo2 } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Field, Input, Select } from "@/components/ui/field.tsx";
import { Modal } from "@/components/ui/modal.tsx";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";
import { useArquivarContatoExterno, useContatosExternos, useSalvarContatoExterno } from "./api.ts";

export interface ClienteOpcao { id: string; nome: string }

/**
 * Etapa 61 — registrar à mão um contato feito fora do WhatsApp (ligação, reunião, presencial, e-mail...).
 * Conta para a cor do Relacionamento e aparece identificado ("há 1 dia · ligação"). Errou? "Desfazer" arquiva (continua no histórico).
 */
export function RegistrarContatoModal({ clientes, clienteInicial, onClose }: { clientes: ClienteOpcao[]; clienteInicial: string | null; onClose: () => void }) {
  const [cliente, setCliente] = useState(clienteInicial ?? clientes[0]?.id ?? "");
  const [tipo, setTipo] = useState<string>("ligacao");
  const [quando, setQuando] = useState(() => agoraBrasiliaLocal());
  const [obs, setObs] = useState("");
  const salvar = useSalvarContatoExterno();
  const arquivar = useArquivarContatoExterno();
  const recentes = useContatosExternos(cliente || null);
  const iso = brasiliaParaIso(quando);
  const futuro = iso != null && Date.parse(iso) > Date.now() + 5 * 60_000;
  const ok = Boolean(cliente) && iso != null && !futuro;

  return (
    <Modal title="Registrar contato por fora" open onClose={onClose}>
      <form className="space-y-4" data-testid="registrar-contato" onSubmit={(e) => {
        e.preventDefault();
        if (!iso) return;
        salvar.mutate({ clienteId: cliente, tipo, em: iso, obs }, {
          onSuccess: () => { toast.success("Contato registrado."); setObs(""); setQuando(agoraBrasiliaLocal()); },
        });
      }}>
        <p className="text-sm text-slate-600">Ligação, reunião ou outro contato que não aparece no WhatsApp. Ele conta como contato no Relacionamento.</p>
        <Field label="Cliente">
          {(id) => <Select id={id} value={cliente} onChange={(e) => setCliente(e.target.value)} data-testid="registrar-cliente">
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Select>}
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo">
            {(id) => <Select id={id} value={tipo} onChange={(e) => setTipo(e.target.value)} data-testid="registrar-tipo">
              {CONTATO_TIPOS.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
            </Select>}
          </Field>
          <Field label="Quando (horário de Brasília)" hint={futuro ? "A data não pode estar no futuro." : undefined}>
            {(id) => <Input id={id} type="datetime-local" value={quando} max={agoraBrasiliaLocal()} onChange={(e) => setQuando(e.target.value)} data-testid="registrar-quando" />}
          </Field>
        </div>
        <Field label="Observação (opcional)" hint="Até 200 letras. Não use para dados sensíveis.">
          {(id) => <Input id={id} value={obs} maxLength={200} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: combinou novo orçamento" data-testid="registrar-obs" />}
        </Field>
        {(salvar.error || arquivar.error) && <Alert tone="error">{errorMessage(salvar.error ?? arquivar.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Fechar</Button>
          <Button type="submit" loading={salvar.isPending} disabled={!ok} data-testid="registrar-salvar">Registrar contato</Button>
        </div>
      </form>

      {recentes.data && recentes.data.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-3" data-testid="registrar-recentes">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Registrados neste cliente</p>
          <ul className="divide-y divide-slate-100">
            {recentes.data.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm" data-testid="registrar-recente">
                <span className="min-w-0">
                  <b className="font-medium text-slate-900">{dataHoraBr(c.ocorreu_em)}</b>
                  <span className="text-slate-600"> · {tipoContatoTexto(c.tipo) ?? "contato"}{c.registrado_por ? ` · por ${c.registrado_por}` : ""}</span>
                  {c.observacao && <span className="block truncate text-xs text-slate-500">{c.observacao}</span>}
                </span>
                <Button variant="ghost" className="px-2 py-1 text-xs" loading={arquivar.isPending && arquivar.variables === c.id} onClick={() => arquivar.mutate(c.id)} data-testid="registrar-desfazer">
                  <Undo2 className="size-3.5" aria-hidden /> Desfazer
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
