import React, { useRef } from 'react'

// Overlay plein écran qui se ferme uniquement quand on clique vraiment sur le fond
// (et pas quand on relâche la souris en dehors d'un champ pendant une sélection de
// texte, par exemple en sélectionnant son pseudo). On compare donc l'endroit du
// « pointer down » à celui du « click ».
export function Backdrop({ onClose, label, cardClassName = '', overlayClassName = '', children }) {
  const downOnBackdrop = useRef(false)
  return <div
    className={'stats-modal' + (overlayClassName ? ' ' + overlayClassName : '')}
    role="dialog"
    aria-modal="true"
    aria-label={label}
    onMouseDown={(event) => { downOnBackdrop.current = event.target === event.currentTarget }}
    onClick={(event) => { if (event.target === event.currentTarget && downOnBackdrop.current) onClose() }}
  >
    <div className={'stats-modal-card' + (cardClassName ? ' ' + cardClassName : '')} onClick={(event) => event.stopPropagation()}>{children}</div>
  </div>
}
