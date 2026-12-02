'use client';
// User-requested addition (not in the Reference, see DECISIONS.md): a notification box shown when someone
// else records a visit for a patient this user can see (queued by LiveSync in G.NTF). Each notice waits until
// the reloaded world contains the visit, then shows patient, recorder and time with "ดูบันทึก" / close.
// Renders nothing when there is no notice, so the Reference layout is unaffected.
import { useEffect } from 'react';
import { useApp } from './App';
import { Btn } from './ui';

const AUTO_HIDE = 20_000;

export function Notices() {
  const { W, G, R, render, go } = useApp();
  const items = G.NTF.map((id) => W.V.find((v) => v.id === id)).filter((v) => v !== undefined);
  const shown = items.map((v) => v.id).join(',');

  useEffect(() => {
    if (!shown) return;
    const ids = shown.split(',');
    const t = setTimeout(() => {
      G.NTF = G.NTF.filter((id) => !ids.includes(id));
      render();
    }, AUTO_HIDE);
    return () => clearTimeout(t);
  }, [shown, G, render]);

  if (!items.length) return null;
  const close = (id: string) => {
    G.NTF = G.NTF.filter((x) => x !== id);
    render();
  };
  const who = (g: string) => (g === 'HOSP' ? W.hospName : 'CG: ' + (W.CGS.find((c) => c.c === g)?.n || g));
  return (
    <div className="ntfw" role="status" aria-live="polite">
      {items.map((v) => {
        const p = W.PT.find((x) => x.id === v.p);
        return (
          <div className="ntf" key={v.id}>
            <button className="ntfx" aria-label="ปิด" onClick={() => close(v.id)}>
              ×
            </button>
            <b>มีการบันทึกผลการเยี่ยมใหม่</b>
            <span>{p ? p.n : v.p}</span>
            <small>{'บันทึกโดย ' + who(v.g) + ' · ' + v.d}</small>
            <div className="ntfa">
              <Btn
                l="ดูบันทึก"
                s
                on={() => {
                  close(v.id);
                  go(R === 'cg' ? 'hd' : 'rvd', v.id);
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
