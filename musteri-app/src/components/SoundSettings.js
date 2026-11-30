import React, { useState } from 'react';
import {
  SOUND_OPTIONS, SOUND_EVENTS, getSoundSettings, setSoundSetting,
  playSound, unlockSound, soundReady,
} from '../utils/sound';

// events: hangi olaylar için ses ayarı gösterilsin
export default function SoundSettings({ events }) {
  const [settings, setSettings] = useState(getSoundSettings());
  const [ready, setReady] = useState(soundReady());

  const change = (event, value) => {
    setSoundSetting(event, value);
    setSettings(getSoundSettings());
  };

  return (
    <div>
      {!ready && (
        <button className="btn btn-ghost btn-block" style={{ marginBottom: 12 }} onClick={() => unlockSound() && setReady(true)}>
          🔊 Sesi aç (tarayıcı izni)
        </button>
      )}
      {events.map((ev) => (
        <div key={ev} className="doc-row">
          <div>{SOUND_EVENTS[ev]}</div>
          <div className="row gap">
            <select
              className="input"
              style={{ width: 'auto', padding: '8px 10px' }}
              value={settings[ev]}
              onChange={(e) => change(ev, e.target.value)}
            >
              {Object.entries(SOUND_OPTIONS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
            <button className="btn btn-ghost btn-small" onClick={() => ready && playSound(settings[ev])}>▶</button>
          </div>
        </div>
      ))}
    </div>
  );
}
