import React, { useCallback, useEffect, useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'

const storageKey = 'qc-settings'

export const accentPresets = [
  { id: 'gold', label: 'Or', hex: '#ffcf00' },
  { id: 'lime', label: 'Lime', hex: '#c8f95c' },
  { id: 'orange', label: 'Orange', hex: '#ff7a3c' },
  { id: 'sky', label: 'Ciel', hex: '#4cc3ff' },
  { id: 'violet', label: 'Violet', hex: '#a98bff' },
  { id: 'pink', label: 'Rose', hex: '#ff6fb5' },
  { id: 'mint', label: 'Menthe', hex: '#6ff0c0' },
  { id: 'red', label: 'Rouge', hex: '#ff5a5a' },
]

export const defaultSettings = {
  accent: '#ffcf00',
  motion: true,
  density: 'comfortable', // 'comfortable' | 'compact'
  stickers: true,
  stickersDefaultOn: true,
  sfx: true,
}

function readSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '{}')
    const value = stored && typeof stored === 'object' ? stored : {}
    // Les premières versions masquaient les stickers par défaut. On les réactive
    // une fois pour tout le monde ; le réglage reste ensuite modifiable.
    const migrated = value.stickersDefaultOn === true ? value : { ...value, stickers: true, stickersDefaultOn: true }
    return { ...defaultSettings, ...migrated }
  } catch {
    return { ...defaultSettings }
  }
}

const isHex = (value) => /^#[0-9a-fA-F]{6}$/.test(value || '')

function applySettings(settings) {
  const root = document.documentElement
  const accent = isHex(settings.accent) ? settings.accent : defaultSettings.accent
  root.style.setProperty('--gold', accent)
  root.style.setProperty('--neon', accent)
  root.classList.toggle('reduce-motion', settings.motion === false)
  root.classList.toggle('density-compact', settings.density === 'compact')
  root.classList.toggle('hide-stickers', settings.stickers !== true)
  try {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', accent)
  } catch { /* ignore */ }
}

export function useSettings() {
  const [settings, setSettings] = useState(readSettings)

  useEffect(() => {
    applySettings(settings)
    try { localStorage.setItem(storageKey, JSON.stringify(settings)) } catch { /* ignore */ }
  }, [settings])

  const update = useCallback((changes) => {
    setSettings((current) => ({ ...current, ...changes }))
  }, [])

  const reset = useCallback(() => setSettings({ ...defaultSettings }), [])

  return { settings, update, reset }
}

function SettingsToggle({ title, description, checked, onChange }) {
  return <label className="settings-toggle">
    <span><strong>{title}</strong>{description && <small>{description}</small>}</span>
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
  </label>
}

export function SettingsPanel({ settings, update, reset }) {
  const custom = !accentPresets.some((preset) => preset.hex.toLowerCase() === settings.accent.toLowerCase())
  return <div className="settings-panel">
    <section className="settings-group">
      <div className="settings-group-head">
        <h3>Couleur dominante</h3>
        <p>La couleur d'accent de toute l'interface.</p>
      </div>
      <div className="accent-swatches">
        {accentPresets.map((preset) => <button
          type="button"
          key={preset.id}
          className={'accent-swatch' + (settings.accent.toLowerCase() === preset.hex.toLowerCase() ? ' active' : '')}
          style={{ '--sw': preset.hex }}
          onClick={() => update({ accent: preset.hex })}
          title={preset.label}
          aria-label={preset.label}
          aria-pressed={settings.accent.toLowerCase() === preset.hex.toLowerCase()}
        >
          {settings.accent.toLowerCase() === preset.hex.toLowerCase() && <Check size={15} aria-hidden="true" />}
        </button>)}
      </div>
      <label className="settings-color-row" data-selected={custom}>
        <span>{custom ? 'Couleur personnalisée' : 'Personnaliser'}</span>
        <input type="color" value={isHex(settings.accent) ? settings.accent : defaultSettings.accent} onChange={(event) => update({ accent: event.target.value })} />
      </label>
    </section>

    <section className="settings-group">
      <div className="settings-group-head"><h3>Confort</h3><p>Adapte le site à ton écran et tes goûts.</p></div>
      <SettingsToggle title="Animations" description="Désactive les effets et transitions." checked={settings.motion !== false} onChange={(value) => update({ motion: value })} />
      <SettingsToggle title="Densité compacte" description="Moins d'espace, plus de contenu visible." checked={settings.density === 'compact'} onChange={(value) => update({ density: value ? 'compact' : 'comfortable' })} />
      <SettingsToggle title="Stickers d'accueil" description="Affiche les vignettes décoratives de l'accueil." checked={settings.stickers === true} onChange={(value) => update({ stickers: value })} />
      <SettingsToggle title="Bruits d'interface" description="Sons légers au survol, au clic et en partie." checked={settings.sfx !== false} onChange={(value) => update({ sfx: value })} />
    </section>

    <div className="settings-footer">
      <button type="button" className="button secondary small" onClick={reset}><RotateCcw size={15} /> Réinitialiser</button>
      <p className="field-note">Enregistré automatiquement sur cet appareil.</p>
    </div>
  </div>
}
