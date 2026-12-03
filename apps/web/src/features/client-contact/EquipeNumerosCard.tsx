import { Users } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Field, Input } from "@/components/ui/field.tsx";
import { useAuth } from "@/features/auth/AuthProvider.tsx";
import { confirmar } from "@/lib/confirmStore.ts";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";
import { useArquivarEquipeNumero, useEquipeNumeros, useSalvarEquipeNumero } from "./api.ts";

/**
 * Etapa 56 — Números da equipe da agência. Mensagem deles nos grupos dos clientes conta como contato (fica verde),
 * mas aparece como "time da agência". Só os 8 últimos dígitos ficam guardados. Só o administrador cadastra.
 */
export function EquipeNumerosCard() {
  const { profile } = useAuth();
  const admin = profile?.role === "admin";
  const pode = admin || profile?.role === "gestor";
  const lista = useEquipeNumeros(pode);
  const salvar = useSalvarEquipeNumero();
  const arquivar = useArquivarEquipeNumero();
  const [nome, setNome] = useState("");
  const [tel, setTel] = useState("");
  if (!pode) return null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    salvar.mutate({ nome: nome.trim(), telefone: tel }, {
      onSuccess: () => { setNome(""); setTel(""); toast.success("Número da equipe salvo."); },
    });
  }

  return (
    <Card className="space-y-3 p-4" data-testid="equipe-numeros">
      <h3 className="flex items-center gap-2 font-medium text-slate-900"><Users className="size-4 text-blue-600" aria-hidden /> Números da equipe (último contato)</h3>
      <p className="text-sm text-slate-600">
        Quem da agência fala com os clientes nos grupos. A mensagem dessas pessoas conta como contato no quadro “Último contato com o cliente”
        e aparece como <strong>time da agência</strong>. O seu número (o do WhatsApp conectado) já é reconhecido sozinho.
        Guardamos só os últimos dígitos, não o número inteiro.
      </p>
      {lista.data && lista.data.length > 0 ? (
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
          {lista.data.map((n) => (
            <li key={n.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm" data-testid="equipe-numero">
              <span><b className="font-medium text-slate-900">{n.nome}</b> <span className="text-slate-500">· final {n.cauda.slice(-4)}</span></span>
              {admin && (
                <Button variant="ghost" className="px-2 py-1 text-xs" loading={arquivar.isPending && arquivar.variables === n.id}
                  onClick={async () => { if (await confirmar({ title: "Tirar este número?", message: `${n.nome} deixa de contar como time da agência.`, confirmLabel: "Tirar" })) arquivar.mutate(n.id); }}>
                  Tirar
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">Nenhum número da equipe cadastrado.</p>
      )}
      {(salvar.error || arquivar.error) && <Alert tone="error">{errorMessage(salvar.error ?? arquivar.error)}</Alert>}
      {admin && (
        <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={onSubmit}>
          <Field label="Nome">{(id) => <Input id={id} value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Ana (gestora)" />}</Field>
          <Field label="WhatsApp com DDD">{(id) => <Input id={id} value={tel} inputMode="tel" onChange={(e) => setTel(e.target.value)} placeholder="67 99999-9999" />}</Field>
          <Button type="submit" loading={salvar.isPending} disabled={!nome.trim() || tel.replace(/\D/g, "").length < 10} data-testid="equipe-numero-salvar">Adicionar</Button>
        </form>
      )}
    </Card>
  );
}
