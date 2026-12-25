import { useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { pointName, type Point } from "../lib/api";
import { addSaved, canSave, loadSaved, removeSaved, tripKey, type SavedTrip } from "../lib/saved";

export default function SavedTrips({ from, to, onPick }: { from: Point | null; to: Point | null; onPick: (trip: SavedTrip) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === "ar" ? "ar" : "en";
  const [list, setList] = useState(() => loadSaved());
  const saved = canSave(from, to) && list.some((s) => tripKey(s) === tripKey({ from: from!, to: to! }));

  return (
    <div className="mt-3">
      {canSave(from, to) && !saved ? (
        <button type="button" onClick={() => setList(addSaved(list, { from: from!, to: to! }))} className="text-xs text-heading underline underline-offset-4">
          {t("journey.saved.save")}
        </button>
      ) : null}
      {list.length ? (
        <div className="mt-2">
          <p className="text-[11px] uppercase tracking-[.14em] text-muted">{t("journey.saved.title")}</p>
          <ul className="mt-1 space-y-1">
            {list.map((trip) => {
              const name = `${pointName(trip.from, lang)} → ${pointName(trip.to, lang)}`;
              return (
                <li key={tripKey(trip)} className="flex items-center gap-2 text-xs">
                  <button type="button" onClick={() => onPick(trip)} className="min-w-0 flex-1 truncate text-start text-heading hover:underline">
                    {name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setList(removeSaved(list, trip))}
                    aria-label={`${t("journey.saved.remove")}: ${name}`}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:text-heading"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-1 text-[11px] text-muted">{t("journey.saved.note")}</p>
        </div>
      ) : null}
    </div>
  );
}
