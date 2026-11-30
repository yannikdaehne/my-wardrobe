"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteTripAction, type TripInput } from "@/app/(app)/trips/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { TripForm } from "./trip-form";

export function TripHeaderActions({ id, initial }: { id: string; initial: TripInput }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="secondary" onClick={() => setEdit(true)}>Bearbeiten</Button>
      <Button variant="ghost" onClick={() => setConfirm(true)}>Löschen</Button>
      <Dialog open={edit} onClose={() => setEdit(false)} title="Reise bearbeiten" variant="sheet">
        <TripForm id={id} initial={initial} onDone={() => setEdit(false)} />
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        pending={pending}
        title="Reise löschen?"
        description="Die Reise und ihre Packliste werden gelöscht. Deine Kleidungsstücke bleiben unberührt."
        confirmLabel="Reise löschen"
        onConfirm={() =>
          start(async () => {
            const r = await deleteTripAction(id);
            if (r.ok) router.push("/trips");
          })
        }
      />
    </>
  );
}
