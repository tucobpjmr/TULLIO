// La scelta del cliente in «Nuova lista»: elenco con barra di ricerca in cima.
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ConfirmProvider } from "../../state/ConfirmContext.jsx";
import { NuovaListaModal } from "../../components/liste/modals/NuovaListaModal.jsx";

const CLIENTI = [
  { id: "c1", name: "ALBANESE ANTONIO" },
  { id: "c2", name: "ALBANESE TINA" },
  { id: "c3", name: "D'AMATO PATRIZIA" },
];

function apri() {
  const run = vi.fn(async () => true);
  const onClose = vi.fn();
  render(<NuovaListaModal clients={CLIENTI} onClose={onClose} onCreate={{ run, onError: vi.fn() }} />,
    { wrapper: ConfirmProvider });
  const campo = screen.getByRole("combobox", { name: "Cliente" });
  expect(document.activeElement).toBe(campo);
  fireEvent.click(campo);
  return { run, onClose, campo, cerca: screen.getByRole("searchbox", { name: "Cerca cliente" }) };
}
const nomi = () => screen.getAllByRole("option").map((o) => o.textContent);
const scrivi = (el, value) => fireEvent.change(el, { target: { value } });

describe("SelettoreCliente", () => {
  it("apre con la ricerca a fuoco e l'anagrafica intera", () => {
    const { cerca } = apri();
    expect(document.activeElement).toBe(cerca);
    expect(nomi()).toEqual([...CLIENTI.map((c) => c.name), "+ Nuovo cliente…"]);
  });

  it("filtra senza badare a ordine delle parole e apostrofi", () => {
    const { cerca } = apri();
    scrivi(cerca, "tina alb");
    expect(nomi()).toEqual(["ALBANESE TINA", "+ Nuovo cliente…"]);
    scrivi(cerca, "damato");
    expect(nomi()).toEqual(["D'AMATO PATRIZIA", "+ Nuovo cliente…"]);
  });

  it("il cliente toccato finisce nel campo e nel salvataggio", async () => {
    const { run, campo, cerca } = apri();
    scrivi(cerca, "tina");
    fireEvent.click(screen.getByRole("option", { name: "ALBANESE TINA" }));
    expect(campo.textContent).toContain("ALBANESE TINA");
    expect(screen.queryByRole("searchbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Crea lista" }));
    await waitFor(() => expect(run).toHaveBeenCalledWith(expect.objectContaining({ clientId: "c2" })));
  });

  it("Invio sceglie il primo risultato senza inviare il form", () => {
    const { run, campo, cerca } = apri();
    scrivi(cerca, "patrizia");
    fireEvent.keyDown(cerca, { key: "Enter" });
    expect(campo.textContent).toContain("D'AMATO PATRIZIA");
    expect(run).not.toHaveBeenCalled();
  });

  it("nessun risultato: lo dice, e resta «+ Nuovo cliente…»", () => {
    const { cerca } = apri();
    scrivi(cerca, "zzz");
    expect(screen.getByRole("status").textContent).toMatch(/nessun cliente/i);
    expect(nomi()).toEqual(["+ Nuovo cliente…"]);
  });

  it("Esc chiude l'elenco, non il modale", () => {
    const { onClose, cerca } = apri();
    fireEvent.keyDown(cerca, { key: "Escape" });
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});
