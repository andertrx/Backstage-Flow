import { CONTRATO_SITUACAO_ROTULO, parseValorBr, proximoVencimento, venceEmBreve } from "@backstage/shared";
import { FileSignature, History, Pause, Play, Repeat, XCircle } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { Field, Input, Select, Textarea } from "@/components/ui/field.tsx";
import { Modal } from "@/components/ui/modal.tsx";
import { errorMessage } from "@/lib/errors.ts";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format.ts";
import { type Contrato, type ContratoInput, useContratos, useEncerrarContrato, useMotivosSaida, usePausarContrato, useSalvarContrato } from "./contratosApi.ts";

/**
 * Etapa 63.1 — aba "Contrato" na ficha do cliente (só o administrador vê). Fee mensal, vencimento, vigência, reajuste e situação.
 * Trocar o contrato cria uma versão nova e guarda a anterior no histórico; encerrar pede a data e o motivo da saída.
 */
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

export function ContratoTab({ clienteId, clienteNome }: { clienteId: string; clienteNome: string }) {
  const q = useContratos(clienteId);
  const pausar = usePausarContrato();
  const [form, setForm] = useState<"novo" | "trocar" | null>(null);
  const [encerrar, setEncerrar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const contratos = q.data ?? [];
  const vigente = contratos.find((c) => c.situacao === "ativo" || c.situacao === "pausado") ?? null;
  const historico = contratos.filter((c) => c !== vigente);
  const hoje = hojeSP();

  if (q.isPending) return <div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-label="Carregando o contrato" />;
  if (q.error) return <Alert tone="error">{errorMessage(q.error)}</Alert>;

  return (
    <div className="space-y-4" data-testid="contrato-tab">
      {erro && <Alert tone="error">{erro}</Alert>}
      {vigente ? (
        <Card className="space-y-5 p-6" data-testid="contrato-vigente" data-situacao={vigente.situacao}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                <FileSignature className="size-4 text-blue-600" aria-hidden /> Contrato vigente
              </p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-950" data-testid="contrato-fee">
                {formatMoney(vigente.fee_mensal, vigente.moeda)}<span className="text-base font-normal text-slate-500"> /mês</span>
              </p>
            </div>
            <Badge tone={vigente.situacao === "ativo" ? "success" : "warning"} data-testid="contrato-situacao">{CONTRATO_SITUACAO_ROTULO[vigente.situacao]}</Badge>
          </div>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Info rotulo="Vencimento">Todo dia {vigente.dia_vencimento}
              {vigente.situacao === "ativo" && <span className="block text-xs text-slate-500">Próximo: {formatDate(proximoVencimento(vigente.dia_vencimento, hoje))}</span>}
            </Info>
            <Info rotulo="Início">{formatDate(vigente.inicio)}</Info>
            <Info rotulo="Fim">
              {vigente.fim ? formatDate(vigente.fim) : "Sem data de fim"}
              <span className="block text-xs text-slate-500">{vigente.renovacao_automatica ? "Renova automaticamente" : "Não renova sozinho"}</span>
              {venceEmBreve(vigente.fim, hoje) && <span className="mt-1 block"><Badge tone="warning">Vence em menos de 30 dias</Badge></span>}
            </Info>
            <Info rotulo="Reajuste">{vigente.reajuste_em ? formatDate(vigente.reajuste_em) : "—"}
              {vigente.reajuste_obs && <span className="block text-xs text-slate-500">{vigente.reajuste_obs}</span>}
            </Info>
          </dl>
          {vigente.observacao && <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{vigente.observacao}</p>}
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setForm("trocar")} data-testid="contrato-trocar"><Repeat className="size-4" aria-hidden /> Trocar contrato</Button>
            <Button variant="secondary" loading={pausar.isPending} data-testid="contrato-pausar"
              onClick={() => { setErro(null); pausar.mutate({ id: vigente.id, pausar: vigente.situacao === "ativo" }, { onError: (e) => setErro(errorMessage(e)) }); }}>
              {vigente.situacao === "ativo" ? <><Pause className="size-4" aria-hidden /> Pausar</> : <><Play className="size-4" aria-hidden /> Retomar</>}
            </Button>
            <Button variant="secondary" className="text-red-700" onClick={() => setEncerrar(true)} data-testid="contrato-encerrar"><XCircle className="size-4" aria-hidden /> Encerrar</Button>
          </div>
          <p className="text-xs text-slate-500">Trocar o contrato (por exemplo, novo valor) guarda o atual no histórico. Só o administrador vê esta aba.</p>
        </Card>
      ) : (
        <Card>
          <EmptyState icon={FileSignature} title="Nenhum contrato vigente"
            description={historico.length ? "O último contrato foi encerrado. Cadastre um novo se o cliente voltou." : `Cadastre quanto ${clienteNome} paga por mês e o dia do vencimento.`}
            action={<Button onClick={() => setForm("novo")} data-testid="contrato-novo">Cadastrar contrato</Button>} />
        </Card>
      )}

      {historico.length > 0 && (
        <Card className="p-6" data-testid="contrato-historico">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800"><History className="size-4 text-slate-400" aria-hidden /> Histórico do contrato</h3>
          <ol className="space-y-3 border-l-2 border-slate-100 pl-4">
            {historico.map((c) => (
              <li key={c.id} className="text-sm" data-testid="contrato-historico-item">
                <span className="font-medium text-slate-800">{formatMoney(c.fee_mensal, c.moeda)}/mês</span>
                <span className="text-slate-500"> · desde {formatDate(c.inicio)} · {CONTRATO_SITUACAO_ROTULO[c.situacao]}</span>
                {c.situacao === "encerrado" && (
                  <span className="block text-xs text-red-700">Encerrado em {c.encerrado_em ? formatDate(c.encerrado_em) : "—"}{c.motivo_saida ? ` · ${c.motivo_saida}` : ""}{c.motivo_obs ? ` · ${c.motivo_obs}` : ""}</span>
                )}
                <span className="block text-xs text-slate-400">Cadastrado por {c.criado_por_nome ?? "—"} em {formatDateTime(c.created_at)}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {form && <ContratoForm clienteId={clienteId} base={form === "trocar" ? vigente : null} onClose={() => setForm(null)} />}
      {encerrar && vigente && <EncerrarModal contrato={vigente} onClose={() => setEncerrar(false)} />}
    </div>
  );
}

function Info({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return <div><dt className="text-xs text-slate-500">{rotulo}</dt><dd className="mt-0.5 font-medium text-slate-800">{children}</dd></div>;
}

function ContratoForm({ clienteId, base, onClose }: { clienteId: string; base: Contrato | null; onClose: () => void }) {
  const salvar = useSalvarContrato();
  const [fee, setFee] = useState(base ? base.fee_mensal.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "");
  const [moeda, setMoeda] = useState<"BRL" | "USD">(base?.moeda ?? "BRL");
  const [dia, setDia] = useState(String(base?.dia_vencimento ?? 10));
  const [inicio, setInicio] = useState(hojeSP());
  const [fim, setFim] = useState(base?.fim ?? "");
  const [renova, setRenova] = useState(base?.renovacao_automatica ?? true);
  const [reajuste, setReajuste] = useState(base?.reajuste_em ?? "");
  const [reajusteObs, setReajusteObs] = useState(base?.reajuste_obs ?? "");
  const [obs, setObs] = useState(base?.observacao ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const valor = parseValorBr(fee);

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (valor == null) return setErro("Informe o valor mensal, por exemplo 3.500,00.");
    if (!inicio) return setErro("Informe o início do contrato.");
    if (fim && fim < inicio) return setErro("O fim não pode ser antes do início.");
    const input: ContratoInput = { fee_mensal: valor, moeda, dia_vencimento: Number(dia), inicio, fim, renovacao_automatica: renova, reajuste_em: reajuste, reajuste_obs: reajusteObs, observacao: obs };
    salvar.mutate({ clienteId, input }, { onSuccess: onClose, onError: (er) => setErro(errorMessage(er)) });
  }

  return (
    <Modal title={base ? "Trocar contrato" : "Cadastrar contrato"} open onClose={onClose} size="lg">
      <form className="space-y-4" onSubmit={enviar} data-testid="contrato-form">
        {base && <Alert tone="info">O contrato atual ({formatMoney(base.fee_mensal, base.moeda)}/mês) vai para o histórico e este passa a valer a partir do início abaixo.</Alert>}
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem_9rem]">
          <Field label="Valor mensal (fee)" hint={valor != null ? `= ${formatMoney(valor, moeda)} por mês` : "Ex.: 3.500,00"}>
            {(id) => <Input id={id} inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="3.500,00" data-testid="contrato-fee-input" />}
          </Field>
          <Field label="Moeda">{(id) => <Select id={id} value={moeda} onChange={(e) => setMoeda(e.target.value as "BRL" | "USD")}><option value="BRL">Real (R$)</option><option value="USD">Dólar (US$)</option></Select>}</Field>
          <Field label="Vence todo dia">{(id) => (
            <Select id={id} value={dia} onChange={(e) => setDia(e.target.value)} data-testid="contrato-dia">
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
          )}</Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Início">{(id) => <Input id={id} type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} data-testid="contrato-inicio" />}</Field>
          <Field label="Fim (opcional)" hint="Deixe em branco se não tiver data para acabar.">{(id) => <Input id={id} type="date" value={fim} onChange={(e) => setFim(e.target.value)} data-testid="contrato-fim" />}</Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={renova} onChange={(e) => setRenova(e.target.checked)} /> Renova automaticamente</label>
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <Field label="Próximo reajuste (opcional)">{(id) => <Input id={id} type="date" value={reajuste} onChange={(e) => setReajuste(e.target.value)} />}</Field>
          <Field label="Como reajusta (opcional)">{(id) => <Input id={id} value={reajusteObs} maxLength={200} onChange={(e) => setReajusteObs(e.target.value)} placeholder="Ex.: IPCA anual" />}</Field>
        </div>
        <Field label="Observação (opcional)">{(id) => <Textarea id={id} rows={3} maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} />}</Field>
        {erro && <Alert tone="error">{erro}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={salvar.isPending} data-testid="contrato-salvar">{base ? "Trocar contrato" : "Salvar contrato"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function EncerrarModal({ contrato, onClose }: { contrato: Contrato; onClose: () => void }) {
  const motivos = useMotivosSaida();
  const encerrar = useEncerrarContrato();
  const [data, setData] = useState(hojeSP());
  const [motivo, setMotivo] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Modal title="Encerrar contrato" open onClose={onClose}>
      <form className="space-y-4" data-testid="contrato-encerrar-form" onSubmit={(e) => {
        e.preventDefault();
        setErro(null);
        if (!motivo) return setErro("Escolha o motivo da saída.");
        encerrar.mutate({ id: contrato.id, data, motivo, obs }, { onSuccess: onClose, onError: (er) => setErro(errorMessage(er)) });
      }}>
        <p className="text-sm text-slate-600">O contrato de {formatMoney(contrato.fee_mensal, contrato.moeda)}/mês fica no histórico como encerrado. Nada é apagado.</p>
        <Field label="Encerrado em">{(id) => <Input id={id} type="date" value={data} min={contrato.inicio} onChange={(e) => setData(e.target.value)} />}</Field>
        <Field label="Motivo da saída">{(id) => (
          <Select id={id} value={motivo} onChange={(e) => setMotivo(e.target.value)} data-testid="contrato-motivo">
            <option value="">Escolha…</option>
            {(motivos.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </Select>
        )}</Field>
        <Field label="Observação (opcional)">{(id) => <Input id={id} value={obs} maxLength={300} onChange={(e) => setObs(e.target.value)} />}</Field>
        {erro && <Alert tone="error">{erro}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="danger" loading={encerrar.isPending} data-testid="contrato-encerrar-confirmar">Encerrar contrato</Button>
        </div>
      </form>
    </Modal>
  );
}
