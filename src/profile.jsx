import React, { useId, useState } from 'react'
import { ChevronDown, Upload } from 'lucide-react'
import { avatars, isAvatarPhoto, isCustomNameColor, maxAvatarPhotoLength, maxAvatarPreviewLength, nameBackdrops, nameColors } from '../shared/game.js'

export const photoFormats = ['image/jpeg', 'image/png', 'image/webp']

export async function preparePhoto(file) {
  if (!photoFormats.includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Choisis une image JPG, PNG ou WebP de 12 Mo maximum.')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    const crop = Math.min(image.naturalWidth, image.naturalHeight)
    const left = (image.naturalWidth - crop) / 2
    const top = (image.naturalHeight - crop) / 2
    function encode(sizes, limit) {
      for (const [size, quality] of sizes) {
        const side = Math.min(size, crop)
        canvas.width = canvas.height = side
        context.fillStyle = '#202020'
        context.fillRect(0, 0, side, side)
        context.drawImage(image, left, top, crop, crop, 0, 0, side, side)
        const photo = canvas.toDataURL('image/jpeg', quality)
        if (isAvatarPhoto(photo, limit)) return photo
      }
    }
    const photo = encode([[128, .65], [96, .78], [80, .68], [64, .62], [48, .55]], maxAvatarPhotoLength)
    if (!photo) throw new Error('Cette image est trop détaillée. Essaie une photo plus simple.')
    // Aperçu plus grand (bannière) : on tente 768px avant de redescendre, pour un rendu net.
    const photoPreview = crop > 128 ? encode([[768, .82], [768, .68], [640, .74], [512, .62], [448, .56]], maxAvatarPreviewLength) : undefined
    return { photo, photoPreview }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function PlayerAvatar({ player }) {
  return <span className="player-avatar" aria-hidden="true">
    {player.photo ? <img src={player.photo} alt="" /> : player.avatar}
  </span>
}

function luminance(hex) {
  const [red, green, blue] = hex.slice(1).match(/../g).map((part) => {
    const channel = Number.parseInt(part, 16) / 255
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
  })
  return .2126 * red + .7152 * green + .0722 * blue
}

function alphaColor(hex, alpha) {
  if (!isCustomNameColor(hex)) return `#ffffff${Math.round(alpha * 255).toString(16).padStart(2, '0')}`
  return hex + Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, '0')
}

function clampValue(value, min, max) {
  const number = Number(value)
  if (!Number.isFinite(number)) return min
  return Math.min(max, Math.max(min, number))
}

export function PlayerName({ player, plain = false }) {
  if (plain) return <span className="player-name-plain">{player.name}</span>
  const custom = isCustomNameColor(player.nameColor)
  let color = custom ? player.nameColor : nameColors.find(({ id }) => id === player.nameColor)?.hex
  const background = isCustomNameColor(player.nameBackground) ? player.nameBackground : undefined
  const background2 = isCustomNameColor(player.nameBackground2) ? player.nameBackground2 : background
  const backdrop = nameBackdrops.includes(player.nameBackdrop)
    ? player.nameBackdrop
    : (background ? 'solid' : 'none')
  const hasBackground = backdrop !== 'none' && Boolean(background)
  if (hasBackground) {
    color ??= nameColors[0].hex
    if (backdrop === 'glass') {
      if (luminance(color) < 0.08) color = '#ffffff'
    } else {
      const backgroundLight = luminance(background)
      const textLight = luminance(color)
      if ((Math.max(backgroundLight, textLight) + .05) / (Math.min(backgroundLight, textLight) + .05) < 3.0) {
        color = backgroundLight > .25 ? '#0b0c0f' : '#ffffff'
      }
    }
  }
  const style = {}
  if (color) style.color = color
  if (hasBackground) {
    if (backdrop === 'gradient') style.background = `linear-gradient(135deg, ${background}, ${background2})`
    else if (backdrop === 'glass') {
      style.background = `linear-gradient(135deg, ${alphaColor(background, .38)}, ${alphaColor(background2, .16)})`
      style.backdropFilter = 'blur(10px)'
      style.WebkitBackdropFilter = 'blur(10px)'
    } else style.background = background
    const paddingX = clampValue(player.namePaddingX ?? 10, 0, 24)
    const paddingY = clampValue(player.namePaddingY ?? 3, 0, 16)
    const marginX = clampValue(player.nameMarginX ?? 0, 0, 24)
    const marginY = clampValue(player.nameMarginY ?? 0, 0, 24)
    const radius = clampValue(player.nameRadius ?? 999, 0, 999)
    const borderWidth = clampValue(player.nameBorderWidth ?? 0, 0, 4)
    const shadow = clampValue(player.nameShadow ?? 0, 0, 20)
    style.padding = `${paddingY}px ${paddingX}px`
    style.margin = `${marginY}px ${marginX}px`
    style.borderRadius = `${radius === 999 ? 999 : radius}px`
    style.display = 'inline-block'
    style.lineHeight = '1.3'
    const glowColor = isCustomNameColor(player.nameBorderColor) ? player.nameBorderColor : background
    if (borderWidth > 0) style.border = `${borderWidth}px solid ${isCustomNameColor(player.nameBorderColor) ? player.nameBorderColor : (backdrop === 'glass' ? alphaColor(background, .75) : (color ?? background))}`
    else if (backdrop === 'glass') style.border = `1px solid ${alphaColor(background, .42)}`
    if (shadow > 0) style.boxShadow = `0 0 ${shadow}px ${alphaColor(glowColor, .62)}, 0 4px 12px rgba(0,0,0,.35)`
  }
  if (player.nameFont === 'serif') style.fontFamily = "Georgia, 'Times New Roman', serif"
  else if (player.nameFont === 'mono') style.fontFamily = "ui-monospace, 'Cascadia Mono', Consolas, monospace"
  if (player.nameBold) style.fontWeight = 800
  if (player.nameItalic) style.fontStyle = 'italic'
  if (player.nameUppercase) style.textTransform = 'uppercase'
  if (player.nameSize != null && Number(player.nameSize) !== 1) style.fontSize = `${clampValue(player.nameSize, .8, 2)}em`
  if (player.nameSpacing != null && Number(player.nameSpacing) !== 0) style.letterSpacing = `${clampValue(player.nameSpacing, -1, 4)}px`
  if (player.nameDecoration === 'underline') { style.textDecoration = 'underline'; style.textUnderlineOffset = '3px'; style.textDecorationColor = 'currentColor' }
  else if (player.nameDecoration === 'boxed' && !hasBackground) { style.border = '1px solid currentColor'; style.padding = '1px 6px'; style.borderRadius = '5px'; style.display = 'inline-block' }
  if (player.nameAnimation === 'shimmer') style.animation = 'name-shimmer 2.6s linear infinite'
  else if (player.nameAnimation === 'pulse') style.animation = 'name-pulse 1.8s ease-in-out infinite'
  const bannered = Boolean(player.role || player.title)
  return <span className={'player-name' + (hasBackground ? ' player-name-backed' : '') + (bannered ? ' player-name-bannered' : '')} style={Object.keys(style).length ? style : undefined}>{player.name}</span>
}

export function DonorLinkBadge({ player, className = '' }) {
  const url = typeof player?.donorLink === 'string' ? player.donorLink : ''
  if (!/^https?:\/\//i.test(url)) return null
  let label = url
  try { label = new URL(url).hostname.replace(/^www\./, '') } catch { /* garde l'URL brute */ }
  return <a
    className={'donor-link-badge' + (className ? ' ' + className : '')}
    href={url}
    target="_blank"
    rel="noopener noreferrer nofollow"
    onClick={(event) => event.stopPropagation()}
    title={url}
  >🔗 {label}</a>
}

export function PlayerBadges({ player, className = '' }) {
  const badges = Array.isArray(player?.badges) ? player.badges.map((badge) => String(badge ?? '').trim()).filter(Boolean) : []
  if (!badges.length) return null
  return <span className={'player-badges' + (className ? ' ' + className : '')} aria-label="Badges de profil">
    {badges.map((badge, index) => <span className="player-badge" key={index}>{badge}</span>)}
  </span>
}

function pillTextColor(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return undefined
  const [red, green, blue] = hex.slice(1).match(/../g).map((part) => {
    const channel = parseInt(part, 16) / 255
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
  })
  return .2126 * red + .7152 * green + .0722 * blue > .5 ? '#0b0b0b' : '#ffffff'
}

function RolePill({ pill }) {
  const color = pill.color || undefined
  const style = {}
  if (color) {
    if (pill.solid) { style.background = color; style.color = pillTextColor(color); style.borderColor = color }
    else { style.color = color; style.borderColor = color }
  }
  if (pill.font === 'serif') style.fontFamily = "Georgia, 'Times New Roman', serif"
  else if (pill.font === 'mono') style.fontFamily = "ui-monospace, 'Cascadia Mono', Consolas, monospace"
  return <span className={'role-title' + (pill.solid ? ' solid' : '')} style={Object.keys(style).length ? style : undefined}>{pill.title || pill.label}</span>
}

export function RoleTitle({ player }) {
  if (player.showRoleTitle === false) return null
  const pills = Array.isArray(player.rolePills) && player.rolePills.length
    ? player.rolePills
    : (player.title ? [{ id: 'role', title: player.title, color: player.color, font: player.pillFont, solid: player.pillSolid }] : [])
  if (!pills.length) return null
  return <span className="role-titles">
    {pills.map((pill, index) => <RolePill key={pill.id ?? index} pill={pill} />)}
  </span>
}

export function ProfileAppearance({ profile, setProfile, photoBusy, setPhotoBusy }) {
  const inputId = useId()
  const colorGroup = useId()
  const [error, setError] = useState('')
  const change = (options) => setProfile((current) => ({ ...current, ...options }))
  const customColor = isCustomNameColor(profile.nameColor)
  const pickerColor = customColor ? profile.nameColor : nameColors.find(({ id }) => id === profile.nameColor)?.hex ?? nameColors[0].hex

  async function pickPhoto(event) {
    const file = event.currentTarget.files[0]
    event.currentTarget.value = ''
    if (!file) return
    setError('')
    setPhotoBusy(true)
    try {
      change(await preparePhoto(file))
    } catch (problem) {
      setError(problem instanceof DOMException ? 'Impossible de lire cette image.' : problem.message)
    } finally {
      setPhotoBusy(false)
    }
  }

  return <details className="profile-appearance">
    <summary>
      <PlayerAvatar player={profile} />
      <span className="profile-summary"><span>Personnaliser mon profil</span><PlayerName player={{ ...profile, name: profile.name.trim() || 'Ton pseudo' }} /></span>
      <ChevronDown size={17} className="profile-chevron" />
    </summary>
    <div className="profile-options">
      <fieldset disabled={photoBusy}>
        <legend className="field-label">Avatar</legend>
        <div className="avatar-picker">
          {avatars.map((avatar) => <button type="button" aria-label={avatar} aria-pressed={!profile.photo && profile.avatar === avatar} key={avatar} onClick={() => { setError(''); change({ avatar, photo: null, photoPreview: undefined }) }}>{avatar}</button>)}
        </div>
        <div className="photo-picker">
          <input className="sr-only" type="file" id={inputId} accept={photoFormats.join(',')} onChange={pickPhoto} />
          <label htmlFor={inputId} className="button secondary small"><Upload size={15} /> {profile.photo ? 'Changer la photo' : 'Importer une photo'}</label>
          {profile.photo && <button className="button secondary small" type="button" onClick={() => change({ photo: null, photoPreview: undefined })}>Retirer</button>}
        </div>
        <p className="field-note">La photo est visible par les joueurs du salon.</p>
        {profile.photo && !profile.photoPreview && <p className="field-note">Pour un aperçu plus net, réimporte ta photo originale.</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </fieldset>
      {photoBusy && <p className="field-note" role="status">Préparation de la photo…</p>}
      <fieldset>
        <legend className="field-label">Couleur du pseudo</legend>
        <div className="name-colors">
          {nameColors.map(({ id, label, hex }) => <label className="name-color" key={id} title={label}>
            <input className="sr-only" type="radio" name={colorGroup} value={id} checked={(profile.nameColor ?? 'default') === id} onChange={() => change({ nameColor: id })} />
            <span className="name-swatch" style={{ '--swatch': hex }} aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </label>)}
        </div>
        <label className="custom-name-color" data-selected={customColor}>
          <span>Couleur personnalisée</span>
          <input type="color" value={pickerColor} onChange={(event) => change({ nameColor: event.target.value })} />
        </label>
      </fieldset>
      <fieldset>
        <legend className="field-label">Bande de couleur derrière le pseudo</legend>
        <label className="custom-name-color" data-selected={Boolean(profile.nameBackground)}>
          <span>Couleur du fond</span>
          <input type="color" value={profile.nameBackground ?? '#ffd200'} onChange={(event) => change({ nameBackground: event.target.value })} />
        </label>
        <button className="button secondary small name-background-toggle" type="button" onClick={() => change({ nameBackground: profile.nameBackground ? undefined : '#ffd200' })}>
          {profile.nameBackground ? 'Retirer le fond' : 'Ajouter le fond'}
        </button>
      </fieldset>
    </div>
  </details>
}
