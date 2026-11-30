"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { updateAiSettings, updateProfile, type SettingsState } from "@/app/(app)/settings/actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

function Status({ state }: { state: SettingsState }) {
  if (state.error) return <p role="alert" className="text-sm text-danger">{state.error}</p>;
  if (state.ok) return <p role="status" className="text-sm text-success">Gespeichert.</p>;
  return null;
}

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, action, pending] = useActionState(updateProfile, {});
  return (
    <form action={action} className="flex max-w-md flex-col gap-4">
      <div>
        <Label htmlFor="displayName">Name</Label>
        <Input id="displayName" name="displayName" defaultValue={displayName} maxLength={100} autoComplete="given-name" />
      </div>
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>{pending ? "Speichern …" : "Speichern"}</Button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function AiSettingsForm({ enabled, limit }: { enabled: boolean; limit: number }) {
  const [state, action, pending] = useActionState(updateAiSettings, {});
  return (
    <form action={action} className="flex max-w-md flex-col gap-5">
      <label className="flex items-center gap-3 text-[15px] text-ink">
        <input type="checkbox" name="aiEnabled" defaultChecked={enabled} className="h-4 w-4 accent-(--ink)" />
        KI-Funktionen aktivieren
      </label>
      <div>
        <Label htmlFor="limit">Monatliches KI-Kostenlimit (USD)</Label>
        <Input id="limit" name="limit" type="number" inputMode="decimal" min={0} max={1000} step="0.5" defaultValue={limit} />
        <p className="mt-1.5 text-xs text-muted">
          Ist das Limit erreicht, werden keine weiteren kostenpflichtigen KI-Anfragen ausgeführt, bis du es erhöhst.
        </p>
      </div>
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>{pending ? "Speichern …" : "Speichern"}</Button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function DeleteAccount() {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDelete() {
    setPending(true);
    setError(null);
    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm }),
    });
    if (res.ok) {
      router.replace("/login");
      router.refresh();
      return;
    }
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setError(body.error ?? "Der Account konnte nicht gelöscht werden.");
    setPending(false);
  }

  return (
    <div className="max-w-md space-y-4">
      <p className="text-sm leading-relaxed text-muted">
        Löscht deinen Account, alle Kleidungsstücke, Outfits, Bilder, Chatverläufe und Einstellungen dauerhaft. Dies kann
        nicht rückgängig gemacht werden. Exportiere vorher deine Daten, wenn du sie behalten möchtest.
      </p>
      <div>
        <Label htmlFor="confirm-delete">Zur Bestätigung „LÖSCHEN“ eingeben</Label>
        <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="button" variant="danger" disabled={confirm !== "LÖSCHEN" || pending} onClick={onDelete}>
        {pending ? "Wird gelöscht …" : "Account endgültig löschen"}
      </Button>
    </div>
  );
}
