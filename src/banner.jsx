import React, { useEffect, useRef } from 'react'
import { PlayerAvatar, PlayerBadges, PlayerName, RoleTitle } from './profile.jsx'
import { defaultBannerLayout } from '../shared/game.js'

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

function readPos(layout, key) {
  const item = layout?.[key] ?? defaultBannerLayout[key]
  return { x: item.x, y: item.y, s: item.s }
}

// Bannière libre (type Figma) : la photo/avatar, le pseudo et les badges sont
// positionnés en % de la carte et mis à l'échelle. En mode « editable », on peut
// les glisser pour les déplacer et tirer la poignée pour les redimensionner.
export function BannerCanvas({ player, editable = false, onLayoutChange, height = 170, style, bare = false, hidePhoto = false }) {
  const canvasRef = useRef(null)
  const dragRef = useRef(null)

  useEffect(() => () => { dragRef.current = null }, [])

  function begin(event, key, mode) {
    if (!editable) return
    event.preventDefault()
    const rect = canvasRef.current.getBoundingClientRect()
    const pos0 = readPos(player.layout, key)
    const drag = { key, mode, pos0, startX: event.clientX, startY: event.clientY, rect }
    dragRef.current = drag

    const onMove = (ev) => {
      if (dragRef.current !== drag) return
      if (drag.mode === 'move') {
        const x = clamp(drag.pos0.x + ((ev.clientX - drag.startX) / drag.rect.width) * 100, 0, 100)
        const y = clamp(drag.pos0.y + ((ev.clientY - drag.startY) / drag.rect.height) * 100, 0, 100)
        onLayoutChange?.({ ...(player.layout ?? {}), [drag.key]: { ...drag.pos0, x, y } })
      } else {
        const delta = (ev.clientX - drag.startX) - (ev.clientY - drag.startY)
        const s = clamp(drag.pos0.s + (delta / drag.rect.width) * 2, 0.4, 3)
        onLayoutChange?.({ ...(player.layout ?? {}), [drag.key]: { ...drag.pos0, s } })
      }
    }
    const onUp = () => {
      if (dragRef.current === drag) dragRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const photo = player.photoPreview ?? player.photo
  const photoMode = player.photoMode === 'side' ? 'side' : 'full'
  const photoAsBackground = Boolean(photo) && photoMode === 'full'
  // Photo « plein cadre » = fond bord à bord. Photo « sur un côté » (ou avatar
  // quand il n'y a pas de photo) = élément déplaçable.
  const items = [
    ...(photoAsBackground ? [] : [{ key: 'photo', className: 'banner-item-photo', render: () => (photo ? <img src={photo} alt="" /> : <PlayerAvatar player={player} />) }]),
    { key: 'name', className: 'banner-item-name', render: () => <PlayerName player={player} /> },
    ...(player.badge && player.showRoleBadge !== false ? [{ key: 'roleBadge', className: 'banner-item-role-badge', render: () => <span className="banner-role-emoji">{player.badge}</span> }] : []),
    ...(player.title && player.showRoleTitle !== false ? [{ key: 'roleTitle', className: 'banner-item-role-title', render: () => <RoleTitle player={player} /> }] : []),
    { key: 'badges', className: 'banner-item-badges', render: () => <PlayerBadges player={player} /> },
  ]

  return <div ref={canvasRef} className={'banner-canvas' + (editable ? ' editable' : '') + (bare ? ' is-bare' : '')} style={{ height, ...style }}>
    {photoAsBackground && !hidePhoto && <img className="banner-photo-bg" src={photo} alt="" />}
    {photoAsBackground && !hidePhoto && <span className="banner-photo-shade" aria-hidden="true" />}
    {items.map(({ key, className, render }) => {
      const pos = readPos(player.layout, key)
      return <div
        key={key}
        className={'banner-item ' + className}
        style={{ left: pos.x + '%', top: pos.y + '%', '--banner-scale': pos.s }}
        onPointerDown={editable ? (event) => begin(event, key, 'move') : undefined}
      >
        <span className="banner-item-content">{render()}</span>
        {editable && <button
          type="button"
          className="banner-item-resize"
          aria-label="Redimensionner"
          title="Glisser pour redimensionner"
          onPointerDown={(event) => { event.stopPropagation(); begin(event, key, 'resize') }}
        />}
      </div>
    })}
    {editable && <p className="banner-canvas-hint">Glisse les éléments pour les déplacer · tire la poignée ⤡ pour les redimensionner.</p>}
  </div>
}
