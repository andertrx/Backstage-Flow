import {
  type ContatoFiltro, contagemPorCor, dataHoraBr, faixaNaRegua, filtrarContatos, ordenarContatos, posicaoNaRegua, quemContato,
  REGUA_FAIXAS, REGUA_MARCAS, textoContato,
} from "@backstage/shared";
import { Bell, ChevronsRight, HeartHandshake, PhoneCall, Search, Table2, BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { Input } from "@/components/ui/field.tsx";
import { ListSkeleton } from "@/components/ui/skeleton.tsx";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import { useUltimoContato } from "./api.ts";
import { BarraSaude, COR, ContatoIcone, ORDEM_CORES } from "./contatoVisual.tsx";
import { RegistrarContatoModal } from "./RegistrarContato.tsx";

/**
 * Etapa 57 — aba "Relacionamento": há quanto tempo falamos com cada cliente, pelos grupos de WhatsApp.
 *  1) "Saúde da carteira": quantos clientes em cada cor (a legenda também filtra).
 *  2) Régua de dias: cada cliente é uma linha; o marcador mostra a distância em dias, sobre faixas verde / amarela / vermelha.
 *  3) A mesma informação em tabela (acessível e para conferir as datas).
 * A cor nunca vem sozinha: tem ícone, rótulo e texto ("há 7 dias · cliente"). Os avisos que o próprio CRM manda no grupo contam e aparecem como “aviso do CRM”.
 */
type Vista = "grafico" | "tabela";

export function RelacionamentoPage() {
  const q = useUltimoContato();
  const [filtro, setFiltro] = useState<ContatoFiltro>("todos");
  const [busca, setBusca] = useState("");
  const [vista, setVista] = useState<Vista>("grafico");
  // Etapa 61: registrar um contato por fora do WhatsApp (ligação, reunião...). null = janela fechada; "" = sem cliente escolhido.
  const [registrar, setRegistrar] = useState<string | null>(null);
  const clientes = useMemo(() => [...new Map((q.data ?? []).map((l) => [l.cliente_id, { id: l.cliente_id, nome: l.cliente_nome }])).values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [q.data]);
  const todas = useMemo(() => ordenarContatos(q.data ?? []), [q.data]);
  const contagem = useMemo(() => contagemPorCor(todas), [todas]);
  const lista = useMemo(() => filtrarContatos(todas, filtro, busca), [todas, filtro, busca]);
  const total = todas.length;
  const atencao = contagem.vermelho + contagem.amarelo;

  return (
    <div className="min-w-0 max-w-full space-y-6" data-testid="relacionamento">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><HeartHandshake className="size-6 text-blue-600" aria-hidden /> Relacionamento</h1>
          <p className="mt-1 text-sm text-slate-500">Há quanto tempo falamos com cada cliente, pelas mensagens nos grupos de WhatsApp (sem ler o texto) e pelos contatos que você registra.</p>
        </div>
        {clientes.length > 0 && (
          <Button variant="secondary" onClick={() => setRegistrar("")} data-testid="rel-registrar">
            <PhoneCall className="size-4" aria-hidden /> Registrar contato por fora
          </Button>
        )}
      </div>
      {registrar !== null && <RegistrarContatoModal clientes={clientes} clienteInicial={registrar || null} onClose={() => setRegistrar(null)} />}

      {q.isPending ? <ListSkeleton label="Carregando o último contato" rows={6} />
        : q.error ? <Alert tone="error">{errorMessage(q.error)}</Alert>
        : total === 0 ? (
          <Card>
            <EmptyState icon={HeartHandshake} title="Nenhum cliente com grupo ligado ainda"
              description="Quando você ligar o grupo de WhatsApp de um cliente (Operações → Envios semanais), ele entra aqui sozinho." />
          </Card>
        ) : (
          <>
            {/* 1) Saúde da carteira */}
            <Card className="space-y-4 p-5" data-testid="rel-saude">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Saúde da carteira</p>
                  <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
                    <span className="tabular-nums" data-testid="rel-em-dia">{contagem.verde}</span>
                    <span className="text-xl font-normal text-slate-500"> de {total} em dia</span>
                  </p>
                </div>
                <p className={cn("text-sm", atencao > 0 ? "font-medium text-slate-800" : "text-slate-500")} data-testid="rel-atencao">
                  {atencao === 0 ? "Nenhum cliente pedindo atenção." : `${atencao} ${atencao === 1 ? "cliente pede" : "clientes pedem"} atenção` + (contagem.vermelho > 0 ? ` (${contagem.vermelho} sem contato há 5 dias ou mais)` : "")}
                </p>
              </div>
              <BarraSaude contagem={contagem} total={total} onPick={setFiltro} ativo={filtro} />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Filtrar por situação">
                {ORDEM_CORES.map((c) => (
                  <button key={c} type="button" aria-pressed={filtro === c} onClick={() => setFiltro(filtro === c ? "todos" : c)} data-testid={`rel-filtro-${c}`}
                    className={cn("rounded-xl p-3 text-left ring-1 transition hover:ring-2", COR[c].faixa, filtro === c ? cn("ring-2", COR[c].ring) : "ring-slate-200")}>
                    <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700"><ContatoIcone cor={c} /> {COR[c].curto}</span>
                    <span className="mt-1 block text-2xl font-semibold tabular-nums text-slate-950">{contagem[c]}</span>
                    <span className="block text-xs text-slate-500">{COR[c].label}</span>
                  </button>
                ))}
              </div>
            </Card>

            {/* 2) Filtros e vista */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-52 flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
                <Input aria-label="Buscar cliente" placeholder="Buscar cliente ou grupo" className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} data-testid="rel-busca" />
              </div>
              {filtro !== "todos" && (
                <button type="button" className="text-xs font-medium text-blue-700 hover:underline" onClick={() => setFiltro("todos")} data-testid="rel-limpar">
                  Mostrando só “{COR[filtro].curto}” · limpar filtro
                </button>
              )}
              <div className="ml-auto inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Forma de ver">
                {([["grafico", "Gráfico", BarChart3], ["tabela", "Tabela", Table2]] as const).map(([v, nome, Icon]) => (
                  <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} data-testid={`rel-vista-${v}`}
                    className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition", vista === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}>
                    <Icon className="size-3.5" aria-hidden /> {nome}
                  </button>
                ))}
              </div>
            </div>

            {lista.length === 0 ? (
              <Card className="p-6 text-center text-sm text-slate-500" data-testid="rel-vazio">Nenhum cliente neste filtro.</Card>
            ) : vista === "grafico" ? <Regua linhas={lista} onRegistrar={setRegistrar} /> : <Tabela linhas={lista} onRegistrar={setRegistrar} />}

            <p className="flex items-start gap-2 text-xs text-slate-500">
              <Bell className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                Você recebe um aviso (sino) quando um cliente passa de 5 dias sem contato, conferido às 8h e às 16h. Os avisos que o próprio CRM manda no grupo contam e aparecem como “aviso do CRM”.
                “Informado à mão” é a data que passamos no começo; mensagens reais mais novas passam por cima sozinhas.
              </span>
            </p>
          </>
        )}
    </div>
  );
}

type Linha = ReturnType<typeof ordenarContatos>[number];

/** Régua de dias: cada cliente numa linha; o marcador fica a N dias de "hoje", sobre as faixas de cor. */
function Regua({ linhas, onRegistrar }: { linhas: Linha[]; onRegistrar: (id: string) => void }) {
  return (
    <Card className="p-4 sm:p-5" data-testid="rel-regua">
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-[minmax(9rem,14rem)_1fr_minmax(9rem,12rem)]">
        {/* Eixo (só no computador; no celular os dias vêm no texto de cada linha) */}
        <div className="hidden sm:block" />
        <div className="relative mb-1 hidden h-10 sm:block" aria-hidden>
          {REGUA_FAIXAS.map((f) => {
            const p = faixaNaRegua(f);
            return <span key={f.cor} className={cn("absolute top-0 truncate px-1 text-[11px] font-medium", COR[f.cor].text)} style={{ left: `${p.left}%`, width: `${p.width}%` }}>{f.rotulo}</span>;
          })}
          {REGUA_MARCAS.map((m) => (
            <span key={m.dias} className="absolute bottom-0 -translate-x-1/2 text-[11px] tabular-nums text-slate-500" style={{ left: `${m.pct}%` }}>{m.rotulo}</span>
          ))}
        </div>
        <div className="hidden sm:block" />
      </div>
      <ul className="divide-y divide-slate-100" aria-label="Clientes por tempo sem contato">
        {linhas.map((l) => <ReguaLinha key={l.cliente_id} l={l} onRegistrar={onRegistrar} />)}
      </ul>
      <p className="mt-2 hidden text-[11px] text-slate-500 sm:block">Cada marcação é um dia. À direita de “14+”, o marcador fica na ponta e o texto diz quantos dias são.</p>
    </Card>
  );
}

function ReguaLinha({ l, onRegistrar }: { l: Linha; onRegistrar: (id: string) => void }) {
  const r = l.resumo;
  const pos = posicaoNaRegua(r.dias);
  const lado = pos ? (pos.pct < 35 ? "left-0" : pos.pct > 65 ? "right-0" : "left-1/2 -translate-x-1/2") : "left-0";
  const quando = r.ultima ? dataHoraBr(r.ultima) : null;
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-2 sm:grid-cols-[minmax(9rem,14rem)_1fr_minmax(9rem,12rem)]" data-testid="rel-linha" data-cor={r.cor}>
      <span className="flex min-w-0 items-center gap-1">
        <Link to={`/clientes/${l.cliente_id}`} className="min-w-0 truncate text-sm font-medium text-slate-900 hover:text-blue-700">{l.cliente_nome}</Link>
        <button type="button" onClick={() => onRegistrar(l.cliente_id)} aria-label={`Registrar contato por fora com ${l.cliente_nome}`} title="Registrar ligação, reunião ou outro contato por fora"
          className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-500" data-testid="rel-registrar-linha">
          <PhoneCall className="size-3.5" aria-hidden />
        </button>
      </span>
      <span className={cn("flex items-center justify-end gap-1.5 text-xs sm:col-start-3 sm:row-start-1 sm:justify-start", COR[r.cor].text)}>
        <ContatoIcone cor={r.cor} className="size-3.5" /> <span data-testid="rel-texto">{textoContato(r, l.desde)}</span>
      </span>
      <div className="group relative col-span-2 h-6 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        {REGUA_FAIXAS.map((f) => {
          const p = faixaNaRegua(f);
          return <span key={f.cor} className={cn("absolute inset-y-1 first:rounded-l-md last:rounded-r-md", COR[f.cor].faixa)} style={{ left: `${p.left}%`, width: `${p.width}%` }} aria-hidden />;
        })}
        {pos ? (
          <>
            <span className={cn("absolute left-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full opacity-50", COR[r.cor].dot)} style={{ width: `${pos.pct}%` }} aria-hidden />
            <button type="button" className={cn("absolute top-1/2 grid size-3.5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full ring-2 ring-[var(--chart-surface,#fff)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-500", COR[r.cor].dot)}
              style={{ left: `${pos.pct}%` }} data-testid="rel-marcador"
              aria-label={`${l.cliente_nome}: ${textoContato(r, l.desde)}, ${COR[r.cor].curto}`}>
              {pos.alemDaPonta && <ChevronsRight className="size-2.5 text-white" aria-hidden />}
            </button>
            <span role="tooltip" className={cn("pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-[16rem] rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block group-focus-within:block", lado)}>
              <b className="block font-medium">{l.cliente_nome}</b>
              {l.grupo_nome && <span className="block opacity-80">{l.grupo_nome}</span>}
              <span className="block">{quando ? `Última mensagem: ${quando}` : "Sem mensagem"}{r.lado ? ` · ${quemContato(r)}` : ""}</span>
              <span className="block opacity-80">{COR[r.cor].curto}</span>
            </span>
          </>
        ) : (
          <span className="absolute inset-y-0 left-0 flex items-center pl-2 text-[11px] italic text-slate-400" data-testid="rel-sem-dado">ainda sem mensagem desde que começamos a contar</span>
        )}
      </div>
    </li>
  );
}

function Tabela({ linhas, onRegistrar }: { linhas: Linha[]; onRegistrar: (id: string) => void }) {
  return (
    <Card className="max-w-full overflow-hidden" data-testid="rel-tabela">
      <div className="max-w-full overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">Cliente</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Situação</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Último contato</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Quem</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Dias</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Grupo</th>
              <th scope="col" className="relative px-4 py-2.5 text-right font-medium"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhas.map((l) => (
              <tr key={l.cliente_id} data-testid="rel-tabela-linha" data-cor={l.resumo.cor}>
                <td className="px-4 py-2.5 font-medium text-slate-900"><Link to={`/clientes/${l.cliente_id}`} className="hover:text-blue-700">{l.cliente_nome}</Link></td>
                <td className="px-4 py-2.5"><span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", COR[l.resumo.cor].text)}><ContatoIcone cor={l.resumo.cor} className="size-3.5" /> {COR[l.resumo.cor].curto}</span></td>
                <td className="px-4 py-2.5 tabular-nums text-slate-700">{l.resumo.ultima ? dataHoraBr(l.resumo.ultima) : "—"}</td>
                <td className="px-4 py-2.5 text-slate-700">{l.resumo.lado ? quemContato(l.resumo) : "—"}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{l.resumo.dias ?? "—"}</td>
                <td className="px-4 py-2.5 text-slate-500">{l.grupo_nome ?? "—"}</td>
                <td className="px-4 py-2.5 text-right">
                  <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => onRegistrar(l.cliente_id)} data-testid="rel-registrar-tabela" aria-label={`Registrar contato por fora com ${l.cliente_nome}`}>
                    <PhoneCall className="size-3.5" aria-hidden /> Registrar
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
