// Banque du mode « Le Juste Prix » : devine le prix réel d'un objet, d'un véhicule
// ou d'une dépense avec la jauge. Chaque article a obligatoirement une image
// (photo Wikimedia Commons ou clé du catalogue local du jeu).
//
// Régénération : node shared/questions/build-prix-bank.mjs
// (le script recherche les images sur Wikimedia Commons et réécrit prix-data.js).
import { generatedPriceItems } from './prix-data.js'

export const priceItems = generatedPriceItems
