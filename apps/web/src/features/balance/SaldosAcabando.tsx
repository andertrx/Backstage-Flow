import { horarioVigente, normalizarHorarios, ordenarUrgentes, platformName, precisaAvisar, shownAvailableMicros, textoUrgencia, urgenciaDoSaldo } from "@backstage/shared";
import { AlertTriangle, BellRing, Settings2, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Field, Input } from "@/components/ui/field.tsx";
import { Modal } from "@/components/ui/modal.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { useAuth } from "@/features/auth/AuthProvider.tsx";
import { errorMessage } from "@/lib/errors.ts";
import { formatMoney } from "@/lib/format.ts";
import { toast } from "@/lib/toastStore.ts";
import { useAccountBalances } from "./api.ts";
import { type SaldoAvisoConfig, useMarcarSaldoAvisoVisto, useSalvarSaldoAviso, useSaldoAvisoConfig, useSaldoAvisoVisto } from "./avisoApi.ts";
import type { AccountBalance } from "./types.ts";

const SEM_FILTRO = { clientId: null, platform: null, accountId: null };

/** Contas urgentes (sem saldo ou acabando em até `dias` dias), da mais urgente para a menos. O RLS já limita ao que a pessoa pode ver. */
function useUrgentes(dias: number) {
  const q = useAccountBalances(SEM_FILTRO);
  const linhas = useMemo(
    () => ordenarUrgentes((q.data ?? []).flatMap((b) => { const urgencia = urgenciaDoSaldo(b, dias); return urgencia ? [{ ...b, urgencia }] : []; })),
    [q.data, dias],
  );
  return { linhas, carregando: q.isPending, total: q.data?.length ?? 0 };
}

const dinheiro = (b: AccountBalance) => {
  const v = shownAvailableMicros(b);
  return v == null || !b.currency ? "—" : formatMoney(v / 1_000_000, b.currency);
};

function Linha({ b }: { b: ReturnType<typeof useUrgentes>["linhas"][number] }) {
  const critico = b.urgencia.tipo === "sem_saldo" || (b.urgencia.dias ?? 9) < 1;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm" data-testid="saldo-linha" data-tipo={b.urgencia.tipo}>
      <span className="min-w-0">
        <b className="font-medium text-slate-900">{b.client_name}</b>
        <span className="text-slate-500"> · {platformName(b.platform_id)} · {b.name}</span>
      </span>
      <span className="flex items-center gap-3">
        <span className="tabular-nums text-slate-700">{dinheiro(b)}</span>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${critico ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
          <AlertTriangle className="size-3.5" aria-hidden /> {textoUrgencia(b.urgencia)}
        </span>
        {b.urgencia.desatualizado && <span className="text-xs text-slate-400" title="A última verificação tem mais de 24 horas.">dado antigo</span>}
      </span>
    </li>
  );
}

/** Etapa 59 — painel "Saldos acabando" no topo do Dashboard + pop-up de cobrança nos horários da agência. */
export function SaldosAcabando() {
  const { profile } = useAuth();
  const podeConfigurar = profile?.role === "admin" || profile?.role === "gestor";
  const config = useSaldoAvisoConfig();
  const cfg = config.data;
  const { linhas, carregando, total } = useUrgentes(cfg?.dias_antes ?? 2);
  const [abrirConfig, setAbrirConfig] = useState(false);
  if (config.isPending || carregando || total === 0) return null; // sem contas de anúncio visíveis, não há o que mostrar

  return (
    <>
      <Card className="space-y-2 p-4" data-testid="saldos-acabando" data-ligado={cfg?.ligado ? "1" : "0"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Wallet className="size-4 text-blue-600" aria-hidden /> Saldos acabando
            {linhas.length > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700" data-testid="saldos-contagem">{linhas.length}</span>}
          </h2>
          {podeConfigurar && (
            <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setAbrirConfig(true)} data-testid="saldos-configurar">
              <Settings2 className="size-3.5" aria-hidden /> Configurar aviso
            </Button>
          )}
        </div>
        {linhas.length === 0 ? (
          <p className="text-sm text-slate-500" data-testid="saldos-vazio">Nenhum saldo acabando nos próximos {cfg?.dias_antes ?? 2} dias.</p>
        ) : (
          <ul className="divide-y divide-slate-100">{linhas.map((b) => <Linha key={b.ad_account_id} b={b} />)}</ul>
        )}
        <p className="text-xs text-slate-500">
          Conta com saldo informado pela plataforma e gasto dos últimos 2 dias. Cartão de crédito não entra (não há dinheiro na conta).
          {cfg?.ligado ? ` O aviso aparece às ${cfg.horarios.join(" e ")} enquanto o saldo não for reposto.` : " O pop-up de aviso está desligado."}
        </p>
      </Card>
      {cfg?.ligado && <PopupSaldo linhas={linhas} config={cfg} />}
      {abrirConfig && cfg && <ConfigModal config={cfg} onClose={() => setAbrirConfig(false)} />}
    </>
  );
}

/** O pop-up: aparece a cada horário configurado, enquanto houver conta urgente que a pessoa ainda não viu depois desse horário. */
function PopupSaldo({ linhas, config }: { linhas: ReturnType<typeof useUrgentes>["linhas"]; config: SaldoAvisoConfig }) {
  const visto = useSaldoAvisoVisto();
  const marcar = useMarcarSaldoAvisoVisto();
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const vigente = horarioVigente(config.horarios, agora);
  const pendentes = visto.data ? linhas.filter((b) => precisaAvisar(vigente, visto.data[b.ad_account_id])) : [];
  if (!visto.data || pendentes.length === 0) return null;
  const fechar = () => marcar.mutate(pendentes.map((b) => b.ad_account_id));
  return (
    <Modal title="Saldos acabando: hora de cobrar" open onClose={fechar} size="lg">
      <div className="space-y-3" data-testid="saldo-popup">
        <p className="flex items-start gap-2 text-sm text-slate-700">
          <BellRing className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          {pendentes.length === 1 ? "Este cliente precisa de pagamento para não ficar sem anúncios:" : `${pendentes.length} clientes precisam de pagamento para não ficar sem anúncios:`}
        </p>
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200 px-3">{pendentes.map((b) => <Linha key={b.ad_account_id} b={b} />)}</ul>
        <p className="text-xs text-slate-500">Depois do pagamento o saldo sobe e a conta sai da lista sozinha. Se ainda estiver acabando, o aviso volta no próximo horário.</p>
        <div className="flex justify-end">
          <Button onClick={fechar} loading={marcar.isPending} data-testid="saldo-popup-ok">Entendi, vou cobrar</Button>
        </div>
      </div>
    </Modal>
  );
}

function ConfigModal({ config, onClose }: { config: SaldoAvisoConfig; onClose: () => void }) {
  const salvar = useSalvarSaldoAviso();
  const [ligado, setLigado] = useState(config.ligado);
  const [dias, setDias] = useState(String(config.dias_antes));
  const [horarios, setHorarios] = useState(config.horarios.join(", "));
  const lista = normalizarHorarios(horarios.split(/[,\s;]+/).filter(Boolean));
  const okDias = /^\d+$/.test(dias) && Number(dias) >= 1 && Number(dias) <= 30;
  const ok = okDias && lista.length >= 1 && lista.length <= 6;
  return (
    <Modal title="Aviso de saldo acabando" open onClose={onClose}>
      <form className="space-y-4" data-testid="saldo-config" onSubmit={(e) => {
        e.preventDefault();
        salvar.mutate({ ligado, dias_antes: Number(dias), horarios: lista }, { onSuccess: () => { toast.success("Aviso de saldo salvo."); onClose(); } });
      }}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-slate-700">Mostrar o pop-up de cobrança</span>
          <Switch checked={ligado} onChange={setLigado} label="Mostrar o pop-up de cobrança" />
        </div>
        <Field label="Avisar quando o saldo durar até (dias)" hint="De 1 a 30. Ex.: 2 avisa quando o saldo acaba em até 2 dias.">
          {(id) => <Input id={id} inputMode="numeric" value={dias} onChange={(e) => setDias(e.target.value)} data-testid="saldo-config-dias" />}
        </Field>
        <Field label="Horários do pop-up" hint={lista.length ? `Vai aparecer às ${lista.join(" e ")} (horário de Brasília). De 1 a 6 horários, separados por vírgula.` : "Escreva os horários assim: 09:00, 15:00"}>
          {(id) => <Input id={id} value={horarios} onChange={(e) => setHorarios(e.target.value)} placeholder="09:00, 15:00" data-testid="saldo-config-horarios" />}
        </Field>
        {salvar.error && <Alert tone="error">{errorMessage(salvar.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>Cancelar</Button>
          <Button type="submit" loading={salvar.isPending} disabled={!ok} data-testid="saldo-config-salvar">Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}
