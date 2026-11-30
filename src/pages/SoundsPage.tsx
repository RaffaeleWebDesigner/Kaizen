import { useState } from 'react';
import { Card, Header, Toggle } from '../components/ui';
import { IconSound } from '../components/icons';
import { REST_SOUNDS, fxEnabled, getRestSound, playRestEnd, playSetDone, primeAudio, setFxEnabled, setRestSound, type RestSound } from '../lib/sound';

export default function SoundsPage() {
  const [sel, setSel] = useState<RestSound>(getRestSound());
  const [fx, setFx] = useState(fxEnabled());
  return (
    <div className="pb-nav">
      <Header title="Suoni" back="/altro" />
      <div className="p-4 space-y-3">
        <Card className="p-0 overflow-hidden">
          <div className="px-4 pt-4 pb-2">
            <h2 className="font-bold">Fine del recupero</h2>
            <p className="text-sm text-muted">Un solo suono quando il timer arriva a zero. Tocca per sentirlo.</p>
          </div>
          <div className="divide-y divide-line">
            {REST_SOUNDS.map((s) => (
              <button key={s.key} className="w-full flex items-center gap-3 px-4 min-h-[60px] text-left active:bg-surface2"
                onClick={() => { primeAudio(); setSel(s.key); setRestSound(s.key); playRestEnd(s.key); }}>
                <span className={`w-5 h-5 rounded-full border-2 grid place-items-center shrink-0 ${sel === s.key ? 'border-accent' : 'border-line'}`}>
                  {sel === s.key && <span className="w-2.5 h-2.5 rounded-full bg-accent" />}
                </span>
                <span className="flex-1">
                  <span className="block font-semibold">{s.label}</span>
                  <span className="block text-xs text-muted">{s.text}</span>
                </span>
                {s.key !== 'off' && <IconSound size={20} className="text-muted" />}
              </button>
            ))}
          </div>
        </Card>
        <Card>
          <Toggle checked={fx} onChange={(v: boolean) => { setFx(v); setFxEnabled(v); if (v) { primeAudio(); playSetDone(); } }} label="Suonini mentre ti alleni" />
          <p className="text-xs text-muted mt-2">Un tic quando segni una serie e tre note quando chiudi la seduta.</p>
        </Card>
        <Card className="border-minima/40">
          <p className="font-semibold text-minima mb-1">Su iPhone</p>
          <ul className="text-sm text-muted space-y-1.5">
            <li>• Con il <b className="text-ink">tasto silenzioso</b> attivo il suono non parte: è una regola di iOS per le app web. In cambio la musica non si ferma, il clacson ci suona sopra.</li>
            <li>• Durante la seduta lo schermo resta acceso: se lo blocchi, il timer continua ma il suono arriva solo quando riapri l’app.</li>
            <li>• L’iPhone non vibra dalle app web: a fine recupero la barra del timer lampeggia.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
