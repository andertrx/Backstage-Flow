/**
 * Escolha da conta de anúncio com filtro por empresa (cliente), as duas listas em ordem alfabética.
 * Sem empresa escolhida, a lista de contas mostra todas (agrupadas pela empresa, em ordem).
 */
import { useMemo, useState } from "react";
import { Field, Select } from "@/components/ui/field.tsx";
import { useMetaAccounts } from "@/features/ads-builder/api.ts";

const byName = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base", numeric: true });

export function AccountPicker({ value, onChange, label = "Conta de anúncio", disabled }: {
  value: string; onChange: (accountId: string) => void; label?: string; disabled?: boolean;
}) {
  const accounts = useMetaAccounts();
  const [clientId, setClientId] = useState("");
  const clients = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of accounts.data ?? []) m.set(a.client_id, a.client_name);
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => byName(a.name, b.name));
  }, [accounts.data]);
  const list = useMemo(() => (accounts.data ?? [])
    .filter((a) => !clientId || a.client_id === clientId)
    .sort((a, b) => byName(a.client_name, b.client_name) || byName(a.name, b.name)), [accounts.data, clientId]);

  function chooseClient(id: string) {
    setClientId(id);
    const own = (accounts.data ?? []).filter((a) => a.client_id === id);
    // Empresa com uma conta só: já escolhe. Conta escolhida de outra empresa: limpa.
    if (own.length === 1) onChange(own[0].id);
    else if (id && !own.some((a) => a.id === value)) onChange("");
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="conta-picker">
      <Field label="Empresa">
        {(id) => (
          <Select id={id} value={clientId} disabled={disabled} onChange={(e) => chooseClient(e.target.value)}>
            <option value="">Todas as empresas</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
      </Field>
      <Field label={label}>
        {(id) => (
          <Select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
            <option value="">Escolha a conta...</option>
            {list.map((a) => <option key={a.id} value={a.id}>{clientId ? a.name : `${a.client_name} — ${a.name}`}</option>)}
          </Select>
        )}
      </Field>
    </div>
  );
}
