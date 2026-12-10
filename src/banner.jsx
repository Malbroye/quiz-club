import React from 'react'
import { Crown, Trophy, Zap } from 'lucide-react'
import { DonorLinkBadge, PlayerName, RoleTitle } from './profile.jsx'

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

// Emblème métallique flottant en haut des cartes du Podium : MÊME badge pour #1/#2/#3,
// seule la couleur change (or / argent / bronze) et le numéro au centre.
const crestColors = {
  1: { from: '#fff2a6', mid: '#ffd200', to: '#b87d00', stroke: '#fff3b0' },
  2: { from: '#f5f8fc', mid: '#b6c2d1', to: '#6c788a', stroke: '#e6eef8' },
  3: { from: '#ffd0a6', mid: '#d4844a', to: '#7a3e16', stroke: '#ffcca0' },
}

export function RankCrest({ rank }) {
  const colors = crestColors[rank] ?? crestColors[3]
  const gradId = `crest-grad-${rank}`
  return <div className={`lb-crest is-${rank}`} aria-hidden="true">
    <svg viewBox="0 0 48 48" width="44" height="44" fill="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colors.from} />
          <stop offset="50%" stopColor={colors.mid} />
          <stop offset="100%" stopColor={colors.to} />
        </linearGradient>
      </defs>
      <path d="M24 5L39 12V24C39 33.2 32.6 39.8 24 43C15.4 39.8 9 33.2 9 24V12L24 5Z" fill={`url(#${gradId})`} stroke={colors.stroke} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
    <span>{rank}</span>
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
export function PodiumCollectorCard({ player, rank = 1, points = 0, winRate = 0, wins = 0, self = false, style, onClick, preview = false, unit = 'PTS', subline = null }) {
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
        <DonorLinkBadge player={player} />
      </div>

      <div className="lb-pcard-footer">
        <div className="lb-pcard-score">
          <strong>{number.format(points)}</strong>
          <span>{unit}</span>
        </div>
        <div className="lb-pcard-stats">
          {subline ?? <>
            <span><Trophy size={12} aria-hidden="true" /> {winRate}% Victoires</span>
            <span className="lb-dot" aria-hidden="true">·</span>
            <span><Zap size={12} aria-hidden="true" /> {number.format(wins)} victoire{wins > 1 ? 's' : ''}</span>
          </>}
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
      <DonorLinkBadge player={player} />
    </div>
    {points != null && <div className="lb-row-score is-pill">
      {rank === 1 && <Trophy size={14} aria-hidden="true" />}
      <strong>{number.format(points)}</strong>
      <small>pts</small>
    </div>}
  </div>
}
