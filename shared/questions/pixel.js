// ============================================================================
// MODE PIXEL — la banque vit dans un fichier JSON externe : ./pixel-bank.json
//
// Format de chaque entrée (tableau de 6 champs) :
//   ["", "Bonne réponse", "Leurre 2", "Leurre 3", "Leurre 4", "URL de l’image"]
//   - 1er champ VIDE : aucune question n'est affichée, seule l'image compte.
//   - La bonne réponse est TOUJOURS la 2e valeur (les 4 réponses sont mélangées
//     à l'affichage par le moteur de jeu).
//   - 6e champ : URL directe de l'image (Wikimedia Commons = libre de droit)
//     ou chemin local /media-optimized/… déjà présent dans public/.
//
// ✏️ Pour ajouter une image : une ligne dans shared/questions/pixel-bank.json,
//    aucun code à toucher. En développement, Vite recharge la page tout seul.
//
// Le chargement utilise l'import JSON natif de Vite/Node (aucun fetch, aucune
// requête réseau : la banque est disponible côté serveur ET côté client).
// La dépixélisation progressive se fait sur <canvas> via drawPixelFrame().
// ============================================================================

import bank from './pixel-bank.json' with { type: 'json' }

// Niveaux de résolution (pixels de large) traversés pendant la manche :
// au début l'image est un magma de gros blocs, à la fin elle est nette.
export const PIXEL_LEVELS = [6, 9, 12, 16, 22, 30, 42, 60, 84, 120, 170, 240, 340, 480, 680]

// Valide et nettoie la banque JSON : on ignore les lignes incomplètes plutôt que
// de casser le jeu, et on garantit 4 réponses + une image pour chaque entrée.
export function normalizePixelBank(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => Array.isArray(row) && row.length >= 6 && typeof row[1] === 'string' && typeof row[5] === 'string' && row[5].trim())
    .map((row) => {
      const [question, correct, second, third, fourth, image] = row
      return [String(question ?? ''), correct, second, third, fourth, image.trim()]
    })
}

export const PIXEL_BANK = normalizePixelBank(bank)

if (!PIXEL_BANK.length) {
  throw new Error('Banque Pixel vide ou invalide : vérifie shared/questions/pixel-bank.json')
}

// Source de l'image d'une question Pixel (URL ou chemin local).
export function pixelImageSource(media) {
  const image = media?.items?.[0] ?? media
  return image?.url ?? image?.file ?? null
}

// Page Wikimedia Commons d'une URL upload.wikimedia.org (pour le crédit).
export function pixelImageCredit(url) {
  if (typeof url !== 'string') return null
  const parts = url.split('/wikipedia/')[1]?.split('/') ?? []
  if (parts.length < 4) return null
  const name = parts[1] === 'thumb' ? parts[4] : parts[3]
  return name ? 'https://commons.wikimedia.org/wiki/File:' + name : null
}

// Dessine la frame courante : ratio 1 = début de manche (très pixelisé),
// ratio 0 = fin de manche (image nette). Renvoie false si le canvas est absent.
export function drawPixelFrame(canvas, image, ratio) {
  if (!canvas || !image) return false
  const progress = 1 - Math.max(0, Math.min(1, Number(ratio) || 0))
  const level = PIXEL_LEVELS[Math.min(PIXEL_LEVELS.length - 1, Math.floor(progress * PIXEL_LEVELS.length))]
  canvas.width = level
  canvas.height = Math.max(4, Math.round(level * (image.naturalHeight / Math.max(1, image.naturalWidth))))
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return true
}

// Transforme la banque en questions du jeu (utilisé par shared/questions.js).
export function pixelQuestions(bankRows = PIXEL_BANK) {
  return bankRows.map((row, index) => {
    const [question, correct, second, third, fourth, image] = row
    return {
      id: `pixel-${index + 1}`,
      category: 'pixel',
      prompt: question || '',
      choices: [correct, second, third, fourth],
      answer: 0,
      media: { type: 'image', stage: 'question', url: image },
      pixel: true,
    }
  })
}

export default PIXEL_BANK
