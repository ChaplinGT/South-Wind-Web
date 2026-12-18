"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const options = [
  { value: "confirmado", label: "Confirmado" },
  { value: "enviado", label: "Enviado" },
  { value: "acreditado", label: "Acreditado" },
];

export function StageActions({ id, stage }: { id: string; stage: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const current = options.some((item) => item.value === stage) ? stage : "confirmado";

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const data = new FormData(event.currentTarget);
    const response = await fetch(`/api/admin/operaciones/${id}/etapa`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: data.get("stage") }),
    });
    const body = (await response.json()) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setError(body.error || "No se pudo actualizar la etapa.");
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-2 sm:grid-cols-[1fr_auto]">
      {error ? <p className="text-sm text-rose-700 sm:col-span-2">{error}</p> : null}
      <label>
        <span className="label">Etapa del aviso</span>
        <select className="input" name="stage" defaultValue={current}>
          {options.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <button className="btn-primary self-end" type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Actualizar etapa"}
      </button>
    </form>
  );
}
