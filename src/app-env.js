// Petites aides partagées entre le site et la version exportée pour itch.io.
// En build itch, Vite utilise `base: './'` : les fichiers publics doivent donc
// être référencés en relatif au lieu de commencer par « / ».
export const IS_ITCH = typeof __ITCH_BUILD__ !== 'undefined' && Boolean(__ITCH_BUILD__)

// Origine du serveur (API + Socket.IO) quand le jeu est hébergé ailleurs que
// sur ce serveur, par exemple dans l’iframe d’itch.io. Vide = même origine.
export const ONLINE_ORIGIN = (() => {
  if (typeof __ONLINE_ORIGIN__ === 'undefined' || !__ONLINE_ORIGIN__) return ''
  return String(__ONLINE_ORIGIN__).replace(/\/+$/, '')
})()

// Sur le site classique tout est servi par le même serveur. En build itch, les
// salons et le classement ne sont disponibles que si une origine est configurée.
export const IS_ONLINE = !IS_ITCH || Boolean(ONLINE_ORIGIN)

const assetBase = (() => {
  if (typeof location !== 'undefined' && location.protocol === 'file:') return './'
  const base = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/'
  return base.endsWith('/') ? base : base + '/'
})()

export { assetBase }

export function assetUrl(path) {
  const value = String(path ?? '')
  if (!value || /^(?:https?:)?\/\//i.test(value) || /^(?:data|blob):/i.test(value)) return value
  return assetBase + value.replace(/^\/+/, '')
}

// Préfixe les appels /api/… par l’origine du serveur quand le jeu tourne sur
// un autre domaine (itch.io). Les chemins relatifs restent inchangés.
export function apiUrl(path) {
  const value = String(path ?? '')
  if (!ONLINE_ORIGIN || !value.startsWith('/')) return value
  return ONLINE_ORIGIN + value
}

// Origine à passer au client Socket.IO, ou undefined pour rester sur place.
export function socketOrigin() {
  return ONLINE_ORIGIN || undefined
}
