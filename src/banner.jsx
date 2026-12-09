import React from 'react'
import { Crown, Trophy, Zap } from 'lucide-react'
import { PlayerName, RoleTitle } from './profile.jsx'

const number = new Intl.NumberFormat('fr-FR')

export function playerPhotoUrl(player) {
  return player?.photoPreview ?? player?.photo ?? player?.picture ?? null
}

function clampPhotoPos(value, fallback = 24) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : fallback
}

// Lit la hauteur de la photo (Podium ou Liste) depuis photoY/photoListY, avec
// repli sur layout.photo (x = liste, y = podium quand s === 2) pour rester
// 100 % compatible même si le serveur n'a pas encore redémarré.
export function readPhotoY(player) {
  if (player?.photoY != null && Number.isFinite(Number(player.photoY))) return clampPhotoPos(player.photoY, 24)
  if (player?.layout?.photo?.s === 2 && Number.isFinite(Number(player.layout.photo.y))) return clampPhotoPos(player.layout.photo.y, 24)
  return 24
}

export function readPhotoListY(player) {
  if (player?.photoListY != null && Number.isFinite(Number(player.photoListY))) return clampPhotoPos(player.photoListY, 24)
  if (player?.layout?.photo?.s === 2 && Number.isFinite(Number(player.layout.photo.x))) return clampPhotoPos(player.layout.photo.x, 24)
  return 24
}

// Emblème métallique flottant en haut des cartes du Podium (#1 couronne or, #2 coupe argent, #3 blason bronze).
export function RankCrest({ rank }) {
  if (rank === 1) {
    return <div className="lb-crest is-1" aria-hidden="true">
      <svg viewBox="0 0 56 46" width="54" height="44" fill="none">
        <defs>
          <linearGradient id="crest-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff2a6" />
            <stop offset="45%" stopColor="#ffd200" />
            <stop offset="100%" stopColor="#b87d00" />
          </linearGradient>
        </defs>
        <path d="M5 13L16 22L28 6L40 22L51 13L46 39C45.6 41.2 43.8 42.8 41.5 42.8H14.5C12.2 42.8 10.4 41.2 10 39L5 13Z" fill="url(#crest-gold)" stroke="#fff3b0" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="28" cy="5.5" r="3" fill="#fff4b8" />
        <circle cx="5" cy="12" r="2.4" fill="#ffe066" />
        <circle cx="51" cy="12" r="2.4" fill="#ffe066" />
      </svg>
      <span>1</span>
    </div>
  }
  if (rank === 2) {
    return <div className="lb-crest is-2" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="44" height="44" fill="none">
        <defs>
          <linearGradient id="crest-silver" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f5f8fc" />
            <stop offset="50%" stopColor="#b6c2d1" />
            <stop offset="100%" stopColor="#6c788a" />
          </linearGradient>
        </defs>
        <path d="M10 8H38V21C38 29 32 35 24 37C16 35 10 29 10 21V8Z" fill="url(#crest-silver)" stroke="#e6eef8" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M10 12H5.5C5.5 18 7.5 22 10 23M38 12H42.5C42.5 18 40.5 22 38 23" stroke="#d0dbe8" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M18 42H30M24 37V42" stroke="#c3cfde" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <span>2</span>
    </div>
  }
  return <div className="lb-crest is-3" aria-hidden="true">
    <svg viewBox="0 0 48 48" width="44" height="44" fill="none">
      <defs>
        <linearGradient id="crest-bronze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffd0a6" />
          <stop offset="50%" stopColor="#d4844a" />
          <stop offset="100%" stopColor="#7a3e16" />
        </linearGradient>
      </defs>
      <path d="M24 5L39 12V24C39 33.2 32.6 39.8 24 43C15.4 39.8 9 33.2 9 24V12L24 5Z" fill="url(#crest-bronze)" stroke="#ffcca0" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
    <span>3</span>
  </div>
}

// Affiche la photo du joueur EN GRAND dans le cadre (plein cadre ou fondu à gauche)
// avec réglage indépendant de la hauteur (photoListY en mode liste, photoY en podium).
export function CardPhotoBackdrop({ player, variant = 'row' }) {
  const photo = playerPhotoUrl(player)
  if (!photo) return null
  const mode = variant === 'podium' ? 'podium' : (player?.photoMode === 'side' ? 'side' : 'full')
  const posY = variant === 'podium' ? readPhotoY(player) : readPhotoListY(player)
  return <div className={`lb-card-photo is-${mode}`} aria-hidden="true">
    <img src={photo} alt="" referrerPolicy="no-referrer" style={{ objectPosition: `center ${posY}%` }} />
  </div>
}

// Carte Podium style collector :
// emblème de rang flottant tout en haut, photo réglable en hauteur, pseudo stylisé,
// pilule de rôle proprement remplie sur la ligne centrale, score et statistiques en bas.
export function PodiumCollectorCard({ player, rank = 1, points = 0, winRate = 0, wins = 0, self = false, style, onClick, preview = false }) {
  const photo = playerPhotoUrl(player)
  const posY = readPhotoY(player)
  const showRoleTitle = Boolean(player?.title) && player?.showRoleTitle !== false
  const Tag = onClick && !preview ? 'button' : 'div'
  const interactiveProps = onClick && !preview
    ? { type: 'button', onClick, 'aria-label': `Voir les statistiques de ${player?.name ?? 'ce joueur'}` }
    : {}

  return <Tag
    className={`lb-pcard rank-${rank}` + (self ? ' self' : '') + (photo ? ' has-photo' : '') + (preview ? ' is-preview' : '')}
    style={style}
    {...interactiveProps}
  >
    <RankCrest rank={rank} />

    <div className="lb-pcard-inner">
      <div className="lb-pcard-media">
        {photo
          ? <img className="lb-pcard-img" src={photo} alt="" referrerPolicy="no-referrer" style={{ objectPosition: `center ${posY}%` }} />
          : <div className="lb-pcard-emoji-stage" aria-hidden="true"><span>{player?.avatar ?? '👾'}</span></div>}
        <div className="lb-pcard-scrim" aria-hidden="true" />
        <div className="lb-pcard-hero-content">
          <div className="lb-pcard-name">
            <PlayerName player={player ?? { name: 'Ton pseudo' }} />
          </div>
        </div>
      </div>

      <div className="lb-pcard-divider">
        {showRoleTitle && <RoleTitle player={player} />}
      </div>

      <div className="lb-pcard-footer">
        <div className="lb-pcard-score">
          <strong>{number.format(points)}</strong>
          <span>PTS</span>
        </div>
        <div className="lb-pcard-stats">
          <span><Trophy size={12} aria-hidden="true" /> {winRate}% Victoires</span>
          <span className="lb-dot" aria-hidden="true">·</span>
          <span><Zap size={12} aria-hidden="true" /> {number.format(wins)} victoire{wins > 1 ? 's' : ''}</span>
        </div>
      </div>
    </div>
  </Tag>
}

// Aperçu fidèle dans l'éditeur de profil (Podium collector ou ligne du Classement Général).
export function BannerCanvas({ player, rank = 1, points = 1250, winRate = 25, wins = 4, meta = '78 % · 14 parties · 4 🏆', style, variant = 'podium' }) {
  if (variant === 'podium') {
    return <PodiumCollectorCard
      player={player}
      rank={rank <= 3 ? rank : 1}
      points={points}
      winRate={winRate}
      wins={wins}
      style={style}
      preview
    />
  }

  const photo = playerPhotoUrl(player)
  const showRoleTitle = Boolean(player?.title) && player?.showRoleTitle !== false

  return <div
    className={'banner-canvas' + (photo ? ' has-photo' : '') + (player?.photoMode === 'side' ? ' photo-side' : '')}
    style={style}
  >
    <CardPhotoBackdrop player={player} variant="row" />
    <span className={'lb-row-rank' + (rank <= 3 ? ` rank-${rank}` : '')}>
      {rank === 1 && <Crown size={12} aria-hidden="true" />}
      #{rank}
    </span>
    {!photo && <span className="lb-player-avatar size-md">
      <span className="lb-player-emoji">{player?.avatar ?? '👾'}</span>
    </span>}
    <div className="banner-identity">
      <div className="banner-name-line">
        <PlayerName player={player ?? { name: 'Ton pseudo' }} />
        {showRoleTitle && <RoleTitle player={player} />}
      </div>
      {meta && <span className="banner-meta">{meta}</span>}
    </div>
    {points != null && <div className="lb-row-score is-pill">
      {rank === 1 && <Trophy size={14} aria-hidden="true" />}
      <strong>{number.format(points)}</strong>
      <small>pts</small>
    </div>}
  </div>
}
