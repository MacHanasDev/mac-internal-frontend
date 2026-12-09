"use client";

import { useEffect, useRef, useState } from "react";

export default function ProjectionScenarioDialog({ action, scenarioName, busy, error, onClose, onSubmit }: {
  action: "rename" | "delete";
  scenarioName: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(scenarioName);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} className="projection-scenario-dialog" aria-labelledby="scenario-dialog-heading" aria-describedby="scenario-dialog-description" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={event => { event.preventDefault(); onSubmit(name.trim()); }}>
      <div className="modal-header"><h2 id="scenario-dialog-heading">{action === "rename" ? "Rename scenario" : "Delete scenario?"}</h2></div>
      <div className="modal-body">
        <p id="scenario-dialog-description">{action === "rename" ? "Update the name for this scenario and its saved outlooks. The financial results stay the same." : <>Remove <strong>{scenarioName}</strong> and all its saved outlooks from the list. You can undo this after deleting.</>}</p>
        {error && <p className="banner error" role="alert">{error}</p>}
        {action === "rename" && <label>Scenario name<input autoFocus required maxLength={150} value={name} disabled={busy} onChange={event => setName(event.target.value)} /></label>}
      </div>
      <div className="modal-footer"><button autoFocus={action === "delete"} type="button" className="btn secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className={`btn ${action === "delete" ? "projection-delete" : "primary"}`} disabled={busy || (action === "rename" && !name.trim())}>{busy ? "Saving…" : action === "rename" ? "Save name" : "Delete scenario"}</button></div>
    </form>
  </dialog>;
}
