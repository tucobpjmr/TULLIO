import { useEffect, useId, useMemo, useRef, useState } from "react";
import { indicizza, matchIndice, terminiRicerca } from "../../../lib/searchUtils.js";
import { ariaCampo } from "../../ui/FieldError.jsx";

// ─── Selettore cliente con ricerca ─────────────────────────────────────────
// Sostituisce il `<select>` nativo: su Android quello apre un elenco di
// sistema a tutto schermo in cui non si può mettere una barra di ricerca, e
// con centinaia di schede in anagrafica restava solo lo scorrimento.
//
// Il pannello sta nel flusso del form e non in `position:absolute`: il modale
// ha `overflow:auto`, che una tendina sovrapposta farebbe scorrere o tagliare.
//
// Non si chiude da solo quando perde il focus: il blur arriva prima del click,
// e il form si accorcerebbe sotto il dito spostando il bottone premuto.
/**
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.labelId  id della `<label>` che nomina il campo
 * @param {Array<{id: string, name: string}>} props.clients
 * @param {string} props.value  id del cliente, "__new__" oppure ""
 * @param {(id: string) => void} props.onChange
 * @param {import('react').RefObject<HTMLButtonElement>} props.campoRef
 * @param {boolean} [props.conNuovo=true]  se offrire "+ Nuovo cliente…"
 * @param {string} [props.erroreId]
 * @param {string} [props.errore]
 */
export function SelettoreCliente({ id, labelId, clients, value, onChange, campoRef, conNuovo = true, erroreId = "", errore }) {
  const [aperto, setAperto] = useState(false);
  const [query, setQuery] = useState("");
  const [attiva, setAttiva] = useState(-1);
  const cercaRef = useRef(null);
  const elencoRef = useRef(null);
  const elencoId = useId();

  // L'indice dipende dalle righe, non da ciò che si digita (vedi searchUtils).
  const indicizzati = useMemo(
    () => clients.map((c) => ({ id: c.id, name: c.name, idx: indicizza(c.name) })),
    [clients],
  );
  const trovati = useMemo(() => {
    const termini = terminiRicerca(query);
    return indicizzati.filter((c) => matchIndice(termini, c.idx));
  }, [indicizzati, query]);
  const voci = conNuovo ? [...trovati, { id: "__new__", name: "+ Nuovo cliente…" }] : trovati;

  useEffect(() => { if (aperto) cercaRef.current?.focus(); }, [aperto]);
  useEffect(() => {
    if (aperto && attiva >= 0) elencoRef.current?.children[attiva]?.scrollIntoView?.({ block: "nearest" });
  }, [aperto, attiva]);

  const apri = () => {
    setQuery("");
    setAttiva(value ? vociIndice(clients, value) : -1);
    setAperto(true);
  };
  const chiudi = () => { setAperto(false); campoRef.current?.focus(); };
  const scegli = (voce) => { onChange(voce.id); chiudi(); };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAttiva((i) => Math.min(i + 1, voci.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAttiva((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      // Invio qui sceglie la voce: non deve inviare il form.
      e.preventDefault();
      if (voci[attiva]) scegli(voci[attiva]);
    }
  };
  // Esc chiude l'elenco e non il modale, che lo ascolta su `window`.
  const suEsc = (e) => {
    if (e.key !== "Escape" || !aperto) return;
    e.stopPropagation();
    chiudi();
  };

  const scelto = value === "__new__" ? "+ Nuovo cliente…" : clients.find((c) => c.id === value)?.name;

  return (
    <div className="lv-scelta">
      <button
        type="button" id={id} ref={campoRef} data-primo-campo
        className="lv-scelta-campo" role="combobox"
        aria-haspopup="listbox" aria-expanded={aperto} aria-controls={elencoId}
        aria-labelledby={labelId}
        onClick={() => (aperto ? chiudi() : apri())}
        onKeyDown={suEsc}
        {...ariaCampo(erroreId, errore ?? null)}
      >
        <span>{scelto || "— scegli cliente —"}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {aperto && (
        <div className="lv-scelta-pannello">
          <input
            ref={cercaRef} type="search" value={query}
            placeholder="Cerca cliente…" aria-label="Cerca cliente"
            autoComplete="off" enterKeyHint="search"
            aria-controls={elencoId}
            aria-activedescendant={voci[attiva] ? `${elencoId}-${attiva}` : undefined}
            onChange={(e) => {
              setQuery(e.target.value);
              // Con un filtro attivo Invio prende il primo risultato.
              setAttiva(e.target.value.trim() ? 0 : -1);
            }}
            onKeyDown={(e) => { suEsc(e); onKeyDown(e); }}
          />
          {trovati.length === 0 && <p role="status">Nessun cliente trovato.</p>}
          <div id={elencoId} ref={elencoRef} role="listbox" aria-labelledby={labelId} className="lv-scelta-elenco">
            {voci.map((v, i) => (
              <button
                key={v.id} type="button" id={`${elencoId}-${i}`} role="option" tabIndex={-1}
                aria-selected={v.id === value}
                className={i === attiva ? "attiva" : undefined}
                onClick={() => scegli(v)}
              >
                {v.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// La posizione della scelta corrente nell'elenco non filtrato; "+ Nuovo
// cliente…" viene dopo l'ultima scheda.
function vociIndice(clients, value) {
  return value === "__new__" ? clients.length : clients.findIndex((c) => c.id === value);
}
