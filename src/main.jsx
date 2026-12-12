import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Award, Banknote, BarChart3, Bomb, Brain, Building2, Check,
  ChevronDown, ChevronRight, CircleHelp, Clock3, Compass, Copy, Crown, Disc3, Eye, Film, Flag, Flame, Gamepad2, Globe2, LayoutGrid, Music, PawPrint, Pencil, PenLine, Puzzle,
  HeartHandshake, Image, MapPin, Maximize2, MessageSquareQuote, Mic2, Play, Plus, RotateCcw, Settings as SettingsIcon, Shuffle, Smile, Sparkles, Square, Star, Swords, TimerReset, Trophy, Tv, Twitch, Users, Volume2, X, Youtube, Zap,
} from 'lucide-react'
import '@fontsource-variable/geist'
import { act, avatars, blindClipDurations, blindCounts, blindDecades, counts, createRoom, defaultSettings, durations, jokerFitsQuestion, jokers, maxSpeedBonus, mergeQuestionHistory, normalizeRoomCode, questionCounts, questionPool, revealDuration, roomCodeLength, tick, view } from '../shared/game.js'
import { QUESTION_HISTORY_KEY, createEmptySeenHistory, markQuestionsPlayed, normalizeSeenHistory, resetQuestionHistory, resolveThemeKey } from '../shared/questionSelector.js'
import { adultCategory, adultCountries, blindGenres, blindGenreIds, categories, homeThemes, illustratedCategory, imageCatalog, themeOptions } from '../shared/questions.js'
import { getPersonalityQuestion, personalityTests } from '../shared/personality.js'
import { chatHistoryLimit } from '../shared/lobby-chat.js'
import { arcadeLimit } from '../shared/arcade.js'
import { RentGuessIntro, RentGuessResults, RentGuessReveal, RentGuessRound, RentGuessSetup } from './rent-guess.jsx'
import { rentAvailableMarkets, rentDefaults, rentPoolSize, rentWinBonus } from '../shared/rents.js'
import { bacDefaults, bacDurationOptions, bacLetters, bacRoundsOptions } from '../shared/bac.js'
import { drawPixelFrame, pixelImageCredit, pixelImageSource } from '../shared/questions/pixel.js'
import { BacIntro, BacResults, BacReveal, BacRound, BacSetup } from './bac.jsx'
import { bombDefaults, bombSyllables, bombThemes } from '../shared/bomb.js'
import { BombIntro, BombResults, BombRound, BombSetup, BombVerify } from './bomb.jsx'
import { HangmanIntro, HangmanResults, HangmanReveal, HangmanRound, HangmanSetup } from './hangman.jsx'
import { hangmanDefaults, hangmanWords } from '../shared/hangman.js'
import { fillDefaults, fillPrompts } from '../shared/fill.js'
import { FillIntro, FillResults, FillReveal, FillRound, FillSetup } from './fill.jsx'
import { lyricsDefaults, lyricsPrompts } from '../shared/lyrics.js'
import { LyricsIntro, LyricsResults, LyricsReveal, LyricsRound, LyricsSetup } from './lyrics.jsx'
import { GeoGuessIntro, GeoGuessResults, GeoGuessReveal, GeoGuessRound, GeoGuessSetup } from './geo-guess.jsx'
import { geoDefaults, geoPoolSize, geoWinBonus } from '../shared/geo.js'
import { ArcadeIntro, ArcadeResults, ArcadeRound, headSource } from './arcade.jsx'
import { BlindPlayer, BlindReveal, useBlindAudio } from './blind-test.jsx'
import { PlayerAvatar, PlayerName } from './profile.jsx'
import { LobbyChat, RoomChatDock } from './lobby-chat.jsx'
import { ModeRules } from './lobby-rules.jsx'
import { ReadyControl } from './ready.jsx'
import { PersonalityIntro, PersonalityResults, PersonalityRound, PersonalitySetup } from './personality.jsx'
import { SpeechSettings, useQuestionSpeech } from './speech.jsx'
import { AccountButton, AccountPanel, LeaderboardPage, ProfileEditor, RolesDesigner, SeenPill, useAccount } from './account.jsx'
import { AdminReports, ReportButton, ReportModal } from './report.jsx'
import { useSettings, SettingsPanel } from './settings.jsx'
import { installUiSfx, playCorrect, playStart, playWin, playWrong, setSfxEnabled } from './sfx.js'
import { Backdrop } from './backdrop.jsx'
import { LegalPage, legalSections } from './legal.jsx'
import { heroLines, pickHomeItem, themeCovers } from './home-content.js'
import { assetBase, assetUrl, apiUrl, IS_ITCH, IS_ONLINE, socketOrigin } from './app-env.js'
import './styles.css'
import './bac.css'
import './bomb.css'

const categoryIcons = { award: Award, brain: Brain, paw: PawPrint, trophy: Trophy, twitch: Twitch, youtube: Youtube, smile: Smile, gamepad: Gamepad2, film: Film, tv: Tv, image: Image, music: Music, star: Star, eye: Eye, grid: LayoutGrid }

// Les jeux proposés, dans l'ordre du menu de création.
const GAME_MODES = [
  { id: 'quiz', title: 'Quiz', desc: 'Culture, cinéma, gaming, mèmes & images', Icon: CircleHelp, cover: themeCovers.culture, accent: '#ffcf00' },
  { id: 'blind', title: 'Blind Test', desc: 'Trouve l’artiste et le titre à l’oreille', Icon: Disc3, cover: themeCovers.youtube, accent: '#f59e0b' },
  { id: 'bac', title: 'Petit Bac', desc: 'Une lettre, six catégories, un chrono', Icon: PenLine, cover: themeCovers.culture, accent: '#38bdf8' },
  { id: 'bomb', title: 'La Bombe', desc: 'Un thème ou une syllabe, réponds avant l’explosion', Icon: Bomb, cover: themeCovers.memes, accent: '#ef4444' },
  { id: 'fill', title: 'Complète la Phrase', desc: 'Écris la chute la plus drôle, puis votez', Icon: MessageSquareQuote, cover: themeCovers.memes, accent: '#8b5cf6' },
  { id: 'lyrics', title: 'N’oubliez pas les paroles', desc: 'Complète la suite de la chanson et votez pour valider', Icon: Mic2, cover: themeCovers.youtube, accent: '#f43f5e' },
  { id: 'hangman', title: 'Le Pendu', desc: 'Devine le mot caché, une lettre apparaît toutes les X secondes', Icon: Puzzle, cover: themeCovers.memes, accent: '#a78bfa' },
  { id: 'intrus', title: 'L’Intrus', desc: 'Trouve l’élément qui ne va pas avec les autres', Icon: Eye, cover: themeCovers.memes, accent: '#a855f7' },
  { id: 'pixel', title: 'Pixel', desc: 'Une image se dépixélise, devine-la vite', Icon: LayoutGrid, cover: themeCovers.games, accent: '#22d3ee' },
  { id: 'logos', title: 'Logos & Marques', desc: 'Devine la marque à partir de son logo', Icon: Award, cover: themeCovers.culture, accent: '#f97316' },
  { id: 'price', title: 'Le Juste Prix', desc: 'Devine le juste prix ', Icon: Banknote, cover: themeCovers.cinema, accent: '#22c55e' },
  { id: 'rent', title: 'Devine le Loyer', desc: 'Photos, carte & mode Battle 100 PV', Icon: Building2, cover: themeCovers.films, accent: '#fb923c' },
  { id: 'geo', title: 'Où suis-je ?', desc: 'Vue 360° & carte interactive façon GeoGuessr', Icon: Compass, cover: themeCovers.series, accent: '#10b981' },
  { id: 'personality', title: 'Tests entre potes', desc: 'Questionnaires décalés en groupe ou solo', Icon: HeartHandshake, cover: themeCovers.memes, accent: '#ec4899' },
]
const GAME_MODE_BY_ID = Object.fromEntries(GAME_MODES.map((mode) => [mode.id, mode]))
const NEW_GAME_MODES = new Set(['bac', 'bomb', 'fill', 'lyrics', 'hangman', 'intrus', 'pixel', 'logos', 'price', 'rent', 'geo'])
const jokerIcons = { half: Sparkles, poll: BarChart3, double: Swords, time: TimerReset }
const letters = ['A', 'B', 'C', 'D']
const score = new Intl.NumberFormat('fr-FR')
const responseSeconds = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const historyKey = QUESTION_HISTORY_KEY
const speechKey = 'qc-speech'
const whatsNewKey = 'qc-whats-new'
const whatsNewVersion = '2026-12-nouveaux-modes-v2'
const lastGameKey = 'qc-last-game'
const FINAL_PHASES = ['final', 'rents-final', 'geo-final', 'bac-final', 'bomb-final', 'fill-final', 'lyrics-final', 'hangman-final', 'personality-final', 'arcade-final']

function compactSnapshotState(rawState) {
  if (!rawState) return null
  const trimPlayer = (player) => (
    player && typeof player.photo === 'string' && player.photo.length > 32768
      ? { ...player, photo: player.photoPreview || null }
      : player
  )
  return {
    ...rawState,
    perfect: [],
    players: Array.isArray(rawState.players) ? rawState.players.map(trimPlayer) : [],
    ranking: Array.isArray(rawState.ranking) ? rawState.ranking.map(trimPlayer) : [],
  }
}
const appUpdatedDate = (() => {
  try {
    const raw = typeof __APP_UPDATED_AT__ !== 'undefined' ? __APP_UPDATED_AT__ : new Date().toISOString()
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? null : d
  } catch {
    return null
  }
})()
const appUpdatedLabel = (() => {
  if (!appUpdatedDate) return ''
  const datePart = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }).format(appUpdatedDate)
  const timePart = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).format(appUpdatedDate)
  return `Dernière mise à jour le ${datePart} à ${timePart}`
})()
function formatRelativeAge(date, nowMs = Date.now()) {
  if (!date) return ''
  const diffSec = Math.max(0, Math.floor((nowMs - date.getTime()) / 1000))
  if (diffSec < 60) return 'Mise à jour à l’instant'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `Mise à jour il y a ${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `Mise à jour il y a ${hours} h`
  const days = Math.floor(hours / 24)
  return `Mise à jour il y a ${days} jour${days > 1 ? 's' : ''}`
}
const codeFromUrl = normalizeRoomCode(new URLSearchParams(location.search).get('room'))
// Lien de paiement PayPal pour les dons (modal « Soutenir »).
// Le paiement par carte passe par Stripe Checkout côté serveur (voir server/payments.js).
const DONATION_LINKS = {
  paypal: 'https://paypal.me/Malbroye',
}
const accountStyleKeys = [
  'nameColor', 'nameBackground', 'nameBackground2', 'nameBorderColor', 'nameFont', 'nameBold', 'nameItalic',
  'nameUppercase', 'nameDecoration', 'nameAnimation', 'nameSize', 'nameSpacing', 'namePaddingX', 'namePaddingY',
  'nameMarginX', 'nameMarginY', 'nameRadius', 'nameBorderWidth', 'nameShadow', 'nameBackdrop',
  'cardDesign', 'cardColor', 'cardSecondary', 'cardIntensity', 'cardBorderWidth', 'cardRadius',
  'badges', 'modeBadges', 'showRoleBadge', 'showRoleTitle', 'showRankMedal', 'showLeaderTag', 'showCurrentTag', 'showModeBadges', 'layout', 'photoMode', 'photoY', 'photoListY',
]

function stored(key, fallback, storage = 'sessionStorage') {
  try { return JSON.parse(window[storage].getItem(key)) ?? fallback } catch { return fallback }
}

function store(key, value, storage = 'sessionStorage') {
  try { window[storage].setItem(key, JSON.stringify(value)) } catch { /* Private browsing can disable storage. */ }
}

function request(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(4500).emit(event, payload, (error, response) => {
      if (error) reject(new Error('Serveur indisponible. Tu peux jouer en solo pendant ce temps.'))
      else if (!response?.ok) reject(new Error(response?.error || 'L’action a échoué.'))
      else resolve(response)
    })
  })
}

let clientLibrary
function loadSocket() {
  if (location.protocol === 'file:') return Promise.reject(new Error('Cet aperçu est hors ligne. Lance le serveur du projet pour jouer entre amis.'))
  if (window.io) return Promise.resolve(window.io)
  if (clientLibrary) return clientLibrary
  clientLibrary = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    function fail() {
      clearTimeout(timer)
      script.remove()
      clientLibrary = null
      reject(new Error('Serveur indisponible. Tu peux jouer en solo pendant ce temps.'))
    }
    const timer = setTimeout(fail, 3500)
    script.onload = () => {
      clearTimeout(timer)
      if (window.io) resolve(window.io)
      else fail()
    }
    script.onerror = fail
    script.src = apiUrl('/socket.io/socket.io.js')
    document.head.append(script)
  })
  return clientLibrary
}

function useGame(authToken) {
  const [state, setState] = useState(null)
  const [chat, setChat] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [notice, setNotice] = useState('')
  const [leaving, setLeaving] = useState(false)
  const local = useRef(null)
  const socket = useRef(null)
  const arcadeFrame = useRef(null)
  const session = useRef(stored('qc-session', null))
  const clockOffset = useRef(0)
  const ignoreState = useRef(false)
  const entering = useRef(false)
  const questionHistory = useRef(createEmptySeenHistory())
  const lastRound = useRef('')

  function readHistory() {
    const raw = stored(historyKey, questionHistory.current, 'localStorage')
    const normalized = normalizeSeenHistory(raw)
    questionHistory.current = normalized
    return normalized
  }

  useEffect(() => {
    window.resetQuestionHistory = (themeId = null) => {
      const next = resetQuestionHistory(themeId)
      questionHistory.current = next
      return next
    }
    return () => { delete window.resetQuestionHistory }
  }, [])

  function receive(next) {
    if (next.question && next.personal) {
      const round = `${next.code}/${next.personal.start}/${next.index}/${next.question.id}`
      if (round !== lastRound.current) {
        lastRound.current = round
        questionHistory.current = markQuestionsPlayed(
          readHistory(),
          [next.question],
          resolveThemeKey(next.settings),
          Date.now(),
        )
        store(historyKey, questionHistory.current, 'localStorage')
      }
    } else if (next.rents?.listing && next.phase === 'rents') {
      const round = `${next.code}/rents/${next.rents.run}/${next.rents.index}/${next.rents.listing.id}`
      if (round !== lastRound.current) {
        lastRound.current = round
        questionHistory.current = markQuestionsPlayed(
          readHistory(),
          [{ id: next.rents.listing.id }],
          `rents:${next.rents.market.id}`,
          Date.now(),
        )
        store(historyKey, questionHistory.current, 'localStorage')
      }
    } else if (next.geo?.location && next.phase === 'geo') {
      const round = `${next.code}/geo/${next.geo.run}/${next.geo.index}/${next.geo.location.id}`
      if (round !== lastRound.current) {
        lastRound.current = round
        questionHistory.current = markQuestionsPlayed(
          readHistory(),
          [{ id: next.geo.location.id }],
          `geo:${next.geo.map.id}`,
          Date.now(),
        )
        store(historyKey, questionHistory.current, 'localStorage')
      }
    } else if (next.bac?.letter && next.phase === 'bac') {
      const round = `${next.code}/bac/${next.bac.run}/${next.bac.index}/${next.bac.letter}`
      if (round !== lastRound.current) {
        lastRound.current = round
        questionHistory.current = markQuestionsPlayed(
          readHistory(),
          [{ id: `bac:${next.bac.letter}` }],
          'bac:letters',
          Date.now(),
        )
        store(historyKey, questionHistory.current, 'localStorage')
      }
    }
    clockOffset.current = next.now - Date.now()
    setState(next)
  }

  async function connect() {
    if (socket.current) return socket.current
    const io = await loadSocket()
    if (socket.current) return socket.current
    const client = io(socketOrigin(), { autoConnect: false, reconnection: true, timeout: 3500 })
    client.on('state', (next) => { if (socket.current === client && !ignoreState.current) receive(next) })
    client.on('chat-message', ({ code, message }) => {
      if (socket.current === client && session.current?.code === code) {
        setChat((messages) => [...messages, message].slice(-chatHistoryLimit))
      }
    })
    client.on('room-closed', () => {
      if (socket.current === client) returnHome('L’hôte a quitté la partie. Le salon est fermé.')
    })
    client.on('kicked', () => {
      if (socket.current === client) returnHome('Tu as été exclu du salon.')
    })
    client.on('arcade-frame', (frame) => { if (socket.current === client && !ignoreState.current) arcadeFrame.current = frame })
    client.on('disconnect', () => { if (socket.current === client && session.current) setReconnecting(true) })
    client.on('connect_error', () => {
      if (socket.current !== client || entering.current || !session.current) return
      setReconnecting(false)
      setError('Serveur indisponible. Tu peux jouer en solo pendant ce temps.')
    })
    client.on('connect', async () => {
      const pending = session.current
      if (!pending || entering.current) return
      const stillCurrent = () => socket.current === client && session.current === pending
      try {
        const response = await request(client, 'enter', { ...pending, mode: 'resume' })
        if (stillCurrent() && !ignoreState.current) {
          setError('')
          setChat(response.chat ?? [])
          receive(response.state)
        }
      } catch (problem) {
        if (!stillCurrent()) return
        returnHome(problem.message)
      } finally {
        if (socket.current === client) setReconnecting(false)
      }
    })
    socket.current = client
    return client
  }

  useEffect(() => {
    if (session.current && (!codeFromUrl || codeFromUrl === session.current.code)) {
      setBusy(true)
      setReconnecting(true)
      connect().then((client) => client.connect()).catch((problem) => {
        setError(problem.message)
        setReconnecting(false)
      }).finally(() => setBusy(false))
    }
    const interval = setInterval(() => {
      const game = local.current
      if (game && tick(game.room)) receive(view(game.room, game.player.id))
    }, 100)
    return () => {
      clearInterval(interval)
      socket.current?.disconnect()
    }
  }, [])

  async function enter(mode, profile, { code, theme, themes, personalityTest, arcade, rentGuess, rentTotal, rentDuration, rentMarket, rentBattle, geoGuess, geoTotal, geoDuration, geoMap, geoAllowSearch = false, bacGuess, bacRounds, bacDuration, bacBlitz, bombGuess, bombMode, bombLives, bombDuration, fillGuess, fillRounds, fillDuration, lyricsGuess, lyricsRounds, lyricsDuration, hangmanGuess, hangmanRounds, hangmanRevealEvery, hangmanCategory, groupHome, speedBonus = defaultSettings.speedBonus, typedAnswer = false, logosHardcore, blindGenres, total, duration, blindClip, blindClipSeconds, blindMidStart, blindDecade } = {}) {
    setError('')
    setNotice('')
    setChat([])
    setBusy(true)
    try {
      if (mode === 'local') {
        session.current = null
        store('qc-session', null)
        socket.current?.disconnect()
        setReconnecting(false)
        local.current = createRoom(profile, { local: true, personalityTest, rentGuess, rentTotal, rentDuration, rentMarket, rentBattle, geoGuess, geoTotal, geoDuration, geoMap, geoAllowSearch, bacGuess, bacRounds, bacDuration, bacBlitz, bombGuess, bombMode, bombLives, bombDuration, fillGuess, fillRounds, fillDuration, lyricsGuess, lyricsRounds, lyricsDuration, hangmanGuess, hangmanRounds, hangmanRevealEvery, hangmanCategory })
        const { room, player } = local.current
        if (blindGenres?.length) {
          act(room, player.id, { type: 'settings', settings: { blindGenres, total, duration, blindClip, blindClipSeconds, blindMidStart, blindDecade, speedBonus: true } })
          act(room, player.id, { type: 'start', history: readHistory() })
        } else if (!personalityTest && !rentGuess && !geoGuess && !bacGuess && !bombGuess && !fillGuess && !lyricsGuess && !hangmanGuess) {
          act(room, player.id, {
            type: 'settings',
            settings: {
              themes: Array.isArray(themes) ? themes : theme ? [theme] : [],
              ...(total ? { total } : {}),
              ...(duration ? { duration } : {}),
              speedBonus,
              typedAnswer,
              ...(logosHardcore !== undefined ? { logosHardcore } : {}),
            },
          })
        }
        if (personalityTest || geoGuess) act(room, player.id, { type: 'start' })
        else if (themes?.includes(illustratedCategory.id) || theme === illustratedCategory.id) act(room, player.id, { type: 'start', history: readHistory() })
        receive(view(room, player.id))
      } else {
        session.current = null
        store('qc-session', null)
        entering.current = true
        ignoreState.current = false
        const initialSettings = (!groupHome && !arcade && !personalityTest && !rentGuess && !geoGuess && !bacGuess && !bombGuess && !fillGuess && !lyricsGuess && !hangmanGuess)
          ? (blindGenres?.length
            ? { blindGenres, total, duration, blindClip, blindClipSeconds, blindMidStart, blindDecade, speedBonus: true }
            : {
                themes: Array.isArray(themes) ? themes : theme ? [theme] : [],
                ...(total ? { total } : {}),
                ...(duration ? { duration } : {}),
                speedBonus,
                typedAnswer,
                ...(logosHardcore !== undefined ? { logosHardcore } : {}),
              })
          : undefined
        const client = (await connect()).connect()
        const response = await request(client, 'enter', { mode, code, profile, settings: initialSettings, personalityTest, arcade, rentGuess, rentTotal, rentDuration, rentMarket, rentBattle, geoGuess, geoTotal, geoDuration, geoMap, geoAllowSearch, bacGuess, bacRounds, bacDuration, bacBlitz, bombGuess, bombMode, bombLives, bombDuration, fillGuess, fillRounds, fillDuration, lyricsGuess, lyricsRounds, lyricsDuration, hangmanGuess, hangmanRounds, hangmanRevealEvery, hangmanCategory, groupHome, auth: authToken })
        if (socket.current !== client) return false
        session.current = { code: response.state.code, token: response.token }
        store('qc-session', session.current)
        setChat(response.chat ?? [])
        receive(response.state)
      }
      store('qc-profile', { ...profile, name: profile.name.trim().replace(/\s+/g, ' ') }, 'localStorage')
      return true
    } catch (problem) {
      if (mode !== 'local') socket.current?.disconnect()
      setError(problem.message)
      return false
    } finally {
      entering.current = false
      setBusy(false)
    }
  }

  async function action(input) {
    setError('')
    const preparingQuiz = input.type === 'prepare' && !input.personalityTest && !input.arcade && !input.rentGuess && !input.geoGuess && !input.bacGuess && !input.bombGuess && !input.fillGuess && !input.lyricsGuess && !input.hangmanGuess
    const startingWithHistory = !state?.personality && !state?.arcade && (
      input.type === 'start' || (input.type === 'ready' && state?.phase === 'lobby')
    )
    const command = preparingQuiz || startingWithHistory ? { ...input, history: readHistory() } : input
    try {
      if (local.current) {
        act(local.current.room, local.current.player.id, command)
        receive(view(local.current.room, local.current.player.id))
      } else {
        if (!socket.current?.connected || reconnecting) throw new Error('Reconnexion au salon en cours…')
        await request(socket.current, 'action', command)
      }
      return true
    } catch (problem) {
      setError(problem.message)
      return false
    }
  }

  function returnHome(message = '') {
    ignoreState.current = true
    arcadeFrame.current = null
    local.current = null
    session.current = null
    store('qc-session', null)
    const client = socket.current
    socket.current = null
    client?.disconnect()
    setState(null)
    setChat([])
    setError('')
    setReconnecting(false)
    setNotice(message)
    const url = new URL(location.href)
    url.searchParams.delete('room')
    history.replaceState(null, '', url)
  }

  async function leave() {
    if (leaving) return false
    const client = socket.current
    const onlineHost = state && !state.local && state.selfId === state.hostId
    setError('')
    if (onlineHost && !client?.connected) {
      setError('Attends la reconnexion pour fermer le salon.')
      return false
    }
    if (client?.connected) {
      setLeaving(true)
      try {
        await request(client, 'action', { type: 'leave' })
      } catch (problem) {
        if (socket.current === client) setError(problem.message)
        return false
      } finally {
        setLeaving(false)
      }
      if (socket.current !== client) return false
    }
    returnHome()
    return true
  }

  const aimArcade = useCallback((angle) => {
    if (socket.current?.connected) socket.current.volatile.emit('arcade-aim', angle)
  }, [])
  async function sendChat(text) {
    if (!socket.current?.connected || reconnecting) throw new Error('Reconnexion au salon en cours.')
    await request(socket.current, 'chat-send', text)
  }
  async function loadAvatarPreview(id) {
    if (local.current) return local.current.room.players.get(id)?.photoPreview ?? null
    if (!socket.current?.connected || reconnecting) throw new Error('Reconnexion au salon en cours.')
    return (await request(socket.current, 'avatar-preview', id)).photo ?? null
  }
  return { state, chat, sendChat, busy, error, reconnecting, notice, leaving, clockOffset, enter, action, leave, arcadeFrame, aimArcade, loadAvatarPreview, clearError: () => setError('') }
}

function CategoryIcon({ category, size = 22 }) {
  const Icon = categoryIcons[category.icon]
  return <Icon size={size} strokeWidth={2} />
}

function Logo() {
  return <span className="logo"><span className="logo-mark"><Zap size={20} strokeWidth={3} fill="currentColor" /></span><span className="logo-wordmark"><span>LA BANDE DE</span>{' '}<span>QUIZ</span></span></span>
}

function Modal({ title, children, close, className = '', closeOnBackdrop = true }) {
  const ref = useRef(null)
  const downOnBackdrop = useRef(false)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  function dismiss() {
    ref.current.close()
    close()
  }
  return <dialog ref={ref} className={'modal ' + className} aria-label={title} onCancel={(event) => { event.preventDefault(); dismiss() }} onMouseDown={(event) => { downOnBackdrop.current = event.target === event.currentTarget }} onClick={(event) => { if (closeOnBackdrop && event.target === event.currentTarget && downOnBackdrop.current) dismiss() }}>
    <div className="modal-body">
      <div className="modal-heading"><h2 className="display">{title}</h2><button type="button" className="icon-button" onClick={dismiss} aria-label="Fermer"><X size={20} /></button></div>
      {children}
    </div>
  </dialog>
}

function AgeGate({ onContinue, onLeave, leaving }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="modal age-gate" aria-label="Vérification d’âge" onCancel={(event) => event.preventDefault()}>
    <div className="modal-body">
      <div className="age-gate-mark" aria-hidden="true"><Star size={30} /></div>
      <h2 className="display">Réservé aux adultes</h2>
      <p className="modal-message">La catégorie « Acteur / Actrice X » porte sur des personnalités du cinéma pour adultes. Elle ne contient aucune image explicite : uniquement des portraits biographiques. Tu dois avoir 18 ans ou plus pour y accéder.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="button primary" onClick={onContinue}>J’ai 18 ans ou plus (Continuer)</button>
        <button type="button" className="button secondary" onClick={onLeave} disabled={leaving}>Quitter / Retour</button>
      </div>
    </div>
  </dialog>
}

function ErrorText({ children }) {
  return children ? <p className="error-text" role="alert">{children}</p> : null
}

const headSequence = ['flo', 'mathis', 'axel']
const headTilts = { flo: -12, mathis: 11, axel: -8 }
const stickerCols = 20
const stickerRows = 15
const stickerGrid = Array.from({ length: stickerRows }, (_, row) => ({
  row,
  stagger: row % 2 === 1,
  cells: Array.from({ length: stickerCols }, (_, col) => {
    const kind = headSequence[(col + (row % 2) * 2) % headSequence.length]
    return { col, kind, tilt: headTilts[kind] }
  }),
}))

function pickEggSpot(previous) {
  const minRow = 3
  const maxRow = 7
  const minCol = 2
  const maxCol = 7
  let row
  let col
  do {
    row = minRow + Math.floor(Math.random() * (maxRow - minRow + 1))
    col = minCol + Math.floor(Math.random() * (maxCol - minCol + 1))
  } while (previous && previous.row === row && previous.col === col)
  return { row, col }
}

const HomeStickers = React.memo(function HomeStickers({ paused }) {
  const portrait = imageCatalog['timothee-chalamet']
  const prefix = assetBase
  const soundSrc = assetUrl('chalamet.mp3')
  const [open, setOpen] = useState(false)
  const [portraitSrc, setPortraitSrc] = useState(null)
  const [eggSpot, setEggSpot] = useState(() => pickEggSpot())
  const lastEggSpot = useRef(eggSpot)
  const respawnTimer = useRef(null)
  const taps = useRef({ count: 0, last: 0 })
  const sound = useRef(null)

  useEffect(() => () => clearTimeout(respawnTimer.current), [])

  useEffect(() => {
    if (paused) return
    const paths = [...localMediaPaths(portrait.file), portrait.url]
    const preload = new window.Image()
    function loadNext() {
      const next = paths.shift()
      if (next) preload.src = next
      else setPortraitSrc('')
    }
    preload.onload = () => setPortraitSrc(preload.src)
    preload.onerror = loadNext
    loadNext()
    return () => { preload.onload = preload.onerror = null }
  }, [portrait, paused])

  useEffect(() => {
    if (!open || portraitSrc === null) return
    const audio = sound.current
    if (!audio) return
    audio.volume = 1
    audio.currentTime = 0
    audio.play().catch(() => {})
    return () => audio.pause()
  }, [open, portraitSrc])

  if (paused) return null

  function crackEgg() {
    const now = performance.now()
    const count = now - taps.current.last <= 600 ? taps.current.count + 1 : 1
    taps.current = { count: count % 4, last: now }
    if (count === 4) {
      taps.current = { count: 0, last: 0 }
      setEggSpot(null)
      setOpen(true)
    }
  }

  function closeEgg() {
    setOpen(false)
    clearTimeout(respawnTimer.current)
    const delay = 4000 + Math.round(Math.random() * 5000)
    respawnTimer.current = setTimeout(() => {
      const next = pickEggSpot(lastEggSpot.current)
      lastEggSpot.current = next
      setEggSpot(next)
    }, delay)
  }

  return <div className="home-stickers">
    <audio ref={sound} src={soundSrc} preload="auto" hidden />
    <div className="home-sticker-stage">
      <div className="home-sticker-pattern" aria-hidden="true">
        {stickerGrid.map(({ row, stagger, cells }) => <div key={row} className={'home-sticker-row' + (stagger ? ' is-stagger' : '')}>
          {cells.map(({ col, kind, tilt }) => {
            const isEggCell = eggSpot && row === eggSpot.row && col === eggSpot.col
            return <div key={col} className="home-sticker-cell" style={{ '--tilt': `${tilt}deg` }}>
              {!isEggCell && <img className="home-sticker-head" src={`${prefix}${kind}.png`} alt="" decoding="async" draggable={false} />}
            </div>
          })}
        </div>)}
      </div>
    </div>
    <div className="home-egg-stage">
      <div className="home-egg-pattern">
        {stickerGrid.map(({ row, stagger, cells }) => <div key={row} className={'home-sticker-row' + (stagger ? ' is-stagger' : '')}>
          {cells.map(({ col, tilt }) => {
            const isEggCell = eggSpot && row === eggSpot.row && col === eggSpot.col
            return <div key={col} className="home-sticker-cell" style={{ '--tilt': `${tilt}deg` }}>
              {isEggCell && <button
                type="button"
                className="home-egg home-sticker-egg"
                aria-label="Œuf"
                onClick={crackEgg}
              ><span aria-hidden="true">🥚</span></button>}
            </div>
          })}
        </div>)}
      </div>
    </div>
    {open && <Modal title="Timothée Chalamet" className="home-egg-reveal" closeOnBackdrop={false} close={closeEgg}>
      {portraitSrc && <img src={portraitSrc} alt="" />}
    </Modal>}
  </div>
})

function useHomeRotation(items, key) {
  const [selection] = useState(() => pickHomeItem(items, stored(key, [], 'localStorage')))
  useEffect(() => { store(key, selection.history, 'localStorage') }, [key, selection])
  return selection.item
}

function OpenRooms({ game, profile, onClose }) {
  const [rooms, setRooms] = useState([])
  const [error, setError] = useState('')
  const [joining, setJoining] = useState('')
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const data = await fetch(apiUrl('/api/open-rooms')).then((response) => response.json())
        if (!cancelled) setRooms(data.rooms ?? [])
      } catch {
        if (!cancelled) setError('Impossible de charger les salons ouverts.')
      }
    }
    load()
    const interval = setInterval(load, 5000)
    return () => { cancelled = true; clearInterval(interval) }
  }, [])
  async function join(code) {
    setJoining(code)
    setError('')
    const ok = await game.enter('join', profile, { code })
    setJoining('')
    if (ok) onClose()
  }
  return <div className="open-rooms">
    {error && <p className="error-text" role="alert">{error}</p>}
    {rooms.length === 0 ? <p className="field-note">Aucun salon ouvert pour l’instant. Crée un groupe pour apparaître ici.</p> : <ul className="open-rooms-list">
      {rooms.map((room) => <li key={room.code}>
        <div className="open-room-info">
          <strong className="display">{room.code}</strong>
          <span>{room.personality ? 'Questionnaire' : room.rents ? 'Devine le Loyer' : room.geo ? 'Où suis-je ?' : room.blind ? 'Blind test' : 'Quiz'} · {room.players} joueur{room.players > 1 ? 's' : ''} · hôte {room.hostName}</span>
        </div>
        <button className="button primary small" onClick={() => join(room.code)} disabled={joining === room.code || !profile.name.trim() || game.busy}>{joining === room.code ? '…' : 'Rejoindre'}</button>
      </li>)}
    </ul>}
    {!profile.name.trim() && <p className="field-note">Choisis d’abord ton pseudo pour rejoindre un salon.</p>}
  </div>
}

function Home({ game, profile, setProfile, photoBusy, openPrepare, openRooms, resumeGame, group, code, setCode, openProfile, seenQuestions, lastGame, onOpenLastGame }) {
  const headline = useHomeRotation(heroLines, 'qc-hero')
  const [stickersPaused, setStickersPaused] = useState(() => stored('qc-stickers-paused-v2', false, 'localStorage'))
  const canChoose = !group || (group.groupHome && group.selfId === group.hostId)
  const legacyCode = codeFromUrl.length === 6 && code.length > roomCodeLength
  const totalQuizCount = categories.reduce((sum, { id }) => sum + (id === adultCategory.id ? 0 : (questionCounts[id] ?? 0)), 0)
  const totalBlindCount = blindGenres.reduce((sum, { id }) => sum + (blindCounts[id] ?? 0), 0)
  const totalRentCount = rentAvailableMarkets.filter((m) => m.id !== 'items').reduce((sum, m) => sum + rentPoolSize(m.id), 0)
  useEffect(() => { store('qc-stickers-paused-v2', stickersPaused, 'localStorage') }, [stickersPaused])

  const modeBadges = {
    quiz: `${score.format(totalQuizCount)} questions`,
    blind: `${score.format(totalBlindCount)} titres`,
    bac: `${bacLetters.length} lettres`,
    bomb: `${bombSyllables.length + bombThemes.length} défis`,
    fill: `${fillPrompts.length} phrases`,
    lyrics: `${lyricsPrompts.length} chansons`,
    hangman: `${hangmanWords.length} mots`,
    intrus: `${questionCounts.intrus ?? 0} séries`,
    pixel: `${questionCounts.pixel ?? 0} images`,
    logos: `${questionCounts.logos ?? 0} logos`,
    price: `${rentPoolSize('items')} prix`,
    rent: `${score.format(totalRentCount)} annonces`,
    geo: `${geoPoolSize('all')} lieux`,
    personality: `${Object.keys(personalityTests).length} tests`,
  }
  const isModeNew = (id) => NEW_GAME_MODES.has(id) && !(Number(seenQuestions?.[`mode:${id}`]) > 0)
  const newModes = GAME_MODES.filter(({ id }) => isModeNew(id))
  const classicModes = GAME_MODES.filter(({ id }) => !isModeNew(id))
  const renderGameCard = ({ id, title, desc, Icon, accent }) => {
    const isNew = isModeNew(id)
    return <button
      type="button"
      key={id}
      className={'home-game-card' + (isNew ? ' is-new' : '')}
      style={{ '--mode-accent': accent }}
      disabled={game.busy || game.reconnecting}
      onClick={() => openPrepare(id)}
    >
      {isNew && <span className="mode-new-pill is-card">Nouveau</span>}
      <span className="home-game-media" aria-hidden="true">
        <span className="home-game-watermark"><Icon size={114} strokeWidth={1.35} /></span>
        <img
          className="home-game-bg"
          src={assetUrl(`image_mode_de_jeu/${id}.jpg`)}
          alt=""
          loading="lazy"
          onError={(event) => { event.currentTarget.style.display = 'none' }}
        />
        <span className="home-game-scrim" />
      </span>
      <div className="home-game-top">
        <span className="home-game-icon" aria-hidden="true"><Icon size={20} /></span>
        <span className="home-game-badge">{modeBadges[id]}</span>
      </div>
      <div className="home-game-body">
        <strong>{title}</strong>
        <span>{desc}</span>
      </div>
      <span className="home-game-go" aria-hidden="true"><ArrowRight size={16} /></span>
    </button>
  }

  const hasGroupChat = group?.phase === 'lobby'

  return <main className={'home ' + (hasGroupChat ? 'page-width-wide' : 'page-width')}>
    <HomeStickers paused={stickersPaused} />

    <section className={'home-hero' + (hasGroupChat ? ' has-group-chat' : '')} aria-labelledby="home-title">
      <div className="home-hero-copy">
        {newModes.length > 0 && (canChoose ? (
          <button type="button" className="home-new-pill" disabled={game.busy || game.reconnecting} onClick={() => openPrepare(newModes[0].id, undefined, true)}>
            <Sparkles size={13} aria-hidden="true" />
            <strong>Nouveau</strong>
            <span>{newModes.slice(0, 4).map((m) => m.title).join(', ')}{newModes.length > 4 ? '…' : ''}</span>
          </button>
        ) : (
          <span className="home-new-pill">
            <Sparkles size={13} aria-hidden="true" />
            <strong>Nouveau</strong>
            <span>{newModes.slice(0, 4).map((m) => m.title).join(', ')}{newModes.length > 4 ? '…' : ''}</span>
          </span>
        ))}
        <h1 className="display hero-title" id="home-title">{headline[0]} <em>{headline[1]}</em></h1>
        <p className="home-lead">
          {group
            ? group.groupHome ? 'Ton groupe est prêt. Choisis le prochain jeu à lancer.' : 'Tu es toujours dans le groupe. Reprends la partie en un clic.'
            : 'Joue en solo contre les bots ou crée un salon avec tes amis en deux clics.'}
        </p>
        <div className="home-actions">
          {!group ? <>
            <button className="button primary home-cta" disabled={game.busy} onClick={() => openPrepare('quiz', undefined, true)}><Play size={18} fill="currentColor" /> Créer une partie</button>
            {IS_ONLINE && <button className="button secondary home-cta" disabled={game.busy} onClick={openRooms}><Users size={17} /> Salons ouverts</button>}
          </> : !group.groupHome ? (
            <button className="button primary home-cta" onClick={resumeGame}><Play size={18} fill="currentColor" /> Reprendre la partie</button>
          ) : canChoose && (
            <button className="button primary home-cta" disabled={game.reconnecting} onClick={() => openPrepare('quiz', undefined, true)}><Play size={18} fill="currentColor" /> Choisir un jeu</button>
          )}
          {lastGame?.state && (
            <button type="button" className="button secondary home-cta last-game-cta" onClick={onOpenLastGame}>
              <Trophy size={17} /> Dernière partie
            </button>
          )}
        </div>
      </div>

      <div className={'home-hero-side' + (hasGroupChat ? ' is-split' : '')}>
        {group ? <section className="home-join-card" aria-label="Ton groupe">
          <div className="home-join-head"><h2 className="display">Ton groupe</h2><span className="home-join-tag"><Users size={13} /> En ligne</span></div>
          <RoomInvite code={group.code} />
          <RoomPlayers state={group} action={game.action} reconnecting={game.reconnecting} loadAvatarPreview={game.loadAvatarPreview} />
          {group.selfId !== group.hostId && group.groupHome && <p className="wait-note"><span /> L’hôte choisit le prochain jeu.</p>}
          <ErrorText>{game.error}</ErrorText>
        </section> : IS_ITCH && !IS_ONLINE ? <section className="home-join-card" aria-label="Version solo">
          <div className="home-join-head"><h2 className="display">Version solo</h2><span className="home-join-tag"><Gamepad2 size={13} /> itch.io</span></div>
          <p className="field-note">Cette version se joue en solo contre les bots. Choisis un mode et lance une partie.</p>
          <button type="button" className="button primary w-full justify-center" disabled={game.busy} onClick={() => openPrepare('quiz', undefined, true)}><Play size={17} fill="currentColor" /> Choisir un jeu</button>
        </section> : <form className="home-join-card" onSubmit={(event) => { event.preventDefault(); game.enter('join', profile, { code }) }}>
          <div className="home-join-head">
            <h2 className="display">Rejoindre un salon</h2>
            <span className="home-join-tag">Code à 3 lettres</span>
          </div>
          <div className="home-code-field">
            <label className="sr-only" htmlFor="room-code">Code du salon</label>
            <input
              id="room-code"
              className="home-code-input"
              placeholder="ABC"
              autoComplete="off"
              spellCheck="false"
              maxLength={legacyCode ? 6 : roomCodeLength}
              minLength={roomCodeLength}
              pattern={legacyCode ? '[A-Za-z0-9]{6}|[A-Za-z]{3}' : '[A-Za-z0-9]{3}'}
              required
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, legacyCode ? 6 : roomCodeLength))}
            />
          </div>
          <div className="home-pseudo-row">
            <button type="button" className="home-avatar-btn" onClick={openProfile} title="Personnaliser mon profil" aria-label="Personnaliser mon profil">
              <PlayerAvatar player={profile} />
            </button>
            <label className="sr-only" htmlFor="join-name">Ton pseudo</label>
            <input id="join-name" placeholder="Ton pseudo…" autoComplete="nickname" required maxLength={20} value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} />
            <button type="button" className="icon-button home-profile-edit" onClick={openProfile} title="Personnaliser mon profil" aria-label="Personnaliser mon profil"><Pencil size={15} /></button>
          </div>
          <ErrorText>{game.error}</ErrorText>
          <button className="button primary w-full justify-center" disabled={game.busy || photoBusy}>Rejoindre <ArrowRight size={17} /></button>
        </form>}
        {group?.phase === 'lobby' && <LobbyChat key={group.code} selfId={group.selfId} players={group.players} messages={game.chat} send={game.sendChat} reconnecting={game.reconnecting} />}
      </div>
    </section>

    {canChoose && <section className="home-section" aria-labelledby="home-games-title">
      {newModes.length > 0 && <>
        <div className="home-section-head">
          <div>
            <h2 className="display" id="home-games-title">Nouveaux modes de jeu</h2>
            <p>Les dernières nouveautés à tester en solo ou entre potes.</p>
          </div>
        </div>
        <div className="home-games-grid">
          {newModes.map(renderGameCard)}
        </div>
      </>}

      <div className={'home-section-head' + (newModes.length > 0 ? ' home-section-subhead' : '')}>
        <div>
          <h2 className="display" id={newModes.length === 0 ? 'home-games-title' : undefined}>Les classiques</h2>
          <p>Les modes incontournables du club.</p>
        </div>
      </div>
      <div className="home-games-grid">
        {classicModes.map(renderGameCard)}
      </div>
    </section>}
  </main>
}

function SpeedBonusSetting({ enabled, onChange, disabled = false }) {
  return <label className="speed-setting">
    <Zap size={18} aria-hidden="true" />
    <span><strong>Bonus de rapidité</strong><small>Jusqu’à {maxSpeedBonus} pts bonus si tu réponds vite.</small></span>
    <input type="checkbox" checked={enabled} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
  </label>
}

function BlindTestSetup({ selected, setSelected, total, setTotal, duration, setDuration, clip, setClip, clipSeconds, setClipSeconds, midStart, setMidStart, decade, setDecade }) {
  const allSelected = selected.length === blindGenreIds.length
  return <div className="creator-fields">
    <div className="creator-field">
      <div className="creator-label-row">
        <span className="creator-label">Styles musicaux</span>
        <button type="button" className="creator-link" onClick={() => setSelected(allSelected ? [] : blindGenreIds.slice())}>
          {allSelected ? 'Tout décocher' : 'Tout sélectionner'}
        </button>
      </div>
      <div className="creator-chips">
        {blindGenres.map((genre) => <button
          type="button"
          className="creator-chip"
          key={genre.id}
          aria-pressed={selected.includes(genre.id)}
          onClick={() => setSelected(selected.includes(genre.id) ? selected.filter((id) => id !== genre.id) : [...selected, genre.id])}
        >
          <CategoryIcon category={genre} size={14} />
          <span>{genre.name}</span>
        </button>)}
      </div>
    </div>

    <div className="creator-inline-grid">
      <div className="creator-field">
        <span className="creator-label">Manches</span>
        <div className="creator-pills">
          {[5, 10, 15, 20].map((count) => <button key={count} type="button" className="creator-pill" aria-pressed={total === count} onClick={() => setTotal(count)}>{count}</button>)}
        </div>
      </div>
      <div className="creator-field">
        <span className="creator-label">Écoute</span>
        <div className="creator-pills">
          {[20, 30].map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={duration === seconds} onClick={() => setDuration(seconds)}>{seconds} s</button>)}
        </div>
      </div>
    </div>

    <details className="creator-advanced">
      <summary><span>Options avancées</span><ChevronDown size={15} /></summary>
      <div className="creator-advanced-body">
        <label className="field-label">Années
          <select value={decade} onChange={(event) => setDecade(event.target.value)}>
            {blindDecades.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="speed-setting">
          <Disc3 size={18} aria-hidden="true" />
          <span><strong>Extrait court en boucle</strong><small>Joue un court extrait aléatoire du morceau.</small></span>
          <input type="checkbox" checked={clip} onChange={(event) => setClip(event.target.checked)} />
        </label>
        {clip && <div className="creator-field">
          <span className="creator-label">Durée de l’extrait</span>
          <div className="creator-pills">
            {blindClipDurations.map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={clipSeconds === seconds} onClick={() => setClipSeconds(seconds)}>{String(seconds).replace('.', ',')} s</button>)}
          </div>
        </div>}
        {!clip && <label className="speed-setting">
          <Disc3 size={18} aria-hidden="true" />
          <span><strong>Commencer au milieu</strong><small>Démarre vers 30 % du titre pour éviter les intros.</small></span>
          <input type="checkbox" checked={midStart} onChange={(event) => setMidStart(event.target.checked)} />
        </label>}
      </div>
    </details>
  </div>
}

function Settings({ state, action, host, onChangeGame }) {
  const { settings } = state
  const themeCounts = state.questionCounts ?? questionCounts
  const blindCountsLocal = state.blindCounts ?? blindCounts
  const isBlind = settings.blindGenres.length > 0
  const isIntrus = !isBlind && settings.themes.length === 1 && settings.themes[0] === 'intrus'
  const isPixel = !isBlind && settings.themes.length === 1 && settings.themes[0] === 'pixel'
  const isLogos = !isBlind && settings.themes.length === 1 && settings.themes[0] === 'logos'
  const total = categories.reduce((sum, { id }) => sum + (id === adultCategory.id ? 0 : themeCounts[id]), 0)
  const limit = isBlind
    ? questionPool([], settings.blindGenres, [], false, settings.blindDecade).length
    : settings.themes.length
      ? questionPool(settings.themes, [], settings.adultCountries, settings.adultFamousOnly).length
      : total
  const update = (change) => action({ type: 'settings', settings: change })
  const toggleTheme = (id) => action({ type: 'settings', theme: id })
  const toggleBlindGenre = (id) => action({ type: 'settings', blindGenre: id })
  const toggleAdultCountry = (id) => action({ type: 'settings', adultCountry: id })
  const allBlind = settings.blindGenres.length === blindGenreIds.length
  const adultSelected = settings.themes.includes(adultCategory.id)
  const selectableCountries = adultCountries.filter((country) => country.count >= 3)
  const famousCount = questionPool(['adult'], [], [], true).length
  const pornhubTopCount = questionPool(['adult'], [], [], false, 'all', true).length
  const recentCount = questionPool(['adult'], [], [], false, 'all', false, true).length

  return <section className="panel lobby-settings-card">
    <div className="lobby-settings-head">
      <div>
        <h2 className="display">{isBlind ? 'Réglages du Blind Test' : isIntrus ? 'Réglages de L’Intrus' : isPixel ? 'Réglages de Pixel' : isLogos ? 'Réglages de Logos & Marques' : 'Réglages du Quiz'}</h2>
        <p className="field-note">{score.format(limit)} {isBlind ? 'musiques' : 'questions'} disponibles{!host ? ' · Seul l’hôte peut modifier' : ''}</p>
      </div>
      {!state.local && host && <button className="button secondary small" type="button" onClick={onChangeGame}><Shuffle size={14} /> Changer de jeu</button>}
    </div>

    <div className="creator-inline-grid">
      <div className="creator-field">
        <span className="creator-label">{isBlind ? 'Manches' : 'Questions'}</span>
        <div className="creator-pills">
          {counts.map((count) => <button
            key={count}
            type="button"
            className="creator-pill"
            disabled={!host || count > limit}
            aria-pressed={settings.total === count}
            onClick={() => update({ total: count })}
          >{count}</button>)}
        </div>
      </div>
      <div className="creator-field">
        <span className="creator-label">Chrono</span>
        <div className="creator-pills">
          {(isBlind ? [20, 30] : durations).map((seconds) => <button
            key={seconds}
            type="button"
            className="creator-pill"
            disabled={!host}
            aria-pressed={settings.duration === seconds}
            onClick={() => update({ duration: seconds })}
          >{seconds} s</button>)}
        </div>
      </div>
    </div>

    {isBlind ? <div className="creator-field">
      <div className="creator-label-row">
        <span className="creator-label">Styles musicaux</span>
        {host && <button type="button" className="creator-link" onClick={() => update({ blindGenres: allBlind ? [blindGenreIds[0]] : blindGenreIds.slice() })}>
          {allBlind ? 'Réduire' : 'Tout sélectionner'}
        </button>}
      </div>
      <div className="creator-chips">
        {blindGenres.map((genre) => <button
          type="button"
          disabled={!host}
          className="creator-chip"
          key={genre.id}
          aria-pressed={settings.blindGenres.includes(genre.id)}
          onClick={() => toggleBlindGenre(genre.id)}
        >
          <CategoryIcon category={genre} size={14} />
          <span>{genre.name}</span>
          <small>{blindCountsLocal[genre.id]}</small>
        </button>)}
      </div>
    </div> : <div className="creator-field">
      <div className="creator-label-row">
        <span className="creator-label">Thèmes</span>
        {host && settings.themes.length > 0 && <button type="button" className="creator-link" onClick={() => update({ themes: [] })}>Tous les thèmes</button>}
      </div>
      <div className="creator-chips">
        <button type="button" disabled={!host} className="creator-chip" aria-pressed={!settings.themes.length} onClick={() => update({ themes: [] })}>
          <Shuffle size={14} /><span>Tout mélanger</span>
        </button>
        {themeOptions.map((category) => <button
          type="button"
          disabled={!host}
          className="creator-chip"
          key={category.id}
          aria-pressed={settings.themes.includes(category.id)}
          onClick={() => toggleTheme(category.id)}
        >
          <CategoryIcon category={category} size={14} />
          <span>{category.name}</span>
          <small>{themeCounts[category.id]}</small>
        </button>)}
      </div>
    </div>}

    {adultSelected && <details className="creator-advanced">
      <summary><span>Filtres catégorie adulte</span><ChevronDown size={15} /></summary>
      <div className="creator-advanced-body">
        <div className="creator-chips">
          <button type="button" disabled={!host} aria-pressed={!settings.adultCountries.length} className="creator-chip" onClick={() => update({ adultCountries: [] })}><Globe2 size={14} /> Tous les pays</button>
          {selectableCountries.map((country) => <button type="button" disabled={!host} className="creator-chip" key={country.id} aria-pressed={settings.adultCountries.includes(country.id)} onClick={() => toggleAdultCountry(country.id)}><span>{country.name}</span><small>{country.count}</small></button>)}
        </div>
        <label className="speed-setting">
          <Star size={17} aria-hidden="true" />
          <span><strong>Uniquement les plus connus</strong><small>Limite aux {famousCount} personnalités les plus célèbres.</small></span>
          <input type="checkbox" checked={settings.adultFamousOnly ?? false} disabled={!host} onChange={(event) => update({ adultFamousOnly: event.target.checked, adultPornhubTop: false, adultRecent: false })} />
        </label>
        <label className="speed-setting">
          <Star size={17} aria-hidden="true" />
          <span><strong>Top Pornhub</strong><small>Garde les {pornhubTopCount} personnalités du classement.</small></span>
          <input type="checkbox" checked={settings.adultPornhubTop ?? false} disabled={!host} onChange={(event) => update({ adultPornhubTop: event.target.checked, adultFamousOnly: false, adultRecent: false })} />
        </label>
        <label className="speed-setting">
          <Star size={17} aria-hidden="true" />
          <span><strong>Récente</strong><small>Garde les {recentCount} profils récents.</small></span>
          <input type="checkbox" checked={settings.adultRecent ?? false} disabled={!host} onChange={(event) => update({ adultRecent: event.target.checked, adultFamousOnly: false, adultPornhubTop: false })} />
        </label>
      </div>
    </details>}

    <details className="creator-advanced">
      <summary><span>Options avancées & Jokers</span><ChevronDown size={15} /></summary>
      <div className="creator-advanced-body">
        {isBlind ? <>
          <label className="field-label">Années
            <select disabled={!host} value={settings.blindDecade ?? 'all'} onChange={(event) => update({ blindDecade: event.target.value })}>
              {blindDecades.map((decade) => <option key={decade.id} value={decade.id}>{decade.name}</option>)}
            </select>
          </label>
          <label className="speed-setting">
            <Disc3 size={18} aria-hidden="true" />
            <span><strong>Extrait court en boucle</strong><small>Joue un court extrait aléatoire du morceau.</small></span>
            <input type="checkbox" checked={settings.blindClip ?? false} disabled={!host} onChange={(event) => update({ blindClip: event.target.checked })} />
          </label>
          {settings.blindClip && <label className="field-label">Durée de l’extrait
            <select disabled={!host} value={settings.blindClipSeconds ?? 2} onChange={(event) => update({ blindClipSeconds: Number(event.target.value) })}>
              {blindClipDurations.map((seconds) => <option key={seconds} value={seconds}>{String(seconds).replace('.', ',')} s</option>)}
            </select>
          </label>}
          {!settings.blindClip && <label className="speed-setting">
            <Disc3 size={18} aria-hidden="true" />
            <span><strong>Commencer au milieu</strong><small>Démarre vers 30 % du morceau.</small></span>
            <input type="checkbox" checked={settings.blindMidStart ?? false} disabled={!host} onChange={(event) => update({ blindMidStart: event.target.checked })} />
          </label>}
        </> : <>
          <SpeedBonusSetting enabled={settings.speedBonus ?? defaultSettings.speedBonus} disabled={!host} onChange={(speedBonus) => update({ speedBonus })} />
          <label className="speed-setting">
            <Pencil size={18} aria-hidden="true" />
            <span><strong>Réponse libre</strong><small>Écrire la réponse avant le QCM.</small></span>
            <input type="checkbox" checked={settings.typedAnswer ?? false} disabled={!host} onChange={(event) => update({ typedAnswer: event.target.checked })} />
          </label>
          {isLogos && <label className="speed-setting">
            <Award size={18} aria-hidden="true" />
            <span><strong>Mode Hardcore (lignes masquées)</strong><small>Décoche pour afficher le logo complet en mode Normal.</small></span>
            <input type="checkbox" checked={settings.logosHardcore !== false} disabled={!host} onChange={(event) => update({ logosHardcore: event.target.checked })} />
          </label>}
        </>}
        <div className="joker-settings">
          {jokers.map(({ id, name, description }) => {
            const Icon = jokerIcons[id]
            return <label className="joker-setting" key={id}>
              <span className="joker-icon"><Icon size={17} /></span>
              <span><strong>{name}</strong><small>{description}</small></span>
              <select aria-label={'Quantité de jokers ' + name} disabled={!host} value={settings.jokers[id]} onChange={(event) => update({ jokers: { [id]: Number(event.target.value) } })}>
                <option value={0}>Désactivé</option>
                {[1, 2, 3].map((count) => <option key={count} value={count}>× {count}</option>)}
              </select>
            </label>
          })}
        </div>
      </div>
    </details>
  </section>
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return true } catch { /* Use the selection fallback. */ }
  }
  const field = document.createElement('textarea')
  field.value = text
  field.style.position = 'fixed'
  field.style.opacity = '0'
  document.body.append(field)
  field.select()
  try { return document.execCommand('copy') } catch { return false } finally { field.remove() }
}

function RoomInvite({ code }) {
  const [copied, setCopied] = useState('')
  async function copy(kind) {
    const url = new URL(location.href)
    url.searchParams.set('room', code)
    setCopied(await copyText(kind === 'code' ? code : url.toString()) ? kind : 'failed')
  }
  return <div className="lobby-code"><div className="field-label">Code du groupe</div><strong className="display">{code}</strong><div className="flex flex-wrap gap-2"><button className="button small secondary" onClick={() => copy('code')}>{copied === 'code' ? <Check size={15} /> : <Copy size={15} />}{copied === 'code' ? 'Code copié' : 'Copier le code'}</button><button className="button small secondary" onClick={() => copy('link')}>{copied === 'link' ? <Check size={15} /> : <Copy size={15} />}{copied === 'link' ? 'Lien copié' : 'Copier le lien'}</button></div>{copied === 'failed' && <p className="field-note" role="status">Sélectionne le code pour le copier.</p>}</div>
}

function LobbyAvatar({ player, arcade, loadAvatarPreview }) {
  const [expanded, setExpanded] = useState(false)
  const [detail, setDetail] = useState(undefined)
  const trigger = useRef(null)
  const loading = useRef(false)
  const photo = arcade ? headSource(player) : player.photo
  if (!photo) return <PlayerAvatar player={player} />
  const label = `Photo de profil de ${player.name}`
  const preparing = player.hasPhotoPreview && detail === undefined

  async function loadDetail() {
    if (!player.hasPhotoPreview || detail || loading.current) return
    loading.current = true
    try {
      setDetail(await loadAvatarPreview(player.id))
    } catch {
      setDetail(null)
    } finally {
      loading.current = false
    }
  }

  function closePhoto() {
    setExpanded(false)
    trigger.current?.focus({ preventScroll: true })
  }

  return <div className="room-photo-wrap">
    <button className="room-photo-trigger" ref={trigger} type="button" aria-label={`Agrandir la photo de ${player.name}`} aria-haspopup="dialog" onPointerEnter={(event) => { if (event.pointerType === 'mouse') loadDetail() }} onClick={() => { loadDetail(); setExpanded(true) }}>
      <PlayerAvatar player={{ ...player, photo: detail ?? photo }} />
      <span className="room-photo-zoom"><Maximize2 size={12} aria-hidden="true" /></span>
    </button>
    {!expanded && <div className="room-photo-preview" aria-hidden="true">{preparing
      ? <div className="room-photo-loading">Chargement…</div>
      : <img src={detail ?? photo} alt="" />}</div>}
    {expanded && <Modal title={label} className="image-modal room-photo-modal" close={closePhoto}>
      {preparing ? <div className="room-photo-loading" role="status">Chargement de la photo…</div> : <img src={detail ?? photo} alt={label} />}
    </Modal>}
  </div>
}

function RoomPlayers({ state, action, reconnecting, loadAvatarPreview }) {
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const canRename = !state.local && state.phase === 'lobby' && state.selfId === state.hostId

  async function rename(event, playerId) {
    event.preventDefault()
    if (reconnecting || saving || !draft.trim()) return
    setSaving(true)
    try {
      if (await action({ type: 'rename-player', playerId, name: draft })) setEditing(null)
    } finally {
      setSaving(false)
    }
  }

  return <>
    <div className="player-heading"><h2 className="display">Joueurs</h2><span><Users size={16} /> {state.players.length}{!state.local && ` / ${state.arcade ? arcadeLimit : 24}`}</span></div>
    <ul className="player-list room-player-list">{state.players.map((player) => <li key={player.id}>
      <LobbyAvatar player={player} arcade={state.arcade} loadAvatarPreview={loadAvatarPreview} />
      {canRename && editing === player.id ? <form className="room-rename" onSubmit={(event) => rename(event, player.id)}>
        <input aria-label={`Nouveau pseudo de ${player.name}`} value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus maxLength={20} required />
        <button type="submit" className="room-rename-button" aria-label="Enregistrer le pseudo" title="Enregistrer" disabled={saving || reconnecting || !draft.trim()}><Check size={16} aria-hidden="true" /></button>
        <button type="button" className="room-rename-button" aria-label="Annuler" title="Annuler" disabled={saving} onClick={() => setEditing(null)}><X size={16} aria-hidden="true" /></button>
      </form> : <>
        <strong><PlayerName player={player} plain />{player.id === state.selfId && <small> (toi)</small>}</strong>
        {player.id === state.hostId && <span className="host-tag"><Crown size={14} /> Hôte</span>}
        {player.bot && <span className="host-tag bot-tag">Bot</span>}
        {canRename && !player.bot && <button type="button" className="room-rename-button" aria-label={`Renommer ${player.name}`} title="Renommer" disabled={saving || reconnecting} onClick={() => { setEditing(player.id); setDraft(player.name) }}><Pencil size={15} aria-hidden="true" /></button>}
        {canRename && !player.bot && player.id !== state.selfId && <button type="button" className="room-rename-button kick-button" aria-label={`Exclure ${player.name}`} title="Exclure" disabled={saving || reconnecting} onClick={() => action({ type: 'kick', playerId: player.id })}><X size={15} aria-hidden="true" /></button>}
      </>}
    </li>)}</ul>
  </>
}

function Lobby({ state, game, onChangeGame, lastGame, onOpenLastGame }) {
  const { action, error } = game
  const host = state.selfId === state.hostId
  const hasDedicatedIntro = Boolean(state.arcade || state.personality || state.rents || state.geo || state.bac || state.bomb || state.fill || state.lyrics || state.hangman)
  return <main className="page-width-wide game-page">
    <div className="game-heading"><h1 className="display">{state.local ? 'Partie solo' : 'Salon d’attente'}</h1></div>
    <div className="lobby-dashboard">
      <div className="lobby-social">
      <section className="panel lobby-players">
        {state.local ? <div className="lobby-code local-code"><Gamepad2 size={32}/><div><strong className="display">{state.personality ? 'Questionnaire en solo' : 'Solo contre les bots'}</strong>{!state.personality && <p>Pixel, Mochi et Glitch jouent avec toi.</p>}</div></div> :
          <RoomInvite code={state.code} />}
        <RoomPlayers state={state} action={action} reconnecting={game.reconnecting} loadAvatarPreview={game.loadAvatarPreview} />
        {!state.local && host && <label className="open-room-toggle">
          <input type="checkbox" checked={state.open !== false} disabled={game.reconnecting} onChange={(event) => action({ type: 'set-open', open: event.target.checked })} />
          <span><strong>Salon ouvert</strong><small>{state.open !== false ? 'Visible dans « Salons ouverts », tout le monde peut rejoindre.' : 'Privé : on ne peut rejoindre qu’avec le code.'}</small></span>
        </label>}
        <ErrorText>{error}</ErrorText>
        {state.local ? <button className="button primary w-full justify-center mt-5" onClick={() => action({ type: 'start' })}><Play size={19} fill="currentColor" /> {state.personality ? 'Lancer le questionnaire' : state.rents ? (state.rents.market?.id === 'items' ? 'Lancer Le Juste Prix' : 'Lancer Devine le Loyer') : state.geo ? 'Lancer Où suis-je ?' : state.bac ? 'Lancer le Petit Bac' : state.bomb ? 'Lancer La Bombe' : state.fill ? 'Lancer Complète la Phrase' : state.hangman ? 'Lancer Le Pendu' : 'Lancer la partie'}</button>
          : <>
              <ReadyControl key={state.ready?.key} ready={state.ready} action={action} reconnecting={game.reconnecting} note={state.players.length < 2 ? 'Il faut au moins 2 joueurs' : 'Départ dès que tout le monde est prêt'} />
              {host && (state.arcade || state.personality || state.rents || state.geo || state.bac || state.bomb || state.fill || state.lyrics || state.hangman) && <button className="button secondary w-full justify-center mt-3" type="button" onClick={onChangeGame}><Shuffle size={15} /> Changer de jeu</button>}
            </>}
        {lastGame?.state && (
          <button className="button secondary w-full justify-center mt-3" type="button" onClick={onOpenLastGame}>
            <Trophy size={15} /> Dernière partie{lastGame.modeTitle ? ` · ${lastGame.modeTitle}` : ''}
          </button>
        )}
      </section>
      {!state.local && <LobbyChat key={state.code} selfId={state.selfId} players={state.players} messages={game.chat} send={game.sendChat} reconnecting={game.reconnecting} />}
      </div>
      <div className="lobby-side">
        {!hasDedicatedIntro && <ModeRules state={state} />}
        {state.arcade ? <ArcadeIntro /> : state.personality ? <PersonalityIntro testId={state.personality.testId} /> : state.rents ? <RentGuessIntro state={state} /> : state.geo ? <GeoGuessIntro state={state} /> : state.bac ? <BacIntro state={state} /> : state.bomb ? <BombIntro state={state} /> : state.fill ? <FillIntro state={state} /> : state.lyrics ? <LyricsIntro state={state} /> : state.hangman ? <HangmanIntro state={state} /> : <Settings state={state} action={action} host={host} onChangeGame={onChangeGame} />}
      </div>
    </div>
  </main>
}

function VoteBars({ percentages, choices, correct }) {
  return <div className={'vote-bars' + (choices ? ' vote-details' : '')}>
    {percentages.map((percent, index) => <div key={index} data-correct={index === correct}><span>{choices?.length === 2 ? choices[index] : letters[index] + (choices ? ' · ' + choices[index] : '')}</span><span className="vote-track"><i style={{ width: percent + '%' }} /></span><strong>{percent} %</strong></div>)}
  </div>
}

function localMediaPaths(file) {
  if (!file) return []
  const served = file.startsWith('quiz-assets/') ? file : 'media/' + file
  if (location.protocol === 'file:') return [assetUrl(served), assetUrl('public/' + served)]
  // Les versions allégées sont prioritaires ; si elles n'existent pas encore,
  // le navigateur bascule sur l'original via onError.
  if (served.startsWith('media/')) {
    return [assetUrl('media-optimized/' + served.slice('media/'.length)), assetUrl(served)]
  }
  if (served.startsWith('quiz-assets/')) {
    // Les portraits de la catégorie X sont rangés sous public/media : on tente
    // la version optimisée puis l’original avant l’ancien chemin public/quiz-assets.
    return [assetUrl('media-optimized/' + served), assetUrl('media/' + served), assetUrl(served)]
  }
  return [assetUrl(served)]
}

function ImageReference({ image, multiple, reveal }) {
  const [attempt, setAttempt] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const zoomButton = useRef(null)
  const localPaths = localMediaPaths(image.file)
  const fallbacks = localMediaPaths(image.fallbackFile)
  const src = [...localPaths, image.url, ...fallbacks].filter(Boolean)[attempt]
  const illustration = fallbacks.includes(src)
  const alt = illustration ? image.fallbackAlt ?? image.alt : image.alt
  function closeImage() {
    setExpanded(false)
    zoomButton.current?.focus({ preventScroll: true })
  }
  return <figure className="image-reference">
    {src
      ? reveal
        ? <button ref={zoomButton} type="button" className="image-zoom" aria-haspopup="dialog" aria-label={alt ? `Agrandir l’image. ${alt}` : 'Agrandir l’image'} onClick={() => setExpanded(true)}>
            <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setAttempt((value) => value + 1)} referrerPolicy="no-referrer" />
            <span className="image-zoom-icon" aria-hidden="true"><Maximize2 size={17} /></span>
          </button>
        : <img className="question-image-full" src={src} alt={alt} loading="lazy" decoding="async" onError={() => setAttempt((value) => value + 1)} referrerPolicy="no-referrer" />
      : <div className="media-unavailable">Image indisponible dans cet aperçu.</div>}
    {expanded && src && <Modal title="Image agrandie" className="image-modal" close={closeImage}>
      <img src={src} alt={alt} referrerPolicy="no-referrer" />
    </Modal>}
    {illustration ? <figcaption>Illustration du quiz</figcaption> : reveal && (image.source || image.credit || image.license) && <figcaption>
      {image.source && <a href={image.source} target="_blank" rel="noreferrer">{multiple ? image.credit || 'Image originale' : 'Image originale'} <ArrowUpRight size={13} /></a>}
      {!image.source && image.credit && <span>{image.credit}</span>}
      {image.license && <a href={image.license} target="_blank" rel="noreferrer">{!multiple && image.credit ? image.credit : 'Licence'}</a>}
      {image.source && !image.license && !multiple && image.credit && <span>{image.credit}</span>}
    </figcaption>}
  </figure>
}

function QuestionImages({ media, reveal }) {
  const images = media.items ?? [media]
  return <div className={'question-media question-image' + (images.length > 1 ? ' media-gallery' : '')} aria-label={images.length > 1 ? 'Galerie de ' + images.length + ' images' : 'Image de la question'}>
    {images.map((image) => <ImageReference key={image.file ?? image.url} image={image} multiple={images.length > 1} reveal={reveal} />)}
  </div>
}

function LocalMedia({ media, reveal }) {
  const [attempt, setAttempt] = useState(0)
  const sources = [...localMediaPaths(media.file), media.url].filter(Boolean)
  const src = sources[attempt]
  const audio = media.type === 'audio'
  const handleError = () => setAttempt((value) => value + 1)
  const label = reveal ? media.caption : audio ? 'Indice sonore' : 'Extrait vidéo'
  if (!src && media.preview) return <QuestionImages media={media.preview} reveal={reveal} />
  return <figure className={'question-media ' + (audio ? 'audio-clip' : 'visual-clip')}>
    {!src ? <div className="media-unavailable">{audio ? 'Indice sonore indisponible.' : 'Vidéo indisponible.'}</div>
      : audio ? <audio key={src} controls preload="metadata" aria-label={label} src={src} onError={handleError} />
      : <video key={src} controls autoPlay={!reveal} muted={!reveal} playsInline preload={reveal ? 'none' : 'auto'} aria-label={label} poster={media.poster ?? localMediaPaths(media.preview?.file)[0]} src={src} onError={handleError} />}
    {audio && media.description && <figcaption><details><summary>Indice écrit</summary>{media.description}</details></figcaption>}
    {reveal && (media.credit || media.source) && <figcaption>
      {media.credit && <span>{media.credit}</span>}
      {media.source && <a href={media.source} target="_blank" rel="noreferrer">{media.caption} <ArrowUpRight size={13} /></a>}
      {media.license && <a href={media.license} target="_blank" rel="noreferrer">Licence</a>}
    </figcaption>}
  </figure>
}

// Affiche l'image liée à la source d'une question quand aucun média n'est défini :
// URL directe d'image, page Wikimedia Commons (résolue via l'API Commons) ou page
// quelconque (résolue via /api/og-image). En cas d'échec, le cadre disparaît.
const directImagePattern = /^https?:\/\/[^\s]+\.(?:jpe?g|png|webp|gif)(?:[?#][^\s]*)?$/i
const sourceImageCache = new Map()

// ---------- Mode Pixel : dépixélisation progressive ----------
function PixelImage({ media, ratio }) {
  const rawSrc = pixelImageSource(media)
  // Une ligne Pixel peut pointer vers une URL ou un fichier local /media-…
  const src = rawSrc ? assetUrl(rawSrc) : rawSrc
  const canvasRef = useRef(null)
  const loadedRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setReady(false)
    setFailed(false)
    loadedRef.current = null
    if (!src) {
      setFailed(true)
      return undefined
    }
    const target = new window.Image()
    // Les images distantes sont chargées en CORS pour un canvas non « tainté ».
    if (/^https?:\/\//i.test(src)) target.crossOrigin = 'anonymous'
    target.onload = () => { loadedRef.current = target; setReady(true) }
    target.onerror = () => setFailed(true)
    target.src = src
    return () => { target.onload = null; target.onerror = null }
  }, [src])
  useEffect(() => {
    if (ready) drawPixelFrame(canvasRef.current, loadedRef.current, ratio)
  }, [ready, ratio, src])
  if (failed) {
    return <div className="pixel-frame pixel-unavailable" role="status">
      Image indisponible — passe à la question suivante.
    </div>
  }
  return <div className="pixel-frame">
    <canvas ref={canvasRef} className="pixel-canvas" aria-label="Image à deviner, de plus en plus nette" />
    {!ready && <span className="pixel-loading" aria-hidden="true">Chargement de l’image…</span>}
  </div>
}

// ---------- L'Intrus : éléments en cartes, avec photos alignées ----------
function IntrusImage({ image }) {
  const [hidden, setHidden] = useState(false)
  const entry = imageCatalog[image]
  const item = entry?.items?.[0] ?? entry
  const src = item?.file ? (localMediaPaths(item.file)[0] ?? item.url) : item?.url
  useEffect(() => setHidden(false), [image])
  if (!src || hidden) return null
  return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setHidden(true)} />
}

function IntrusChoices({ question, personal, locked, reconnecting, play, guessing }) {
  const images = question.images
  return <div className={'answer-grid intrus-grid' + (images ? ' has-images' : '')}>
    {question.choices.map((choice, index) => <button
      className="answer intrus-answer"
      key={index}
      disabled={locked || reconnecting || personal.eliminated.includes(index) || personal.choices.includes(index)}
      data-selected={personal.choices.includes(index)}
      data-eliminated={personal.eliminated.includes(index)}
      onClick={() => play({ type: 'answer', choice: index, guessed: guessing })}
    >
      {images?.[index] && <IntrusImage image={images[index]} />}
      <strong>{choice}</strong>
      {personal.choices.includes(index) && <Check size={20} aria-hidden="true" />}
    </button>)}
  </div>
}

function useSourceImage(source) {
  const [state, setState] = useState(() => sourceImageCache.get(source) ?? { status: 'loading' })
  useEffect(() => {
    if (!source) return undefined
    const cached = sourceImageCache.get(source)
    if (cached) {
      setState(cached)
      return undefined
    }
    let cancelled = false
    const resolve = async () => {
      const finish = (next) => {
        sourceImageCache.set(source, next)
        if (!cancelled) setState(next)
      }
      try {
        if (directImagePattern.test(source)) {
          finish({ status: 'ready', url: source })
          return
        }
        const commons = /^https?:\/\/(?:commons|upload)\.wikimedia\.org\/wiki\/File:(.+)$/i.exec(source)
        if (commons) {
          const title = 'File:' + decodeURIComponent(commons[1].split('#')[0])
          const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url&titles=' + encodeURIComponent(title)
          const data = await fetch(api, { signal: AbortSignal.timeout(6000) }).then((response) => response.json())
          const page = Object.values(data?.query?.pages ?? {})[0]
          const url = page?.imageinfo?.[0]?.thumburl ?? page?.imageinfo?.[0]?.url
          if (url) {
            finish({ status: 'ready', url })
            return
          }
        }
        const preview = await fetch(apiUrl('/api/og-image?url=' + encodeURIComponent(source)), { signal: AbortSignal.timeout(8000) })
          .then((response) => response.json())
          .catch(() => ({ ok: false }))
        if (preview?.ok && typeof preview.image === 'string' && directImagePattern.test(preview.image)) {
          finish({ status: 'ready', url: preview.image })
          return
        }
        finish({ status: 'failed' })
      } catch {
        finish({ status: 'failed' })
      }
    }
    resolve()
    return () => { cancelled = true }
  }, [source])
  return state
}

function SourceLinkImage({ source, prompt }) {
  const [hidden, setHidden] = useState(false)
  const resolution = useSourceImage(source)
  if (!source || hidden || resolution.status === 'failed') return null
  if (resolution.status !== 'ready') return <div className="question-media source-link-image is-loading" aria-hidden="true" />
  return <figure className="question-media question-image source-link-image">
    <img src={resolution.url} alt={prompt} loading="lazy" referrerPolicy="no-referrer" onError={() => setHidden(true)} />
    <figcaption className="media-source">
      <a href={source} target="_blank" rel="noreferrer">Source / Crédit <ArrowUpRight size={12} /></a>
    </figcaption>
  </figure>
}

function QuestionMedia({ media, reveal = false }) {
  const [playback, setPlayback] = useState(reveal ? null : 'auto')
  if (media.type === 'image') return <QuestionImages media={media} reveal={reveal} />
  if (media.url || media.file) return <LocalMedia media={media} reveal={reveal} />
  const params = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0' })
  if (playback === 'auto') params.set('mute', '1')
  if (media.segment) {
    params.set('start', media.segment[0])
    params.set('end', media.segment[1])
  }
  return <div className="video-clue">
    <div className="question-media question-video">
      {playback
        ? <>
            <iframe src={'https://www.youtube-nocookie.com/embed/' + media.id + '?' + params} title={reveal ? media.caption : 'Extrait vidéo'} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            <div className="video-actions"><button type="button" className="button secondary small" onClick={() => setPlayback(null)}>Masquer la vidéo</button>{playback === 'auto' && <span>Active le son dans le lecteur.</span>}</div>
          </>
        : <button type="button" className="media-preview" onClick={() => setPlayback('manual')}><Play size={19} fill="currentColor" /> <span>{reveal ? media.caption : 'Lire l’extrait vidéo'}</span></button>}
      {reveal && <a className="video-source" href={media.source} target="_blank" rel="noreferrer">Ouvrir sur YouTube <ArrowUpRight size={13} /></a>}
    </div>
    {!playback && media.preview && <QuestionImages media={media.preview} reveal={reveal} />}
  </div>
}

function RevealMedia({ media, followUp }) {
  const [showFollowUp, setShowFollowUp] = useState(false)
  if (!media && !followUp) return null
  const selected = showFollowUp ? followUp : media ?? followUp
  return <>
    {media && followUp && <button className="button secondary small reveal-media-switch" type="button" onClick={() => setShowFollowUp(!showFollowUp)}>
      {showFollowUp ? <Image size={16} /> : <Play size={16} />}{showFollowUp ? 'Revoir l’indice' : 'Voir la vidéo liée'}
    </button>}
    <QuestionMedia key={showFollowUp ? 'follow-up' : 'clue'} media={selected} reveal />
  </>
}

function useClock(personal, clockOffset) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    setNow(Date.now())
    const interval = setInterval(() => setNow(Date.now()), 80)
    return () => clearInterval(interval)
  }, [personal.start])
  const remaining = Math.max(0, personal.deadline - now - clockOffset.current)
  return { seconds: Math.ceil(remaining / 1000), ratio: Math.min(1, remaining / (personal.deadline - personal.start)) }
}

function TypedAnswer({ play, locked, reconnecting, guessed, inputRef }) {
  const [text, setText] = useState('')
  function submit(event) {
    event.preventDefault()
    const value = text.trim()
    if (!value || locked || reconnecting) return
    play({ type: 'answer-text', text: value, guessed })
    setText('')
  }
  return <form className="typed-answer" onSubmit={submit}>
    <label className="field-label" htmlFor="typed-answer-input">Écris ta réponse</label>
    <div className="typed-answer-row">
      <input id="typed-answer-input" ref={inputRef} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" maxLength={120} placeholder="Écris la réponse ici…" value={text} disabled={locked || reconnecting} onChange={(event) => setText(event.target.value)} />
      <button className="button primary" type="submit" disabled={locked || reconnecting || !text.trim()}><Check size={18} /> Valider</button>
    </div>
    <p className="typed-hint">Les fautes de frappe et les accents sont tolérés.</p>
  </form>
}

function LogoClue({ url, questionId, hardcore = true }) {
  const [expanded, setExpanded] = useState(false)
  // Zoom uniforme ; en mode Hardcore, au moins 3 fines bandes orientées différemment, identiques pour tout le salon.
  const seed = String(questionId ?? '').split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const presets = [
    ['thin-h-top', 'thin-v-left', 'thin-d-left'],
    ['thin-h-bot', 'thin-v-right', 'thin-d-right'],
    ['thin-h-top', 'thin-h-bot', 'thin-v-left', 'thin-d-right'],
    ['thin-v-left', 'thin-v-right', 'thin-h-top', 'thin-d-left'],
    ['thin-h-top', 'thin-v-right', 'thin-d-left', 'thin-d-right'],
    ['thin-h-bot', 'thin-v-left', 'thin-d-left', 'thin-d-right'],
  ]
  const bands = hardcore ? presets[seed % presets.length] : []
  const stage = (
    <div className="logo-stage-box">
      <img src={url} alt="Logo à deviner" style={{ transformOrigin: 'center center', transform: hardcore ? 'scale(1.25)' : 'scale(1)' }} />
      {bands.map((variant) => <span key={variant} className={`logo-erase-band is-${variant}`} aria-hidden="true" />)}
    </div>
  )
  return (
    <>
      <div className="quiz-clue quiz-clue-logo is-masked">
        {stage}
        <button type="button" className="logo-expand-btn" onClick={() => setExpanded(true)} title="Agrandir le logo" aria-label="Agrandir le logo">
          <Maximize2 size={15} /> Plein écran
        </button>
      </div>
      {expanded && (
        <div className="logo-fullscreen-modal" role="dialog" aria-modal="true" aria-label="Logo agrandi" onClick={() => setExpanded(false)}>
          <div className="logo-fullscreen-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="logo-fullscreen-close" onClick={() => setExpanded(false)} aria-label="Fermer"><X size={20} /></button>
            {stage}
          </div>
        </div>
      )}
    </>
  )
}

function Question({ state, action, clockOffset, error, reconnecting, speech, onReport, seenQuestions, markQuestionSeen, blindAudio }) {
  const { question, personal, settings } = state
  const isBinary = question.choices.length === 2
  // Mode Pixel : pas d'énoncé, seule l'image qui se dépixélise compte.
  const pixelQuestion = question.pixel === true
  const logoQuestion = question.logo === true || question.category === 'logos'
  // Une image seule devient le fond de la question (les galeries gardent leur grille).
  const imageBackdrop = !pixelQuestion && !logoQuestion && question.media?.type === 'image' && !(question.media.items?.length > 1)
  const heading = useRef(null)
  const category = homeThemes.find(({ id }) => id === (question.screen ?? question.category)) ?? blindGenres.find(({ id }) => id === question.category)
  const countryName = question.country ? adultCountries.find(({ id }) => id === question.country)?.name : null
  const { seconds, ratio } = useClock(personal, clockOffset)
  const locked = personal.locked || !seconds
  const choicesHidden = settings.typedAnswer
  const typedInputRef = useRef(null)
  const activeJokers = jokers.filter(({ id }) => settings.jokers[id])
  const [guessing, setGuessing] = useState(false)
  const play = (input) => action({ ...input, round: state.index })
  const cardRef = useRef(null)
  const dockRef = useRef(null)
  useEffect(() => { (choicesHidden ? typedInputRef.current : heading.current)?.focus({ preventScroll: true }) }, [state.index])

  // Aligne la barre de réponses fixe sur la carte et réserve sa hauteur dans la page.
  useEffect(() => {
    const card = cardRef.current
    const dock = dockRef.current
    const root = document.documentElement
    if (!card || !dock) return
    const sync = () => {
      const rect = card.getBoundingClientRect()
      root.style.setProperty('--quiz-card-left', Math.round(rect.left) + 'px')
      root.style.setProperty('--quiz-card-width', Math.round(rect.width) + 'px')
      root.style.setProperty('--quiz-dock-h', dock.offsetHeight + 'px')
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(card)
    observer.observe(dock)
    window.addEventListener('resize', sync)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', sync)
      root.style.removeProperty('--quiz-card-left')
      root.style.removeProperty('--quiz-card-width')
      root.style.removeProperty('--quiz-dock-h')
    }
  }, [])

  const answeredSet = new Set(state.answeredIds ?? [])
  if (personal.locked && (personal.choices?.length || personal.typed || typeof personal.text === 'string') && state.selfId) {
    answeredSet.add(state.selfId)
  }
  const liveRanking = (state.ranking?.length ? state.ranking : state.players.map((player, index) => ({
    ...player,
    score: 0,
    place: index + 1,
  }))).map((player, index) => ({
    ...player,
    place: player.place ?? index + 1,
    answered: answeredSet.has(player.id),
  }))

  // Avec une image en fond, la question descend juste au-dessus des réponses.
  const questionHeading = <div className="quiz-card-heading">
    <h1 id="round-question" ref={heading} tabIndex={-1}>{question.prompt}</h1>
    {speech.supported && <button className="button secondary small quiz-read" type="button" aria-label={speech.playing === 'question' ? 'Arrêter la lecture' : 'Lire la question'} title={speech.playing === 'question' ? 'Arrêter la lecture' : 'Lire la question'} onClick={speech.playing === 'question' ? () => speech.stop('question') : speech.read}>
      {speech.playing === 'question' ? <Square size={15} /> : <Volume2 size={17} />}
    </button>}
  </div>

  const seenPill = <SeenPill id={question?.id} seenQuestions={seenQuestions} markQuestionSeen={markQuestionSeen} />

  return <main className={'page-width-wide game-page question-page' + (pixelQuestion ? ' is-pixel-question' : '')}>
    <div className="quiz-round-grid" data-jokers={activeJokers.length > 0}>
      {activeJokers.length > 0 && <div className="quiz-jokers-col">
        <aside className="panel quiz-jokers" aria-label="Tes jokers">
          <div className="quiz-jokers-head">
            <h2><Zap size={16} aria-hidden="true" /> Jokers</h2>
            <span className="quiz-jokers-badge">Disponibles</span>
          </div>
          <div className="quiz-joker-list">{activeJokers.map(({ id, name, description }) => {
            const Icon = jokerIcons[id]
            const available = choicesHidden ? id === 'time' : jokerFitsQuestion(id, question.choices.length)
            const count = state.stock[id] ?? 0
            const usedHere = Boolean(personal.used[id])
            const isDisabled = !available || locked || reconnecting || !count || usedHere
            const tip = choicesHidden && id !== 'time' ? 'Indisponible en mode Réponse libre' : available ? description : 'Indisponible sur les Vrai/Faux'
            const subLabel = !available ? 'Indisponible' : usedHere ? 'Utilisé' : count > 0 ? 'Disponible' : 'Épuisé'
            return <button className="quiz-joker" type="button" key={id} disabled={isDisabled} title={tip} onClick={() => play({ type: 'joker', joker: id })}>
              <span className="quiz-joker-icon"><Icon size={17} aria-hidden="true" /></span>
              <span className="quiz-joker-copy">
                <strong>{name}</strong>
                <small>{subLabel}</small>
              </span>
              <span className="quiz-joker-count">[{count}]</span>
            </button>
          })}</div>
          {isBinary && !choicesHidden && (settings.jokers.half > 0 || settings.jokers.double > 0) && <p className="field-note">50/50 et Double chance sont réservés aux QCM.</p>}
          {choicesHidden && (settings.jokers.half > 0 || settings.jokers.poll > 0 || settings.jokers.double > 0) && <p className="field-note">En mode Réponse libre, seul le joker +10 secondes est disponible.</p>}
        </aside>
        <div className="quiz-side-pills">
          {seenPill}
          {onReport && <ReportButton question={question} onOpen={onReport} />}
        </div>
      </div>}

      <section className="panel quiz-question-card" aria-labelledby="round-question" ref={cardRef}>
        <div className="quiz-card-meta">
          <div className="quiz-card-tags">
            <span className="quiz-round-number">Question {state.index + 1} / {settings.total}</span>
            <span className="category-tag"><CategoryIcon category={category} size={14} /> {category.name}{countryName && ' · ' + countryName}{isBinary && ' · Vrai/Faux'}</span>
            {activeJokers.length === 0 && seenPill}
            {activeJokers.length === 0 && onReport && <ReportButton question={question} onOpen={onReport} />}
          </div>
          <div className="clock" role="timer" aria-label={seconds + ' secondes restantes'}>
            <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" className="clock-track"/><circle cx="40" cy="40" r="34" className={seconds <= 5 ? 'clock-fill urgent' : 'clock-fill'} pathLength="100" strokeDasharray={ratio * 100 + ' 100'} /></svg>
            <span aria-hidden="true">{seconds}<small>sec</small></span>
          </div>
        </div>

        <div className={'quiz-question-stage' + (imageBackdrop ? ' has-image' : '') + (pixelQuestion ? ' has-pixel' : '') + (logoQuestion ? ' has-logo' : '')}>
          {!question.media && question.source && <div className="quiz-clue quiz-clue-source"><SourceLinkImage source={question.source} prompt={question.prompt} /></div>}
          {!imageBackdrop && !pixelQuestion && !logoQuestion && questionHeading}
          {speech.error && <p className="field-note" role="status">{speech.error}</p>}
          {question.media?.type === 'blind-audio'
            ? <div className="quiz-clue"><BlindPlayer audio={blindAudio} clip={settings.blindClip} clipSeconds={settings.blindClipSeconds} /></div>
            : question.pixel && question.media
              ? <div className="quiz-clue quiz-clue-pixel"><PixelImage key={question.id} media={question.media} ratio={ratio} /></div>
              : logoQuestion && question.media
                ? <LogoClue key={question.id} url={question.media.url} questionId={question.id} hardcore={settings.logosHardcore !== false} />
                : question.media && <div className="quiz-clue"><QuestionMedia key={question.id} media={question.media} /></div>}
          {personal.poll && <div className="poll-panel"><h2 className="field-label">{personal.poll.simulated ? 'Sondage simulé' : 'Votes des autres joueurs'}</h2><VoteBars percentages={personal.poll.percentages} choices={isBinary ? question.choices : undefined} /></div>}
        </div>

        <div className="quiz-answer-dock" ref={dockRef}>
          {imageBackdrop && questionHeading}
          <ErrorText>{error}</ErrorText>
          <div className="quiz-answers-head">
            <span className="question-theme-pill"><CategoryIcon category={category} size={13} /> {category.name}</span>
          </div>
          {choicesHidden
            ? (isBinary
                ? <div className="answer-grid binary-answers">
                    {question.choices.map((choice, index) => <button className="answer" key={index} disabled={locked || reconnecting} onClick={() => play({ type: 'answer-text', text: choice, guessed: guessing })}>
                      <span aria-hidden>{index === 0 ? <Check size={19} /> : <X size={19} />}</span><strong>{choice}</strong>
                    </button>)}
                  </div>
                : <TypedAnswer play={play} locked={locked} reconnecting={reconnecting} guessed={guessing} inputRef={typedInputRef} />)
            : question.intrus
              ? <IntrusChoices question={question} personal={personal} locked={locked} reconnecting={reconnecting} play={play} guessing={guessing} />
              : <div className={isBinary ? 'answer-grid binary-answers' : 'answer-grid'}>
                {question.choices.map((choice, index) => <button className="answer" key={index} disabled={locked || reconnecting || personal.eliminated.includes(index) || personal.choices.includes(index)} data-selected={personal.choices.includes(index)} data-eliminated={personal.eliminated.includes(index)} onClick={() => play({ type: 'answer', choice: index, guessed: guessing })}>
                  <span aria-hidden={isBinary || undefined}>{isBinary ? (index === 0 ? <Check size={19} /> : <X size={19} />) : letters[index]}</span><strong>{choice}</strong>{personal.choices.includes(index) && <Check size={20} aria-hidden="true" />}
                </button>)}
              </div>}

          <div className="quiz-card-footer">
            <div className="question-status" role="status">
              <span>{locked ? (personal.choices.length || personal.typed ? 'Réponse enregistrée' : 'Temps écoulé') : personal.used.double ? (personal.choices.length ? 'Tente une deuxième réponse' : 'Double chance activée') : choicesHidden ? 'Écris ta réponse' : 'Choisis une réponse'}</span>
              <span className="quiz-dot" aria-hidden="true">·</span>
              <span><b>{state.answered} / {state.players.length}</b> joueur{state.players.length > 1 ? 's' : ''} ont répondu</span>
            </div>
            <div className="quiz-footer-right">
              <button type="button" className={'chance-toggle' + (guessing ? ' active' : '')} aria-pressed={guessing} disabled={locked || reconnecting} onClick={() => setGuessing(!guessing)} title="Clique si tu réponds au hasard">
                <span aria-hidden="true">🎲</span> Chance
              </button>
              <div className="quiz-avatar-strip" aria-hidden="true">
                {liveRanking.slice(0, 6).map((player) => (
                  <span key={player.id} className={'quiz-avatar-dot' + (player.answered ? ' is-done' : '')}>
                    <PlayerAvatar player={player} />
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <aside className="quiz-side">
        <div className="panel quiz-rank" aria-labelledby="quiz-rank-title">
          <div className="quiz-rank-head">
            <h2 id="quiz-rank-title"><Trophy size={16} aria-hidden="true" /> Classement direct</h2>
          </div>
          <ol className="quiz-live-board">
            {liveRanking.map((player) => {
              const isSelf = player.id === state.selfId
              return <li key={player.id} className={(isSelf ? 'self' : '') + (player.answered ? ' is-done' : '')}>
                <span className={'quiz-live-rank' + (player.place <= 3 ? ` rank-${player.place}` : '')}>#{player.place}</span>
                <PlayerAvatar player={player} />
                <div className="quiz-live-meta">
                  <div className="quiz-live-top">
                    <strong><PlayerName player={player} plain /></strong>
                    {isSelf && <span className="quiz-you-pill">Vous</span>}
                  </div>
                  <span className="quiz-live-pts">{score.format(player.score)} pts</span>
                  <span className={'quiz-live-state' + (player.answered ? ' is-done' : '')}>
                    {player.answered ? '✓ Répondu' : 'En train de choisir…'}
                  </span>
                </div>
              </li>
            })}
          </ol>
        </div>
      </aside>
    </div>
  </main>
}

function Leaderboard({ ranking, self, showAvatar = true }) {
  return <ol className="leaderboard">{ranking.map((player) => <li key={player.id} className={player.id === self ? 'self' : ''}>
    <span className="rank-number">{player.place}</span>{showAvatar && <PlayerAvatar player={player} />}<strong><PlayerName player={player} plain />{player.id === self && <small> (toi)</small>}</strong>
    <span className={'movement ' + (player.movement > 0 ? 'up' : player.movement < 0 ? 'down' : '')} aria-label={player.movement ? (player.movement > 0 ? 'Monte de ' : 'Descend de ') + Math.abs(player.movement) + ' place(s)' : 'Pas de changement de place'}>{player.movement > 0 ? <ArrowUpRight size={15} /> : player.movement < 0 ? <ArrowDownRight size={15} /> : '–'}{player.movement ? Math.abs(player.movement) : ''}</span>
    <span className="rank-score">{score.format(player.score)} <small>pts</small></span>
  </li>)}</ol>
}

function ResponseChoices({ selected, question, answer }) {
  if (!selected?.length) return <span className="response-empty">Aucune réponse</span>
  return <ul className="response-choices">{selected.map((choice) => {
    const correct = choice === answer
    const Icon = correct ? Check : X
    return <li key={choice} data-correct={correct}><Icon size={16} aria-hidden="true" /><span className="sr-only">{correct ? 'Bonne réponse ' : 'Mauvaise réponse '}</span>{question.choices[choice]}</li>
  })}</ul>
}

function ResponseText({ text, correct }) {
  const Icon = correct ? Check : X
  return <ul className="response-choices"><li data-correct={correct}><Icon size={16} aria-hidden="true" /><span className="sr-only">{correct ? 'Bonne réponse ' : 'Mauvaise réponse '}</span>{text}</li></ul>
}

function HostVerdict({ correct, override, onToggle, disabled }) {
  const forced = override === true || override === false
  const label = forced ? (override ? 'Forcée juste' : 'Forcée fausse') : correct ? 'Juste (auto)' : 'Fausse (auto)'
  return <button type="button" className={'host-verdict' + (forced ? ' forced' : '') + (correct ? ' is-correct' : ' is-wrong')} onClick={onToggle} disabled={disabled} title="Corriger la réponse manuellement (l’hôte)">
    {(forced ? override : correct) ? <Check size={13} /> : <X size={13} />}
    <span>{label}</span>
  </button>
}

function ResponseScore({ breakdown, speedEnabled, showTotal = false }) {
  if (!breakdown) return null
  const { points, basePoints, speedPoints, streakPoints, typedPoints, responseTime } = breakdown
  if (responseTime === null && !points) return null
  return <p className="response-score">
    {showTotal && <b>{score.format(points)} pts</b>}
    {responseTime !== null && <span>{responseSeconds.format(responseTime / 1000)} s</span>}
    {basePoints > 0 && <span>{score.format(basePoints)} base</span>}
    {speedEnabled && basePoints > 0 && <span>+{score.format(speedPoints)} vitesse</span>}
    {streakPoints > 0 && <span>+{score.format(streakPoints)} série</span>}
    {typedPoints > 0 && <span>+{score.format(typedPoints)} sans QCM</span>}
  </p>
}

function GuessBadge({ guessed }) {
  return <span className={'confidence-badge ' + (guessed ? 'guess' : 'knew')}>{guessed ? '🎲 Chance' : '😎 Vraiment'}</span>
}

function Reveal({ state, action, clockOffset, reconnecting, error, onReport, blindAudio }) {
  const { result, question, personal } = state
  const last = state.index + 1 === state.settings.total
  const { seconds } = useClock({ start: result.nextAt - revealDuration, deadline: result.nextAt }, clockOffset)
  const correct = personal.correct
  const verdict = correct ? 'correct' : personal.choices.length || personal.text ? 'wrong' : 'timeout'
  const VerdictIcon = correct ? Check : verdict === 'wrong' ? X : Clock3
  const others = state.players.filter(({ id }) => id !== state.selfId)
  const isHost = !state.local && state.selfId === state.hostId
  const override = (playerId) => {
    const current = result.overrides[playerId]
    const auto = result.correct[playerId]
    action({ type: 'override', round: state.index, playerId, correct: current === true || current === false ? undefined : !auto })
  }
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [state.index])
  return <main className="page-width game-page reveal-page" data-verdict={verdict}>
    <header className="reveal-verdict">
      <span className="reveal-verdict-icon"><VerdictIcon size={34} aria-hidden="true" /></span>
      <div>
        <p>Question {state.index + 1} sur {state.settings.total}</p>
        <h1 className="display" ref={heading} tabIndex={-1}>{correct ? 'Bonne réponse !' : verdict === 'wrong' ? 'Mauvaise réponse' : 'Temps écoulé'}</h1>
      </div>
      <div className="reveal-points">
        <strong>{personal.points ? '+' : ''}{score.format(personal.points)} pts</strong>
      </div>
    </header>
    <div className="lobby-grid result-grid">
      <section className="panel result-panel">
        <div className="reveal-answer">
          <span className="good-icon"><Check size={24} aria-hidden="true" /></span>
          <div>
            <p className="field-label">La bonne réponse</p>
            <h2 className="display">{question.choices[result.answer]}</h2>
          </div>
        </div>
        <p className="result-question">{question.prompt}</p>
        {onReport && <ReportButton question={question} onOpen={onReport} />}

        <div className="reveal-you">
          <h3 className="field-label">{personal.choices.length > 1 ? 'Tes réponses' : 'Ta réponse'}</h3>
          {personal.text ? <ResponseText text={personal.text} correct={correct} /> : <ResponseChoices selected={personal.choices} question={question} answer={result.answer} />}
          <ResponseScore breakdown={result.scores?.[state.selfId]} speedEnabled={state.settings.speedBonus !== false} />
          {(personal.choices.length > 0 || personal.text) && <GuessBadge guessed={personal.guessed} />}
          {isHost && (personal.choices.length > 0 || personal.text) && <HostVerdict correct={result.correct[state.selfId]} override={result.overrides[state.selfId]} disabled={reconnecting} onToggle={() => override(state.selfId)} />}
        </div>

        <ErrorText>{error}</ErrorText>

        {question.media?.type === 'blind-audio' && (
          <BlindPlayer
            audio={blindAudio}
            reveal
            isHost={isHost}
            onHostControl={(cmd) => action({ type: 'blind-control', ...cmd })}
          />
        )}

        <div className="reveal-next">
          {state.local ? <button className="button primary w-full justify-center" onClick={() => action({ type: 'next', round: state.index })}>
            {last ? 'Voir le podium' : 'Question suivante'} <ChevronRight size={21} />
          </button> : <ReadyControl key={state.ready?.key} ready={state.ready} action={action} reconnecting={reconnecting} note={seconds > 0 ? `Encore ${seconds} s` : undefined} />}
        </div>

        {(question.explanation || question.media || question.source || result.voters > 0) && <details className="reveal-more">
          <summary>En savoir plus</summary>
          {question.explanation && <p className="answer-explanation">{question.explanation}</p>}
          {result.voters > 0 && <><h3 className="field-label">Répartition des votes · {result.voters}</h3><VoteBars percentages={result.percentages} choices={question.choices} correct={result.answer} /></>}
          {question.media && (question.media.type === 'blind-audio'
            ? <BlindReveal media={question.media} blind={question.blind} />
            : <RevealMedia key={question.id} media={question.media} followUp={question.followUp} />)}
          {question.pixel && question.media?.url && pixelImageCredit(question.media.url) && <a className="question-source" href={pixelImageCredit(question.media.url)} target="_blank" rel="noreferrer">Photo : Wikimedia Commons <ArrowUpRight size={13} /></a>}
          {!question.media && question.source && <div className="quiz-clue"><SourceLinkImage source={question.source} prompt={question.prompt} /></div>}
          {question.source && <a className="question-source" href={question.source} target="_blank" rel="noreferrer">Source de la réponse <ArrowUpRight size={13} /></a>}
        </details>}
      </section>
      <section className="panel ranking-panel">
        <div className="section-head"><h2 className="display">Classement</h2><Trophy size={23} /></div>
        <ol className="leaderboard reveal-board">
          {state.ranking.map((player) => {
            const typed = result.typed[player.id]
            const picks = result.responses[player.id] ?? []
            const answered = Boolean(typed) || picks.length > 0
            const ok = result.correct[player.id]
            const answer = typed ? typed.text : picks.length ? picks.map((index) => question.choices[index]).join(' · ') : 'Pas de réponse'
            return <li key={player.id} className={player.id === state.selfId ? 'self' : ''}>
              <span className="rank-number">{player.place}</span>
              <PlayerAvatar player={player} />
              <div className="reveal-board-main">
                <strong><PlayerName player={player} plain />{player.id === state.selfId && <small> (toi)</small>}{!player.bot && answered && <GuessBadge guessed={result.guessed[player.id]} />}</strong>
                <span className={'reveal-board-answer ' + (answered ? (ok ? 'ok' : 'no') : 'none')}>
                  {answered ? (ok ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />) : <Clock3 size={13} aria-hidden="true" />}
                  {answer}
                </span>
                {isHost && !player.bot && answered && <HostVerdict correct={result.correct[player.id]} override={result.overrides[player.id]} disabled={reconnecting} onToggle={() => override(player.id)} />}
              </div>
              <span className="rank-score">{score.format(player.score)} <small>pts</small></span>
            </li>
          })}
        </ol>
      </section>
    </div>
  </main>
}

function PerfectPopup({ players, onClose }) {
  useEffect(() => {
    function onKey(event) { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const single = players.length === 1
  return <div className="perfect-overlay" role="dialog" aria-modal="true" aria-label="Sans faute !">
    <div className="perfect-card">
      <div className="perfect-burst" aria-hidden="true">🎉</div>
      <h2 className="perfect-title">SANS FAUTE&nbsp;!</h2>
      <p className="perfect-wow" aria-hidden="true">W&nbsp;O&nbsp;A&nbsp;W</p>
      <ul className="perfect-names">
        {players.map((player) => <li key={player.id}><PlayerAvatar player={player} /><strong><PlayerName player={player} plain /></strong></li>)}
      </ul>
      <p className="perfect-copy">{single ? 'a répondu à tout juste !' : 'ont répondu à tout juste !'}</p>
      <button className="button primary" type="button" onClick={onClose}>Incroyable !</button>
    </div>
  </div>
}

function Final({ state, action, leave, error }) {
  const fastest = state.ranking.filter((player) => player.bestTime !== null).sort((a, b) => a.bestTime - b.bestTime)[0]
  const streak = [...state.ranking].sort((a, b) => b.bestStreak - a.bestStreak)[0]
  const self = state.ranking.find((player) => player.id === state.selfId)
  const nextHost = state.players.find((player) => player.id === state.hostId)
  const [celebration, setCelebration] = useState(Boolean(state.perfect?.length))
  return <main className="page-width game-page final-page">
    <div className="game-heading"><h1 className="display">Le podium</h1></div>
    <section className="panel podium-panel" aria-label="Podium final">
      <div className="podium">
        {state.ranking.slice(0, 3).map((player) => <div className={'podium-player place-' + player.place} key={player.id}><div className="podium-person">{player.place === 1 && <Crown size={24} />}<PlayerAvatar player={player} /><strong><PlayerName player={player} plain /></strong><small>{score.format(player.score)} pts</small></div><div className="podium-step display">{player.place}</div></div>)}
      </div>
    </section>
    <div className="final-stats">
      <div className="panel stat"><Clock3 size={24}/><span>Réponse la plus rapide<strong>{fastest ? <>{(fastest.bestTime / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s · <PlayerName player={fastest} plain /></> : 'Aucune bonne réponse'}</strong></span></div>
      <div className="panel stat"><Flame size={24}/><span>Meilleure série<strong>{streak.bestStreak ? <>{streak.bestStreak} · <PlayerName player={streak} plain /></> : '0 bonne réponse'}</strong></span></div>
      <div className="panel stat"><Trophy size={24}/><span>Ton résultat<strong>{self.correctCount} / {state.settings.total} bonnes réponses</strong></span></div>
    </div>
    <section className="panel ranking-panel"><div className="section-head"><h2 className="display">Classement final</h2><Trophy size={23} /></div><Leaderboard ranking={state.ranking} self={state.selfId} /></section>
    <ErrorText>{error}</ErrorText>
    <div className="flex flex-wrap justify-center gap-3 mt-6">{state.selfId === state.hostId && <button className="button primary" onClick={() => action({ type: 'rematch' })}><TimerReset size={20} /> Rejouer</button>}<button className="button secondary" onClick={leave}><ArrowLeft size={19} /> {!state.local && state.selfId === state.hostId ? 'Menu du groupe' : 'Accueil'}</button></div>
    {!state.local && !state.replay && nextHost && <p className="final-next-host">{state.selfId === state.hostId ? <>C’est ton tour&nbsp;: choisis le thème de la prochaine partie.</> : <>Prochaine partie&nbsp;: <strong><PlayerName player={nextHost} plain /></strong> choisit le thème.</>}</p>}
    {state.perfect?.length > 0 && celebration && <PerfectPopup players={state.perfect} onClose={() => setCelebration(false)} />}
  </main>
}

const noopAction = async () => false

function LastGameRecap({ lastGame, onClose, returnLabel }) {
  if (!lastGame?.state) return null
  const replayState = { ...lastGame.state, replay: true, hostId: '__replay__', perfect: [] }
  const finishedTime = lastGame.at
    ? new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(lastGame.at))
    : ''
  const phase = replayState.phase
  return (
    <div className="last-game-recap">
      <div className="page-width last-game-banner" role="region" aria-label="Récapitulatif de la dernière partie">
        <div className="last-game-banner-info">
          <span className="last-game-pill"><Trophy size={14} /> Dernière partie</span>
          <strong>{lastGame.modeTitle || 'Partie terminée'}</strong>
          {finishedTime && <small>Terminée à {finishedTime}</small>}
        </div>
        <button type="button" className="button primary small" onClick={onClose}>
          <ArrowLeft size={15} /> {returnLabel || 'Retour à l’accueil'}
        </button>
      </div>
      {phase === 'final' && <Final state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'personality-final' && <PersonalityResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'arcade-final' && <ArcadeResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'rents-final' && <RentGuessResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'bac-final' && <BacResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'bomb-final' && <BombResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'fill-final' && <FillResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'lyrics-final' && <LyricsResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'hangman-final' && <HangmanResults state={replayState} action={noopAction} leave={onClose} error="" />}
      {phase === 'geo-final' && <GeoGuessResults state={replayState} action={noopAction} leave={onClose} error="" />}
    </div>
  )
}

function App() {
  const account = useAccount()
  const settingsState = useSettings()
  const game = useGame(account.session?.token)
  const { state } = game
  const lastSfxPhase = useRef(null)
  useEffect(() => {
    setSfxEnabled(settingsState.settings?.sfx !== false)
  }, [settingsState.settings?.sfx])
  useEffect(() => installUiSfx(), [])
  useEffect(() => {
    const phase = state?.phase
    const prev = lastSfxPhase.current
    lastSfxPhase.current = phase
    if (!phase || phase === prev) return
    if (prev === 'lobby' && phase !== 'lobby') playStart()
    else if (phase === 'reveal') {
      if (state.personal?.correct === true) playCorrect()
      else if (state.personal?.correct === false) playWrong()
    } else if (['final', 'rents-final', 'geo-final', 'bac-final', 'bomb-final', 'fill-final', 'hangman-final', 'personality-final', 'arcade-final'].includes(phase)) {
      playWin()
    }
  }, [state?.phase, state?.personal?.correct])
  const [profile, setProfile] = useState(() => stored('qc-profile', stored('qc-profile', { name: '', avatar: avatars[0] }), 'localStorage'))
  const [photoBusy, setPhotoBusy] = useState(false)
  const [code, setCode] = useState(codeFromUrl)
  const [modal, setModal] = useState('')
  const profileReturn = useRef('')
  const [reportTarget, setReportTarget] = useState(null)
  const [leaderboardOpen, setLeaderboardOpen] = useState(false)
  const [groupPreview, setGroupPreview] = useState(false)
  const [donationAmount, setDonationAmount] = useState('5')
  const [donorLink, setDonorLink] = useState('')
  const [donationBusy, setDonationBusy] = useState(false)
  const [donationError, setDonationError] = useState('')
  const [donationThanks, setDonationThanks] = useState('')
  const [paypalStepOpen, setPaypalStepOpen] = useState(false)
  const [paypalEmailInput, setPaypalEmailInput] = useState('')
  const [paypalBusy, setPaypalBusy] = useState(false)
  const [paypalNotice, setPaypalNotice] = useState('')
  const [centimeNotice, setCentimeNotice] = useState('')
  useEffect(() => {
    if (account.session?.player?.email && !paypalEmailInput) {
      setPaypalEmailInput(account.session.player.email)
    }
  }, [account.session?.player?.email, paypalEmailInput])
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const donStatus = params.get('don')
    const sessionId = params.get('session_id')
    if (!donStatus) return
    params.delete('don')
    params.delete('session_id')
    const nextQuery = params.toString()
    const cleanUrl = window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash
    window.history.replaceState({}, '', cleanUrl)
    if (donStatus === 'merci') {
      setDonationThanks('💛 Merci infiniment pour ton don ! Ton soutien a bien été enregistré.')
      setModal('support')
      if (sessionId) {
        account.request('/api/stripe/confirm', {
          method: 'POST',
          body: JSON.stringify({ sessionId }),
        }).catch(() => {})
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const donateByCard = async () => {
    // Sur itch.io, le jeu tourne dans une iframe : Stripe refuse d’y être affiché.
    // On ouvre donc un onglet avant l’appel API pour ne pas perdre le clic utilisateur.
    const payTab = IS_ITCH ? window.open('about:blank', '_blank') : null
    if (IS_ITCH && !payTab) {
      setDonationError('Autorise les pop-ups pour payer par carte, ou utilise PayPal.')
      return
    }
    setDonationBusy(true)
    setDonationError('')
    try {
      const data = await account.request('/api/stripe/checkout', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(donationAmount),
          pseudo: profile.name,
          donorLink: Number(donationAmount) >= 10 ? donorLink.trim() : '',
        }),
      })
      if (payTab) {
        try { payTab.opener = null } catch { /* cross-origin */ }
        payTab.location.replace(data.url)
        setDonationBusy(false)
      } else {
        window.location.href = data.url
      }
    } catch (error) {
      if (payTab) payTab.close()
      setDonationError(error?.message || 'Paiement par carte indisponible pour l’instant.')
      setDonationBusy(false)
    }
  }
  const handlePaypalClick = () => {
    setPaypalStepOpen(true)
    setPaypalNotice('')
    const amt = Number(donationAmount) >= 1 ? Number(donationAmount) : 5
    account.request('/api/paypal/notify', {
      method: 'POST',
      body: JSON.stringify({
        amount: amt,
        pseudo: profile.name,
        paypalEmail: paypalEmailInput.trim() || account.session?.player?.email || '',
        donorLink: amt >= 10 ? donorLink.trim() : '',
        confirmed: false,
      }),
    }).catch(() => {})
  }
  const confirmPaypalDonation = async () => {
    setPaypalBusy(true)
    setDonationError('')
    try {
      const amt = Number(donationAmount) >= 1 ? Number(donationAmount) : 5
      await account.request('/api/paypal/notify', {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          pseudo: profile.name,
          paypalEmail: paypalEmailInput.trim() || account.session?.player?.email || '',
          donorLink: amt >= 10 ? donorLink.trim() : '',
          confirmed: true,
        }),
      })
      setPaypalNotice('✅ Merci ! Notification envoyée à l’admin pour activer ton badge.')
    } catch (error) {
      setDonationError(error?.message || 'Impossible d’envoyer la confirmation pour l’instant.')
    } finally {
      setPaypalBusy(false)
    }
  }
  // Clin d'œil symbolique de 1 centime : pas de paiement Stripe (frais > montant),
  // enregistré uniquement en local, limité à un par 24 h pour éviter le spam.
  const handleCentime = () => {
    const key = 'qc-centime-donation'
    const wait = 24 * 60 * 60 * 1000
    try {
      const last = Number(localStorage.getItem(key) || 0)
      const now = Date.now()
      if (last && now - last < wait) {
        const leftH = Math.ceil((wait - (now - last)) / 3600000)
        setCentimeNotice(`Tu as déjà fait un clin d’œil aujourd’hui 💛 — reviens dans ${leftH} h.`)
        return
      }
      localStorage.setItem(key, String(now))
      setCentimeNotice('Merci pour le clin d’œil ! 💛 1 centime n’apporte rien (rien n’est débité), mais c’est gentil. Tu pourras recommencer dans 24 h.')
    } catch {
      setCentimeNotice('Merci pour le clin d’œil ! 💛')
    }
  }
  const [soloThemes, setSoloThemes] = useState([])
  const [quizTotal, setQuizTotal] = useState(defaultSettings.total)
  const [quizDuration, setQuizDuration] = useState(defaultSettings.duration)
  const [quizSpeedBonus, setQuizSpeedBonus] = useState(defaultSettings.speedBonus)
  const [quizTyped, setQuizTyped] = useState(false)
  const [logosHardcore, setLogosHardcore] = useState(defaultSettings.logosHardcore)
  const [playWith, setPlayWith] = useState(IS_ITCH ? 'solo' : 'friends')
  const [personalityTest, setPersonalityTest] = useState('bizarre')
  const [blindSelection, setBlindSelection] = useState(blindGenreIds.slice())
  const [blindTotal, setBlindTotal] = useState(10)
  const [blindDuration, setBlindDuration] = useState(30)
  const [blindClip, setBlindClip] = useState(false)
  const [blindClipSeconds, setBlindClipSeconds] = useState(2)
  const [blindMidStart, setBlindMidStart] = useState(false)
  const [blindDecade, setBlindDecade] = useState('all')
  const [rentTotal, setRentTotal] = useState(rentDefaults.total)
  const [rentDuration, setRentDuration] = useState(rentDefaults.duration)
  const [rentMarket, setRentMarket] = useState(() => rentAvailableMarkets[0]?.id ?? 'fr')
  const [rentBattle, setRentBattle] = useState(false)
  const [bacRounds, setBacRounds] = useState(bacDefaults.rounds)
  const [bacDuration, setBacDuration] = useState(bacDefaults.duration)
  const [bacBlitz, setBacBlitz] = useState(false)
  const [bombMode, setBombMode] = useState(bombDefaults.mode)
  const [bombLives, setBombLives] = useState(bombDefaults.lives)
  const [bombDuration, setBombDuration] = useState(bombDefaults.duration)
  const [fillRounds, setFillRounds] = useState(fillDefaults.rounds)
  const [fillDuration, setFillDuration] = useState(fillDefaults.duration)
  const [lyricsRounds, setLyricsRounds] = useState(lyricsDefaults.rounds)
  const [lyricsDuration, setLyricsDuration] = useState(lyricsDefaults.duration)
  const [hangmanRounds, setHangmanRounds] = useState(hangmanDefaults.rounds)
  const [hangmanRevealEvery, setHangmanRevealEvery] = useState(hangmanDefaults.revealEvery)
  const [hangmanCategory, setHangmanCategory] = useState(hangmanDefaults.category)
  const [geoTotal, setGeoTotal] = useState(geoDefaults.total)
  const [geoDuration, setGeoDuration] = useState(geoDefaults.duration)
  const [geoMap, setGeoMap] = useState(geoDefaults.map)
  const [geoAllowSearch, setGeoAllowSearch] = useState(geoDefaults.allowSearch)
  const [prepareMode, setPrepareMode] = useState('quiz')
  const [pickMode, setPickMode] = useState(false)
  const [whatsNew, setWhatsNew] = useState(() => stored(whatsNewKey, '', 'localStorage') !== whatsNewVersion)
  const [bootSplash, setBootSplash] = useState(true)
  const [bootFading, setBootFading] = useState(false)
  const [bootCount, setBootCount] = useState(0)
  const [bootProgress, setBootProgress] = useState(0)
  const totalSiteQuestions = useMemo(() => {
    const quizTotal = categories.reduce((sum, { id }) => sum + (questionCounts[id] ?? 0), 0)
    const blindTotal = Object.values(blindCounts).reduce((sum, count) => sum + count, 0)
    const rentTotal = rentAvailableMarkets.filter((m) => m.id !== 'items').reduce((sum, m) => sum + rentPoolSize(m.id), 0)
    return (
      quizTotal +
      blindTotal +
      bacLetters.length +
      bombSyllables.length +
      bombThemes.length +
      fillPrompts.length +
      lyricsPrompts.length +
      hangmanWords.length +
      (questionCounts.intrus ?? 0) +
      (questionCounts.pixel ?? 0) +
      (questionCounts.logos ?? 0) +
      rentPoolSize('items') +
      rentTotal +
      geoPoolSize('all') +
      Object.keys(personalityTests).length
    )
  }, [])
  const [openReportsCount, setOpenReportsCount] = useState(0)
  const isOwnerAdmin = account.session?.player?.email?.toLowerCase() === 'diart.florian@gmail.com'
  useEffect(() => {
    let cancelled = false
    let targetPct = 0
    let currentPct = 0
    let stepTimer = 0
    let fadeTimer = 0
    let hideTimer = 0
    let rafId = 0
    let doneScheduled = false

    const scheduleNextChunk = () => {
      if (cancelled) return
      const remaining = 100 - targetPct
      if (remaining <= 0) return
      const jump = remaining <= 12 ? remaining : Math.min(remaining, 5 + Math.random() * 17)
      targetPct = Math.min(100, targetPct + jump)
      if (targetPct < 100) {
        const delay = 220 + Math.random() * 440
        stepTimer = setTimeout(scheduleNextChunk, delay)
      }
    }

    stepTimer = setTimeout(scheduleNextChunk, 160)

    const animate = () => {
      if (cancelled) return
      currentPct += (targetPct - currentPct) * 0.14
      if (targetPct === 100 && currentPct >= 99.6) {
        currentPct = 100
      }
      setBootProgress(currentPct)
      setBootCount(Math.round((totalSiteQuestions * currentPct) / 100))

      if (currentPct >= 100 && !doneScheduled) {
        doneScheduled = true
        fadeTimer = setTimeout(() => {
          if (!cancelled) setBootFading(true)
        }, 320)
        hideTimer = setTimeout(() => {
          if (!cancelled) setBootSplash(false)
        }, 680)
        return
      }
      rafId = requestAnimationFrame(animate)
    }

    rafId = requestAnimationFrame(animate)
    return () => {
      cancelled = true
      clearTimeout(stepTimer)
      clearTimeout(fadeTimer)
      clearTimeout(hideTimer)
      cancelAnimationFrame(rafId)
    }
  }, [totalSiteQuestions])
  useEffect(() => {
    if (!isOwnerAdmin || !account.session?.token) {
      setOpenReportsCount(0)
      return
    }
    let cancelled = false
    account.request('/api/admin/reports')
      .then((data) => { if (!cancelled) setOpenReportsCount(Array.isArray(data?.reports) ? data.reports.length : 0) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [isOwnerAdmin, account.session?.token, reportTarget])
  const [adminJumpOpen, setAdminJumpOpen] = useState(false)
  const [adminJumpQuery, setAdminJumpQuery] = useState('')
  const [relativeAge, setRelativeAge] = useState(() => formatRelativeAge(appUpdatedDate))
  useEffect(() => {
    if (!appUpdatedDate) return
    const id = setInterval(() => setRelativeAge(formatRelativeAge(appUpdatedDate)), 30000)
    return () => clearInterval(id)
  }, [])
  const [leaveAlerts, setLeaveAlerts] = useState([])
  const prevPlayersRef = useRef(new Map())
  const prevRoomCodeRef = useRef(null)
  const rentAvailable = rentPoolSize(rentMarket)
  const [adultVerified, setAdultVerified] = useState(() => stored('qc-adult-ok', false))
  const activeQuestion = state?.phase === 'question' ? state.question : null
  const blindAudio = useBlindAudio({
    active: Boolean((state?.phase === 'question' || state?.phase === 'reveal') && state?.question?.media?.type === 'blind-audio'),
    media: state?.question?.media,
    clip: state?.settings?.blindClip,
    clipSeconds: state?.settings?.blindClipSeconds,
    midStart: state?.settings?.blindMidStart,
    reveal: state?.phase === 'reveal',
    blindControl: state?.question?.blindControl,
  })
  const activeTest = state?.phase === 'personality' && !state.personality.currentVotes ? state.personality : null
  const testPrompt = activeTest && getPersonalityQuestion(activeTest.testId, activeTest.step, activeTest)?.[0]
  const speech = useQuestionSpeech(
    activeQuestion?.prompt ?? testPrompt,
    activeQuestion ? `${state.code}/${state.index}/${state.personal.start}/${activeQuestion.id}` : activeTest && `${state.code}/${activeTest.run}/${activeTest.step}`,
    () => stored(speechKey, null, 'localStorage'),
    (preferences) => store(speechKey, preferences, 'localStorage'),
  )
  const isSetup = modal === 'prepare'
  const isPersonalitySetup = isSetup && prepareMode === 'personality'
  const isArcadeSetup = modal === 'arcade'
  const isBlindTestSetup = isSetup && prepareMode === 'blind'
  const isRentSetup = isSetup && prepareMode === 'rent'
  const isGeoSetup = isSetup && prepareMode === 'geo'
  const isBacSetup = isSetup && prepareMode === 'bac'
  const isBombSetup = isSetup && prepareMode === 'bomb'
  const isFillSetup = isSetup && prepareMode === 'fill'
  const isLyricsSetup = isSetup && prepareMode === 'lyrics'
  const isHangmanSetup = isSetup && prepareMode === 'hangman'
  const isPriceSetup = isSetup && prepareMode === 'price'
  const isIntrusSetup = isSetup && prepareMode === 'intrus'
  const isPixelSetup = isSetup && prepareMode === 'pixel'
  const isLogosSetup = isSetup && prepareMode === 'logos'
  const isQuizSetup = isSetup && prepareMode === 'quiz'
  const allQuizCount = categories.reduce((sum, { id }) => sum + (id === adultCategory.id ? 0 : (questionCounts[id] ?? 0)), 0)
  // Nombre de contenus par mode, affiché sur chaque onglet de la préparation.
  const modeCounts = {
    quiz: allQuizCount,
    blind: Object.values(blindCounts).reduce((sum, count) => sum + count, 0),
    bac: bacLetters.length,
    bomb: bombSyllables.length + bombThemes.length,
    fill: fillPrompts.length,
    lyrics: lyricsPrompts.length,
    hangman: hangmanWords.length,
    intrus: questionCounts.intrus ?? 0,
    pixel: questionCounts.pixel ?? 0,
    logos: questionCounts.logos ?? 0,
    price: rentPoolSize('items'),
    rent: rentPoolSize(rentMarket),
    geo: geoPoolSize('all'),
    personality: Object.keys(personalityTests).length,
  }
  const modeLabels = {
    quiz: `${score.format(modeCounts.quiz)} questions`,
    blind: `${score.format(modeCounts.blind)} titres`,
    bac: `${modeCounts.bac} lettres`,
    bomb: `${modeCounts.bomb} défis`,
    fill: `${modeCounts.fill} phrases`,
    lyrics: `${modeCounts.lyrics} chansons`,
    hangman: `${modeCounts.hangman} mots`,
    intrus: `${modeCounts.intrus} séries`,
    pixel: `${modeCounts.pixel} images`,
    logos: `${modeCounts.logos} logos`,
    price: `${modeCounts.price} prix`,
    rent: `${modeCounts.rent} annonces`,
    geo: `${modeCounts.geo} lieux`,
    personality: `${modeCounts.personality} tests`,
  }
  const currentMode = GAME_MODE_BY_ID[prepareMode] ?? GAME_MODE_BY_ID.quiz
  const inOnlineLobby = Boolean(state && !state.local && state.phase === 'lobby')
  const self = state?.players.find(({ id }) => id === state.selfId)
  const online = Boolean(state && !state.local)
  useEffect(() => {
    if (!state?.local || !['question', 'reveal'].includes(state?.phase)) {
      setAdminJumpOpen(false)
      return
    }
    const canAdminJump = account.session?.player?.role === 'admin' || ['localhost', '127.0.0.1'].includes(window.location.hostname)
    if (!canAdminJump) return
    const onKey = (event) => {
      if (event.key === 'F2') {
        event.preventDefault()
        setAdminJumpQuery('')
        setAdminJumpOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state?.local, state?.phase, account.session?.player?.role])

  useEffect(() => {
    if (!online || !state?.code) {
      prevRoomCodeRef.current = null
      prevPlayersRef.current = new Map()
      setLeaveAlerts([])
      return
    }
    if (prevRoomCodeRef.current !== state.code) {
      prevRoomCodeRef.current = state.code
      prevPlayersRef.current = new Map((state.players ?? []).map((p) => [p.id, p]))
      setLeaveAlerts([])
      return
    }
    const currentMap = new Map((state.players ?? []).map((p) => [p.id, p]))
    const newAlerts = []
    for (const [id, prev] of prevPlayersRef.current.entries()) {
      if (prev.bot || id === state.selfId) continue
      const cur = currentMap.get(id)
      if (!cur) {
        newAlerts.push({
          key: `${id}-${Date.now()}`,
          player: prev,
          text: state.phase === 'lobby' ? 'a quitté le groupe' : 'a quitté la partie',
        })
      } else if (prev.connected !== false && cur.connected === false) {
        newAlerts.push({
          key: `${id}-${Date.now()}`,
          player: cur,
          text: 's’est déconnecté',
        })
      }
    }
    prevPlayersRef.current = currentMap
    if (newAlerts.length) {
      setLeaveAlerts((prev) => [...prev, ...newAlerts].slice(-4))
      setTimeout(() => {
        const keys = new Set(newAlerts.map((a) => a.key))
        setLeaveAlerts((prev) => prev.filter((a) => !keys.has(a.key)))
      }, 4500)
    }
  }, [online, state?.code, state?.phase, state?.players, state?.selfId])
  const onlineHost = online && state.hostId === state.selfId
  const showingHome = !state || state.groupHome || groupPreview
  const activeMode = state?.rents ? (state.rents.market?.id === 'items' ? 'price' : 'rent')
    : state?.geo ? 'geo'
    : state?.bac ? 'bac'
    : state?.bomb ? 'bomb'
    : state?.fill ? 'fill'
    : state?.lyrics ? 'lyrics'
    : state?.hangman ? 'hangman'
    : state?.personality ? 'personality'
    : state?.settings?.blindGenres?.length ? 'blind'
    : (state?.settings?.themes?.length === 1 && state.settings.themes[0] === 'intrus') ? 'intrus'
    : (state?.settings?.themes?.length === 1 && state.settings.themes[0] === 'pixel') ? 'pixel'
    : (state?.settings?.themes?.length === 1 && state.settings.themes[0] === 'logos') ? 'logos'
    : 'quiz'
  useEffect(() => {
    if (!state || state.groupHome || state.phase === 'lobby') return
    const startedMode = state.rents ? (state.rents.market?.id === 'items' ? 'price' : 'rent')
      : state.geo ? 'geo'
      : state.bac ? 'bac'
      : state.bomb ? 'bomb'
      : state.fill ? 'fill'
      : state.lyrics ? 'lyrics'
      : state.hangman ? 'hangman'
      : state.personality ? 'personality'
      : state.arcade ? 'arcade'
      : state.settings?.blindGenres?.length ? 'blind'
      : (state.settings?.themes?.length === 1 && state.settings.themes[0] === 'intrus') ? 'intrus'
      : (state.settings?.themes?.length === 1 && state.settings.themes[0] === 'pixel') ? 'pixel'
      : 'quiz'
    if (NEW_GAME_MODES.has(startedMode) && !(Number(account.seenQuestions?.[`mode:${startedMode}`]) > 0)) {
      account.markQuestionSeen(`mode:${startedMode}`)
    }
  }, [state?.phase, state?.groupHome, state?.rents, state?.geo, state?.bac, state?.bomb, state?.personality, state?.arcade, state?.hangman, state?.settings, account.seenQuestions, account.markQuestionSeen])
  const canChooseArcade = !state || (state.groupHome && onlineHost)
  const [lastGame, setLastGame] = useState(() => stored(lastGameKey, null, 'localStorage'))
  const [viewingLastGame, setViewingLastGame] = useState(false)
  const showingFooter = showingHome && !leaderboardOpen && !(viewingLastGame && lastGame?.state)
  const prevPhaseRef = useRef(state?.phase ?? null)
  const dismissedFinalRef = useRef(false)
  const openLastGame = () => {
    if (!lastGame?.state) return
    setViewingLastGame(true)
    window.scrollTo(0, 0)
  }
  const closeLastGame = () => {
    dismissedFinalRef.current = true
    setViewingLastGame(false)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const prevPhase = prevPhaseRef.current
    const currentPhase = state?.phase ?? null
    prevPhaseRef.current = currentPhase

    if (currentPhase && FINAL_PHASES.includes(currentPhase)) {
      dismissedFinalRef.current = false
      setViewingLastGame(false)
      const modeTitle = GAME_MODE_BY_ID[activeMode]?.title ?? (activeMode === 'arcade' ? 'Snake' : 'Partie')
      const snap = {
        at: Date.now(),
        mode: activeMode,
        modeTitle,
        state: compactSnapshotState(state),
      }
      setLastGame(snap)
      store(lastGameKey, snap, 'localStorage')
      return
    }

    const wasOnFinal = Boolean(prevPhase && FINAL_PHASES.includes(prevPhase))
    const movedToHomeOrLobby = !state || state.groupHome || currentPhase === 'lobby'
    if (wasOnFinal && movedToHomeOrLobby && !dismissedFinalRef.current) {
      setViewingLastGame(true)
      return
    }

    if (state && !state.groupHome && currentPhase && currentPhase !== 'lobby') {
      setViewingLastGame(false)
    }
  }, [state, activeMode])
  const adultSelected = Boolean(state && !state.groupHome && (state.settings?.themes?.includes(adultCategory.id) || state.question?.category === adultCategory.id))
  const needsAdultGate = adultSelected && !adultVerified
  useEffect(() => { window.scrollTo(0, 0) }, [state?.phase, state?.index, state?.groupHome])
  // Suit l'ouverture du clavier virtuel (iOS) pour remonter les barres de saisie
  // fixes au-dessus du clavier : on expose la hauteur masquée via --kb-inset.
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      const hidden = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      document.documentElement.style.setProperty('--kb-inset', hidden + 'px')
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])
  // Ferme l'éditeur de profil avec Échap (fenêtre custom, pas un <dialog>).
  useEffect(() => {
    if (modal !== 'profile') return
    function onKey(event) { if (event.key === 'Escape') setModal('') }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal])
  const submittedSolo = useRef(false)
  useEffect(() => {
    const finalPhases = ['final', 'rents-final', 'geo-final', 'bac-final', 'bomb-final', 'fill-final', 'lyrics-final', 'hangman-final', 'personality-final', 'arcade-final']
    if (!finalPhases.includes(state?.phase)) { submittedSolo.current = false; return }
    if (submittedSolo.current || !state.local || !account.session) return
    const mode = state.rents ? (state.rents.market === 'items' ? 'price' : 'rent')
      : state.geo ? 'geo'
      : state.bac ? 'bac'
      : state.bomb ? 'bomb'
      : state.fill ? 'fill'
      : state.lyrics ? 'lyrics'
      : state.hangman ? 'hangman'
      : state.personality ? 'personality'
      : state.arcade ? 'arcade'
      : state.settings.blindGenres?.length ? 'blind'
      : (state.settings?.themes?.length === 1 && state.settings.themes[0] === 'intrus') ? 'intrus'
      : (state.settings?.themes?.length === 1 && state.settings.themes[0] === 'pixel') ? 'pixel'
      : (state.settings?.themes?.length === 1 && state.settings.themes[0] === 'logos') ? 'logos'
      : 'quiz'
    // Le Pendu n'a pas encore de colonnes de statistiques dédiées.
    if (mode === 'hangman') { submittedSolo.current = true; return }
    const self = state.ranking.find((player) => player.id === state.selfId)
    const arcadeRanking = state.arcade?.frame?.snakes
      ? [...state.arcade.frame.snakes].sort((a, b) => Number(b.connected) - Number(a.connected) || b.score - a.score)
      : []
    const winnerId = (mode === 'rent' || mode === 'price')
      ? (state.rents?.battle ? state.rents.standings?.[0]?.id : state.ranking[0]?.id)
      : mode === 'arcade' ? arcadeRanking[0]?.id : mode === 'personality' ? null : state.ranking[0]?.id
    submittedSolo.current = true
    const stats = {
      scope: 'solo',
      mode,
      won: Boolean(winnerId && winnerId === state.selfId),
      themes: ['quiz', 'intrus', 'pixel', 'logos'].includes(mode) ? (Array.isArray(state.settings?.themes) ? state.settings.themes : []) : [],
      blindGenres: mode === 'blind' ? (Array.isArray(state.settings?.blindGenres) ? state.settings.blindGenres : []) : [],
    }
    if ((mode === 'quiz' || mode === 'blind' || mode === 'intrus' || mode === 'pixel' || mode === 'logos') && self) {
      Object.assign(stats, {
        points: self.score ?? 0,
        correct: self.correctCount ?? 0,
        wrong: self.wrongCount ?? 0,
        timeouts: self.timedOut ?? 0,
        responseMs: self.responseTimeTotal ?? 0,
        timedCorrect: self.timedCorrect ?? 0,
        bestStreak: self.bestStreak ?? 0,
        bestScore: self.score ?? 0,
      })
    } else if (mode === 'rent' || mode === 'price') {
      stats.points = (self?.score ?? 0) + (winnerId === state.selfId ? rentWinBonus : 0)
      stats.bestScore = self?.score ?? 0
    } else if (mode === 'geo') {
      stats.points = (self?.score ?? 0) + (winnerId === state.selfId ? geoWinBonus : 0)
      stats.bestScore = self?.score ?? 0
    } else if (mode === 'bac' || mode === 'bomb' || mode === 'fill' || mode === 'lyrics') {
      stats.points = self?.score ?? 0
      stats.bestScore = self?.score ?? 0
    } else if (mode === 'arcade') {
      const selfSnake = arcadeRanking.find((snake) => snake.id === state.selfId)
      stats.points = selfSnake?.score ?? 0
      stats.bestScore = selfSnake?.score ?? 0
    }
    account.submitStats(stats)
  }, [state?.phase, state?.local, account.session])
  const accountPlayer = account.session?.player
  const accountStyleSignature = accountPlayer
    ? accountStyleKeys.map((key) => JSON.stringify(accountPlayer[key] ?? null)).join('|')
    : ''
  useEffect(() => {
    if (!account.session) return
    const player = account.session.player
    setProfile((current) => {
      const next = { ...current }
      // Le compte connecté est la source de vérité pour le pseudo :
      // on le réapplique toujours pour éviter qu'un ancien profil local l'écrase.
      if (player.name) next.name = player.name
      if (player.avatar) next.avatar = player.avatar
      if (player.photo) {
        next.photo = player.photo
        next.photoPreview = player.photoPreview
      } else {
        // Le compte est la source de vérité : une photo retirée ne doit pas revenir.
        next.photo = null
        next.photoPreview = undefined
      }
      return next
    })
  }, [account.session?.token, account.session?.player?.name, account.session?.player?.avatar, account.session?.player?.photo])
  useEffect(() => {
    if (!accountPlayer) return
    setProfile((current) => {
      const next = { ...current }
      for (const key of accountStyleKeys) {
        if (accountPlayer[key] !== undefined) next[key] = accountPlayer[key]
      }
      return next
    })
  }, [accountStyleSignature, account.session?.token])
  const profileSync = useRef(null)
  useEffect(() => {
    if (!account.session?.token) return
    clearTimeout(profileSync.current)
    profileSync.current = setTimeout(() => {
      const changes = { name: profile.name, avatar: profile.avatar }
      // Ne pas effacer la photo du compte avec un profil local qui n'en a jamais eu.
      if ('photo' in profile) changes.photo = profile.photo ?? null
      if ('photoPreview' in profile) changes.photoPreview = profile.photoPreview ?? null
      account.updateProfile(changes).catch(() => {})
    }, 900)
    return () => clearTimeout(profileSync.current)
  }, [profile, account.session?.token])
  useEffect(() => {
    if (game.notice) {
      setCode('')
      setModal('')
    }
  }, [game.notice])
  useEffect(() => {
    if (!online || state.groupHome || state.phase === 'lobby') setGroupPreview(false)
  }, [online, state?.groupHome, state?.phase])
  const resetBlindDefaults = () => {
    setBlindSelection(blindGenreIds.slice())
    setBlindTotal(10)
    setBlindDuration(30)
    setBlindClip(false)
    setBlindClipSeconds(2)
    setBlindMidStart(false)
    setBlindDecade('all')
  }
  const resetRentDefaults = () => {
    setRentTotal(rentDefaults.total)
    setRentDuration(rentDefaults.duration)
    setRentMarket(rentAvailableMarkets[0]?.id ?? 'fr')
    setRentBattle(false)
  }
  const resetGeoDefaults = () => {
    setGeoTotal(geoDefaults.total)
    setGeoDuration(geoDefaults.duration)
    setGeoMap(geoDefaults.map)
  }
  const openPrepare = (mode = 'quiz', themeId = undefined, pick = false) => {
    const inLobby = Boolean(state && !state.groupHome && state.phase === 'lobby')
    if (mode === 'blind' && inLobby && state?.settings?.blindGenres?.length) {
      setBlindSelection(state.settings.blindGenres)
      setBlindTotal(state.settings.total)
      setBlindDuration(state.settings.duration)
      setBlindClip(state.settings.blindClip ?? false)
      setBlindClipSeconds(state.settings.blindClipSeconds ?? 2)
      setBlindMidStart(state.settings.blindMidStart ?? false)
      setBlindDecade(state.settings.blindDecade ?? 'all')
    }
    if (mode === 'quiz') {
      if (themeId !== undefined) setSoloThemes([themeId])
      else if (inLobby && state?.settings && !state.settings.blindGenres?.length) {
        setSoloThemes(state.settings.themes?.length ? state.settings.themes : [])
        setQuizTotal(state.settings.total ?? defaultSettings.total)
        setQuizDuration(state.settings.duration ?? defaultSettings.duration)
        setQuizSpeedBonus(state.settings.speedBonus ?? defaultSettings.speedBonus)
        setQuizTyped(state.settings.typedAnswer ?? false)
      }
    }
    setPrepareMode(mode)
    setPickMode(pick)
    game.clearError()
    setModal('prepare')
  }
  const close = () => {
    if (modal === 'speech') speech.stop('preview')
    game.clearError()
    setModal('')
  }
  const closeWhatsNew = () => {
    store(whatsNewKey, whatsNewVersion, 'localStorage')
    setWhatsNew(false)
  }
  const openCreate = () => {
    game.clearError()
    if (profile.name.trim() && !photoBusy) game.enter('create', profile, { groupHome: true })
    else setModal('create')
  }
  const openProfile = () => {
    if (IS_ITCH) {
      profileReturn.current = modal
      setModal('local-profile')
      return
    }
    setModal(account.session ? 'profile' : 'account')
  }
  const closeLocalProfile = () => setModal(profileReturn.current || '')
  const leave = async () => {
    dismissedFinalRef.current = true
    setViewingLastGame(false)
    if (await game.leave()) {
      setCode('')
      setModal('')
      setGroupPreview(false)
    }
  }
  const goHome = async () => {
    if (leaderboardOpen) { setLeaderboardOpen(false); window.scrollTo(0, 0); return }
    if (viewingLastGame) { closeLastGame(); return }
    dismissedFinalRef.current = true
    if (!state || showingHome) return
    if (state.local) {
      await leave()
    } else if (onlineHost) {
      if (await game.action({ type: 'group-home' })) setModal('')
    } else {
      setGroupPreview(true)
      setModal('')
      window.scrollTo(0, 0)
    }
  }
  const acceptAdult = () => {
    setAdultVerified(true)
    store('qc-adult-ok', true)
  }
  const refuseAdult = async () => {
    if (!state) return
    if (state.local) {
      await leave()
      return
    }
    if (state.phase === 'lobby' && state.selfId === state.hostId) {
      await game.action({ type: 'settings', theme: adultCategory.id })
      return
    }
    await leave()
  }
  const toggleSoloTheme = (id) => setSoloThemes((current) => {
    // Le thème « Illustré » reste exclusif, comme dans les réglages du salon.
    if (id === illustratedCategory.id) return current.includes(id) ? [] : [id]
    if (current.includes(id)) return current.filter((selected) => selected !== id)
    return [...current.filter((selected) => selected !== illustratedCategory.id), id]
  })
  async function enterFromModal(event) {
    event.preventDefault()
    if (modal === 'create') {
      if (await game.enter('create', profile, { groupHome: true })) setModal('')
      return
    }
    if (isArcadeSetup) {
      if (inOnlineLobby) {
        if (await game.action({ type: 'prepare', arcade: true })) setModal('')
      } else if (await game.enter('create', profile, { arcade: true })) setModal('')
      return
    }
    const gameOptions = isPersonalitySetup ? { personalityTest }
      : isBlindTestSetup ? { blindGenres: blindSelection, total: blindTotal, duration: blindDuration, blindClip, blindClipSeconds, blindMidStart, blindDecade }
      : isRentSetup ? { rentGuess: true, rentTotal, rentDuration, rentMarket, rentBattle }
      : isGeoSetup ? { geoGuess: true, geoTotal, geoDuration, geoMap, geoAllowSearch }
      : isBacSetup ? { bacGuess: true, bacRounds, bacDuration, bacBlitz }
      : isBombSetup ? { bombGuess: true, bombMode, bombLives, bombDuration }
      : isFillSetup ? { fillGuess: true, fillRounds, fillDuration }
      : isLyricsSetup ? { lyricsGuess: true, lyricsRounds, lyricsDuration }
      : isHangmanSetup ? { hangmanGuess: true, hangmanRounds, hangmanRevealEvery, hangmanCategory }
      : isPriceSetup ? { rentGuess: true, rentTotal, rentDuration, rentMarket: 'items', rentBattle: false }
      : isIntrusSetup ? { themes: ['intrus'], total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped }
      : isPixelSetup ? { themes: ['pixel'], total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped }
      : isLogosSetup ? { themes: ['logos'], total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped, logosHardcore }
      : { themes: soloThemes, total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped }
    if (inOnlineLobby) {
      const prepared = isPersonalitySetup ? { personalityTest }
        : isBlindTestSetup ? { blindGenres: blindSelection, total: blindTotal, duration: blindDuration, blindClip, blindClipSeconds, blindMidStart, blindDecade }
        : isRentSetup ? { rentGuess: true, rentTotal, rentDuration, rentMarket, rentBattle }
        : isGeoSetup ? { geoGuess: true, geoTotal, geoDuration, geoMap, geoAllowSearch }
        : isBacSetup ? { bacGuess: true, bacRounds, bacDuration, bacBlitz }
        : isBombSetup ? { bombGuess: true, bombMode, bombLives, bombDuration }
        : isFillSetup ? { fillGuess: true, fillRounds, fillDuration }
        : isLyricsSetup ? { lyricsGuess: true, lyricsRounds, lyricsDuration }
        : isHangmanSetup ? { hangmanGuess: true, hangmanRounds, hangmanRevealEvery, hangmanCategory }
        : isPriceSetup ? { rentGuess: true, rentTotal, rentDuration, rentMarket: 'items', rentBattle: false }
        : isIntrusSetup ? { themes: ['intrus'], total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped }
        : isPixelSetup ? { themes: ['pixel'], total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped }
        : isLogosSetup ? { themes: ['logos'], total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped, logosHardcore }
        : { themes: soloThemes, total: quizTotal, duration: quizDuration, speedBonus: quizSpeedBonus, typedAnswer: quizTyped }
      if (await game.action({ type: 'prepare', ...prepared })) setModal('')
      return
    }
    const mode = playWith === 'friends' ? 'create' : 'local'
    if (await game.enter(mode, profile, gameOptions)) setModal('')
  }
  // Page créateur : les signalements reçus (accès serveur réservé à l'email admin).
  if (typeof window !== 'undefined' && /^\/malbroye\/?$/.test(window.location.pathname)) {
    return <AdminReports account={account} />
  }
  // Pages légales (mentions, CGV, confidentialité, cookies, contact paiement).
  if (typeof window !== 'undefined' && legalSections.some((section) => section.path === window.location.pathname.replace(/\/+$/, ''))) {
    return <LegalPage path={window.location.pathname} />
  }
  return <>
    {bootSplash && (
      <div className={'boot-splash' + (bootFading ? ' is-fading' : '')} aria-hidden="true">
        <div className="boot-splash-pattern" />
        <div className="boot-splash-inner">
          <Logo />
          <div className="boot-splash-progress">
            <div className="boot-splash-bar">
              <span style={{ width: `${bootProgress.toFixed(1)}%` }} />
            </div>
            <div className="boot-splash-meta">
              <div className="boot-splash-counter">
                <strong>{score.format(bootCount)}</strong>
                <span> / {score.format(totalSiteQuestions)} questions</span>
              </div>
              <span className="boot-splash-pct">{Math.round(bootProgress)}%</span>
            </div>
          </div>
        </div>
      </div>
    )}
    <header className="site-header"><div className="page-width header-inner">
      <svg className="hud-corner is-tl" viewBox="0 0 132 38" width="132" height="38" fill="none" aria-hidden="true">
        <path d="M1.5 36V14.5L14.5 1.5H130" stroke="currentColor" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter" />
      </svg>
      <svg className="hud-corner is-br" viewBox="0 0 132 38" width="132" height="38" fill="none" aria-hidden="true">
        <path d="M2 36.5H117.5L130.5 23.5V2" stroke="currentColor" strokeWidth="3" strokeLinecap="square" strokeLinejoin="miter" />
      </svg>
      <button className="home-link" aria-label="La Bande de Quiz, accueil" onClick={goHome}><Logo /></button>
      <div className="header-actions">
        {IS_ONLINE && <div className="header-account">
          <AccountButton
            session={account.session}
            status={state?.local ? { label: 'En solo', tone: 'solo' } : { label: 'En ligne', tone: 'online' }}
            onOpen={() => setModal('account')}
          />
        </div>}
        <nav className="header-nav" aria-label="Navigation principale">
        {IS_ONLINE && <button className="header-help leaderboard-button" data-active={leaderboardOpen || undefined} onClick={() => { setLeaderboardOpen(true); window.scrollTo(0, 0) }} aria-label="Classement" title="Classement"><Trophy size={17} /><span>Classement</span></button>}
        {IS_ONLINE && <button type="button" className="header-help support-button" onClick={() => setModal('support')} aria-label="Soutenir le site" title="Soutenir le site"><HeartHandshake size={17} /><span>Soutenir</span></button>}
        {!IS_ITCH && account.session?.player?.role === 'admin' && <button className="header-help roles-button" onClick={() => setModal('roles')} aria-label="Design des rôles" title="Design des rôles"><Sparkles size={17} /><span>Rôles</span></button>}
        {!IS_ITCH && isOwnerAdmin && (
          <a href="/malbroye" className="header-help reports-nav-button" aria-label="Demande de modif" title="Demande de modif">
            <Flag size={16} />
            <span>Demande de modif</span>
            {openReportsCount > 0 && <span className="nav-count-badge">{openReportsCount}</span>}
          </a>
        )}
        {self && <div className={'header-player' + (account.session ? ' has-account' : '')}><PlayerAvatar player={self} /><span><PlayerName player={self} plain /><small>{state.local ? 'Solo' : 'En ligne'}</small></span></div>}
        <button type="button" className="header-help speech-button" data-enabled={speech.preferences.enabled && speech.supported} aria-haspopup="dialog" aria-label="Réglages de lecture vocale" title="Réglages de lecture vocale" onClick={() => setModal('speech')}>
          <Volume2 size={17} />
          <span className="speech-label">
            <span>Lecture vocale</span>
            <span className="speech-wave" aria-hidden="true">
              <i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i />
            </span>
          </span>
        </button>
        <button type="button" className="header-help settings-button" aria-haspopup="dialog" aria-label="Options" title="Options" onClick={() => setModal('settings')}><SettingsIcon size={17} /><span>Options</span></button>
        {online && !showingHome && <button className="header-help group-navigation group-home-button" aria-label={onlineHost ? 'Menu du groupe' : 'Accueil du groupe'} onClick={goHome}><ArrowLeft size={17} /> <span>{onlineHost ? 'Menu du groupe' : 'Accueil'}</span></button>}
        {state && <button className={`header-help quit-button${online ? ' group-navigation' : ''}`} aria-label={online ? 'Quitter le groupe' : 'Quitter la partie'} onClick={() => setModal('leave')}><X size={17} /> <span>{online ? 'Quitter le groupe' : 'Quitter'}</span></button>}
        </nav>
      </div>
    </div></header>
    {game.reconnecting && <div className="connection-banner" role="status">Connexion interrompue. Reconnexion au salon…</div>}
    {game.notice && <div className="connection-banner" role="status">{game.notice}</div>}
    {leaveAlerts.length > 0 && <div className="leave-toast-stack" role="status" aria-live="polite">
      {leaveAlerts.map((alert) => <div className="leave-toast" key={alert.key}>
        <PlayerAvatar player={alert.player} />
        <span><strong>{alert.player.name}</strong> {alert.text}</span>
        <button type="button" className="leave-toast-close" aria-label="Fermer" onClick={() => setLeaveAlerts((prev) => prev.filter((a) => a.key !== alert.key))}><X size={14} /></button>
      </div>)}
    </div>}
    {blindAudio.hostElement}
    {leaderboardOpen ? <LeaderboardPage account={account} onClose={() => setLeaderboardOpen(false)} /> : (viewingLastGame && lastGame?.state) ? <LastGameRecap lastGame={lastGame} onClose={closeLastGame} returnLabel={online && !showingHome ? 'Retour au salon' : 'Retour à l’accueil'} /> : showingHome ? <Home game={game} group={online ? state : null} resumeGame={() => { setGroupPreview(false); window.scrollTo(0, 0) }} {...{ profile, setProfile, photoBusy, setPhotoBusy, code, setCode, openPrepare, openCreate, openProfile }} seenQuestions={account.seenQuestions} openRooms={() => setModal('rooms')} lastGame={lastGame} onOpenLastGame={openLastGame} /> : <>
    {state?.phase === 'lobby' && <Lobby state={state} game={game} onChangeGame={() => openPrepare(activeMode, undefined, true)} lastGame={lastGame} onOpenLastGame={openLastGame} />}
    {state?.phase === 'question' && <Question state={state} action={game.action} clockOffset={game.clockOffset} error={game.error} reconnecting={game.reconnecting} speech={speech} onReport={IS_ITCH ? undefined : setReportTarget} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} blindAudio={blindAudio} />}
    {state?.phase === 'reveal' && <Reveal state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} onReport={IS_ITCH ? undefined : setReportTarget} blindAudio={blindAudio} />}
    {state?.phase === 'final' && <Final state={state} action={game.action} leave={goHome} error={game.error} />}
    {state?.phase === 'personality' && <PersonalityRound state={state} action={game.action} reconnecting={game.reconnecting} speech={speech} error={game.error} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} />}
    {state?.phase === 'personality-final' && <PersonalityResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {state?.phase === 'arcade' && <ArcadeRound state={state} frameRef={game.arcadeFrame} aim={game.aimArcade} paused={Boolean(modal)} reconnecting={game.reconnecting} error={game.error} />}
    {state?.phase === 'arcade-final' && <ArcadeResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {state?.phase === 'rents' && <RentGuessRound state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} />}
    {state?.phase === 'rents-reveal' && <RentGuessReveal state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} />}
    {state?.phase === 'rents-final' && <RentGuessResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {state?.phase === 'bac' && <BacRound state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} />}
    {state?.phase === 'bac-reveal' && <BacReveal state={state} action={game.action} reconnecting={game.reconnecting} error={game.error} />}
    {state?.phase === 'bac-final' && <BacResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {state?.phase === 'bomb' && <BombRound state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} />}
    {state?.phase === 'bomb-verify' && <BombVerify state={state} action={game.action} reconnecting={game.reconnecting} error={game.error} leave={goHome} />}
    {state?.phase === 'bomb-final' && <BombResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {(state?.phase === 'fill' || state?.phase === 'fill-vote') && <FillRound state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} />}
    {state?.phase === 'fill-reveal' && <FillReveal state={state} action={game.action} reconnecting={game.reconnecting} error={game.error} />}
    {state?.phase === 'fill-final' && <FillResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {(state?.phase === 'lyrics' || state?.phase === 'lyrics-vote') && <LyricsRound state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} />}
    {state?.phase === 'lyrics-reveal' && <LyricsReveal state={state} action={game.action} reconnecting={game.reconnecting} error={game.error} />}
    {state?.phase === 'lyrics-final' && <LyricsResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {state?.phase === 'hangman' && <HangmanRound state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} />}
    {state?.phase === 'hangman-reveal' && <HangmanReveal state={state} action={game.action} clockOffset={game.clockOffset} leave={goHome} error={game.error} />}
    {state?.phase === 'hangman-final' && <HangmanResults state={state} action={game.action} leave={goHome} error={game.error} />}
    {state?.phase === 'geo' && <GeoGuessRound state={state} action={game.action} clockOffset={game.clockOffset} reconnecting={game.reconnecting} error={game.error} seenQuestions={account.seenQuestions} markQuestionSeen={account.markQuestionSeen} />}
    {state?.phase === 'geo-reveal' && <GeoGuessReveal state={state} action={game.action} reconnecting={game.reconnecting} error={game.error} />}
    {state?.phase === 'geo-final' && <GeoGuessResults state={state} action={game.action} leave={goHome} error={game.error} />}
    </>}
    {online && state.phase !== 'lobby' && <RoomChatDock key={state.code} selfId={state.selfId} players={state.players} messages={game.chat} send={game.sendChat} reconnecting={game.reconnecting} />}
    {showingFooter && <footer className="site-footer page-width"><Logo />
      {!IS_ITCH && <button type="button" className="whatsnew-trigger" onClick={() => setReportTarget(state?.question ? { kind: 'question', question: state.question } : { kind: 'feedback' })}><Flag size={14} /> Signaler / suggérer</button>}
      <button type="button" className="whatsnew-trigger" onClick={() => setWhatsNew(true)}><Sparkles size={14} /> Nouveautés</button>
      {canChooseArcade && <button className="arcade-trigger" type="button" aria-label="Ouvrir l’arcade secrète" title="Arcade secrète" disabled={game.busy || game.reconnecting} onClick={() => { game.clearError(); setModal('arcade') }}><Gamepad2 size={18} /></button>}
      {!IS_ITCH && <nav className="footer-legal" aria-label="Informations légales">
        {legalSections.map((section) => <a key={section.key} href={section.path}>{section.label}</a>)}
      </nav>}
      <p>Créé par <a href="https://www.malbroye.fr" target="_blank" rel="noopener noreferrer">Malbroye Studio</a> · Florian Diart</p>
    </footer>}
    {showingHome && !leaderboardOpen && appUpdatedLabel && (
      <button type="button" className="version-pill is-floating" onClick={() => setWhatsNew(true)} title="Voir les nouveautés">
        <Clock3 size={14} aria-hidden="true" />
        <span>
          <strong>{appUpdatedLabel}</strong>
          <small>{relativeAge}</small>
        </span>
      </button>
    )}
    {['create', 'prepare', 'arcade'].includes(modal) && <Modal close={close} className="creator-modal" title={isArcadeSetup ? 'Snake des potes' : inOnlineLobby ? 'Choisir le prochain jeu' : isSetup ? (pickMode ? 'Choisir un jeu' : 'Créer une partie') : 'Inviter des gens'}><form className="modal-form creator-form" onSubmit={enterFromModal}>
      {isSetup && pickMode && <div className="mode-picker-wrap">
        <p className="field-note">Choisis ton jeu — tu pourras régler la partie juste après.</p>
        <div className="mode-picker">
          {GAME_MODES.map(({ id, title, desc, Icon }) => {
            const isNew = NEW_GAME_MODES.has(id) && !(Number(account.seenQuestions?.[`mode:${id}`]) > 0)
            return <button
              type="button"
              className={'mode-picker-card' + (isNew ? ' is-new' : '')}
              key={id}
              onClick={() => { setPrepareMode(id); setPickMode(false) }}
            >
              {isNew && <span className="mode-new-pill">Nouveau</span>}
              <span className="mode-picker-icon"><Icon size={18} /></span>
              <span className="mode-picker-copy"><strong>{title}</strong><small>{desc}</small></span>
              <span className="mode-picker-count">{modeLabels[id]}</span>
            </button>
          })}
        </div>
      </div>}
      {isSetup && !pickMode && <button type="button" className="creator-mode-head" onClick={() => setPickMode(true)}>
        <span className="creator-mode-icon"><currentMode.Icon size={16} /></span>
        <span className="creator-mode-copy"><strong>{currentMode.title}</strong><small>{modeLabels[prepareMode]}</small></span>
        <span className="creator-mode-change"><Shuffle size={13} /> Changer de jeu</span>
      </button>}
      {!pickMode && <>

      <div className="creator-body">
      {isSetup && !inOnlineLobby && IS_ONLINE && <div className="creator-field">
        <span className="creator-label">Avec qui ?</span>
        <div className="creator-pair">
          <button type="button" className="creator-choice" aria-pressed={playWith === 'friends'} onClick={() => setPlayWith('friends')}>
            <Users size={16} />
            <span><strong>Entre amis</strong><small>Salon avec code à partager</small></span>
          </button>
          <button type="button" className="creator-choice" aria-pressed={playWith === 'solo'} onClick={() => setPlayWith('solo')}>
            <Gamepad2 size={16} />
            <span><strong>En solo</strong><small>Partie rapide contre les bots</small></span>
          </button>
        </div>
      </div>}

      {isQuizSetup && <div className="creator-fields">
        <div className="creator-field">
          <span className="creator-label">Thèmes</span>
          <p className="field-note">Un clic sélectionne un thème, un second clic le retire. Plusieurs thèmes se mélangent.</p>
          <div className="creator-chips creator-theme-list">
            <button type="button" className="creator-chip creator-theme-card" aria-pressed={soloThemes.length === 0} onClick={() => setSoloThemes([])}>
              <span className="creator-theme-icon"><Shuffle size={16} /></span>
              <span className="creator-theme-copy"><strong>Tous les thèmes</strong><small>{allQuizCount} questions</small></span>
            </button>
            {themeOptions.map((theme) => {
              const count = questionCounts[theme.id] ?? 0
              const selected = soloThemes.includes(theme.id)
              return <button
                type="button"
                className="creator-chip creator-theme-card"
                key={theme.id}
                aria-pressed={selected}
                onClick={() => toggleSoloTheme(theme.id)}
              >
                <span className="creator-theme-icon"><CategoryIcon category={theme} size={16} /></span>
                <span className="creator-theme-copy"><strong>{theme.name}</strong><small>{count} question{count > 1 ? 's' : ''}</small></span>
                {selected && <span className="creator-theme-check" aria-hidden="true"><Check size={14} /></span>}
              </button>
            })}
          </div>
          <p className="field-note">Sélection : {soloThemes.length ? soloThemes.map((id) => themeOptions.find((theme) => theme.id === id)?.name ?? id).join(' + ') : 'tous les thèmes'} ({soloThemes.length ? questionPool(soloThemes, [], [], false).length : allQuizCount} questions)</p>
        </div>

        <div className="creator-inline-grid">
          <div className="creator-field">
            <span className="creator-label">Questions</span>
            <div className="creator-pills">
              {counts.map((count) => <button key={count} type="button" className="creator-pill" aria-pressed={quizTotal === count} onClick={() => setQuizTotal(count)}>{count}</button>)}
            </div>
          </div>
          <div className="creator-field">
            <span className="creator-label">Chrono</span>
            <div className="creator-pills">
              {durations.map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={quizDuration === seconds} onClick={() => setQuizDuration(seconds)}>{seconds} s</button>)}
            </div>
          </div>
        </div>

        <details className="creator-advanced">
          <summary><span>Options avancées</span><ChevronDown size={15} /></summary>
          <div className="creator-advanced-body">
            <SpeedBonusSetting enabled={quizSpeedBonus} onChange={setQuizSpeedBonus} />
            <label className="speed-setting">
              <Pencil size={18} aria-hidden="true" />
              <span><strong>Réponse libre</strong><small>Écrire la réponse avant le QCM.</small></span>
              <input type="checkbox" checked={quizTyped} onChange={(event) => setQuizTyped(event.target.checked)} />
            </label>
          </div>
        </details>
      </div>}

      {isPersonalitySetup && <PersonalitySetup testId={personalityTest} setTestId={setPersonalityTest} />}
      {isArcadeSetup && <><p>{inOnlineLobby ? 'Prépare Snake pour ton groupe de 2 ou 3 joueurs.' : 'Une arène en ligne pour 2 ou 3 potes. Partage le code du salon pour les inviter.'}</p>{!inOnlineLobby && <p className="field-note">Les pseudos Axel, Mathis et Flo chargent vos têtes de l’accueil. Tu peux aussi ajouter ta photo dans le profil.</p>}</>}
      {isBlindTestSetup && <BlindTestSetup selected={blindSelection} setSelected={setBlindSelection} total={blindTotal} setTotal={setBlindTotal} duration={blindDuration} setDuration={setBlindDuration} clip={blindClip} setClip={setBlindClip} clipSeconds={blindClipSeconds} setClipSeconds={setBlindClipSeconds} midStart={blindMidStart} setMidStart={setBlindMidStart} decade={blindDecade} setDecade={setBlindDecade} />}
      {isRentSetup && <RentGuessSetup total={rentTotal} setTotal={setRentTotal} duration={rentDuration} setDuration={setRentDuration} available={rentAvailable} markets={rentAvailableMarkets} market={rentMarket} setMarket={setRentMarket} battle={rentBattle} setBattle={setRentBattle} />}
      {isGeoSetup && <GeoGuessSetup total={geoTotal} setTotal={setGeoTotal} duration={geoDuration} setDuration={setGeoDuration} map={geoMap} setMap={setGeoMap} allowSearch={geoAllowSearch} setAllowSearch={setGeoAllowSearch} />}
      {isBacSetup && <BacSetup rounds={bacRounds} setRounds={setBacRounds} duration={bacDuration} setDuration={setBacDuration} blitz={bacBlitz} setBlitz={setBacBlitz} />}
      {isBombSetup && <BombSetup mode={bombMode} setMode={setBombMode} lives={bombLives} setLives={setBombLives} duration={bombDuration} setDuration={setBombDuration} />}
      {isFillSetup && <FillSetup rounds={fillRounds} setRounds={setFillRounds} duration={fillDuration} setDuration={setFillDuration} />}
      {isLyricsSetup && <LyricsSetup rounds={lyricsRounds} setRounds={setLyricsRounds} duration={lyricsDuration} setDuration={setLyricsDuration} />}
      {isHangmanSetup && <HangmanSetup rounds={hangmanRounds} setRounds={setHangmanRounds} revealEvery={hangmanRevealEvery} setRevealEvery={setHangmanRevealEvery} category={hangmanCategory} setCategory={setHangmanCategory} />}
      {isPriceSetup && <RentGuessSetup total={rentTotal} setTotal={setRentTotal} duration={rentDuration} setDuration={setRentDuration} available={rentPoolSize('items')} markets={rentAvailableMarkets.filter((market) => market.id === 'items')} market={'items'} setMarket={() => {}} battle={false} setBattle={() => {}} />}
      {isIntrusSetup && <div className="creator-fields">
        <p className="field-note">Quatre éléments s’affichent, un seul n’a rien à faire avec les autres. Repère-le le plus vite possible ! {questionCounts.intrus ?? 0} séries disponibles.</p>
        <div className="creator-inline-grid">
          <div className="creator-field">
            <span className="creator-label">Manches</span>
            <div className="creator-pills">
              {counts.map((count) => <button key={count} type="button" className="creator-pill" aria-pressed={quizTotal === count} onClick={() => setQuizTotal(count)}>{count}</button>)}
            </div>
          </div>
          <div className="creator-field">
            <span className="creator-label">Chrono</span>
            <div className="creator-pills">
              {durations.map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={quizDuration === seconds} onClick={() => setQuizDuration(seconds)}>{seconds} s</button>)}
            </div>
          </div>
        </div>
      </div>}
      {isPixelSetup && <div className="creator-fields">
        <p className="field-note">Une image très pixélisée se dépixélise au fil du chrono. Réponds avant les autres pour marquer un maximum de points ! {questionCounts.pixel ?? 0} images disponibles.</p>
        <div className="creator-inline-grid">
          <div className="creator-field">
            <span className="creator-label">Manches</span>
            <div className="creator-pills">
              {counts.map((count) => <button key={count} type="button" className="creator-pill" aria-pressed={quizTotal === count} onClick={() => setQuizTotal(count)}>{count}</button>)}
            </div>
          </div>
          <div className="creator-field">
            <span className="creator-label">Chrono</span>
            <div className="creator-pills">
              {durations.map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={quizDuration === seconds} onClick={() => setQuizDuration(seconds)}>{seconds} s</button>)}
            </div>
          </div>
        </div>
      </div>}
      {isLogosSetup && <div className="creator-fields">
        <p className="field-note">Un logo ou une marque connue s’affiche : retrouve son nom le plus vite possible ! {questionCounts.logos ?? 0} logos disponibles.</p>
        <div className="creator-field">
          <span className="creator-label">Difficulté</span>
          <div className="creator-pair">
            <button type="button" className="creator-choice" aria-pressed={logosHardcore} onClick={() => setLogosHardcore(true)}>
              <Award size={16} />
              <span><strong>Mode Hardcore</strong><small>Logo zoomé avec lignes masquées</small></span>
            </button>
            <button type="button" className="creator-choice" aria-pressed={!logosHardcore} onClick={() => setLogosHardcore(false)}>
              <Eye size={16} />
              <span><strong>Mode Normal</strong><small>Logo complet sans masquage</small></span>
            </button>
          </div>
        </div>
        <div className="creator-inline-grid">
          <div className="creator-field">
            <span className="creator-label">Manches</span>
            <div className="creator-pills">
              {counts.map((count) => <button key={count} type="button" className="creator-pill" aria-pressed={quizTotal === count} onClick={() => setQuizTotal(count)}>{count}</button>)}
            </div>
          </div>
          <div className="creator-field">
            <span className="creator-label">Chrono</span>
            <div className="creator-pills">
              {durations.map((seconds) => <button key={seconds} type="button" className="creator-pill" aria-pressed={quizDuration === seconds} onClick={() => setQuizDuration(seconds)}>{seconds} s</button>)}
            </div>
          </div>
        </div>
      </div>}
      {modal === 'create' && <p className="field-note">Crée un salon avec un code à 3 lettres pour enchaîner les parties entre amis.</p>}
      </div>

      {!inOnlineLobby && <div className="creator-pseudo-bar">
        <button type="button" className="home-avatar-btn" onClick={openProfile} title="Personnaliser mon profil" aria-label="Personnaliser mon profil">
          <PlayerAvatar player={profile} />
        </button>
        <label className="sr-only" htmlFor="creator-name">Ton pseudo</label>
        <input id="creator-name" autoFocus={modal === 'create'} autoComplete="nickname" placeholder="Ton pseudo…" required maxLength={20} value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} />
        <button type="button" className="icon-button home-profile-edit" onClick={openProfile} title="Personnaliser mon profil" aria-label="Personnaliser mon profil"><Pencil size={15} /></button>
      </div>}

      <ErrorText>{game.error}</ErrorText>
      <button className="button primary w-full justify-center creator-submit" disabled={game.busy || photoBusy || game.reconnecting || (isBlindTestSetup && !blindSelection.length) || (isRentSetup && rentAvailable === 0) || (isPriceSetup && rentPoolSize('items') === 0)}>
        {isArcadeSetup ? <Gamepad2 size={18} /> : isPersonalitySetup ? <HeartHandshake size={18} /> : isBlindTestSetup ? <Disc3 size={18} /> : isBacSetup ? <PenLine size={18} /> : isHangmanSetup ? <Puzzle size={18} /> : isIntrusSetup ? <Eye size={18} /> : isPixelSetup ? <LayoutGrid size={18} /> : isLogosSetup ? <Award size={18} /> : isRentSetup || isPriceSetup ? <Banknote size={18} /> : isGeoSetup ? <Compass size={18} /> : <Play size={18} fill="currentColor" />}
        {game.busy ? 'Connexion…'
          : inOnlineLobby ? 'Valider ce jeu'
          : isArcadeSetup ? 'Créer l’arène'
          : modal === 'create' || playWith === 'friends' ? 'Créer le salon'
          : 'Lancer en solo'}
        <ArrowRight size={17} />
      </button>
      </>}
    </form></Modal>}
    {modal === 'speech' && <Modal close={close} title="Lecture vocale"><SpeechSettings speech={speech} /></Modal>}
    {modal === 'support' && <Modal close={close} title="Soutenir La Bande de Quiz">
      <div className="support-modal">
        <p>Le site reste gratuit pour tout le monde, mais je l’héberge à mes frais et j’ai besoin de soutien pour le faire vivre et continuer à ajouter des modes de jeu. Chaque don compte, dès 1 €. Merci ! 💛</p>
        {donationThanks && <p className="support-thanks-banner" role="status">{donationThanks}</p>}
        <div className="support-pay-options">
          <div className="support-card-box">
            <div className="support-amount-row">
              {[1, 5, 10, 25].map((value) => (
                <button key={value} type="button" className={'support-amount-pill' + (Number(donationAmount) === value ? ' is-active' : '')} onClick={() => setDonationAmount(String(value))}>{value} €</button>
              ))}
            </div>
            {Number(donationAmount) >= 10 && <label className="support-link-field">
              <span>🔗 Lien à mettre en avant (optionnel)</span>
              <input type="url" inputMode="url" placeholder="https://mon-site.fr" value={donorLink} onChange={(event) => setDonorLink(event.target.value)} />
              <small>Affiché sur ton profil (à côté de tes rôles) uniquement après validation par l’admin.</small>
            </label>}
            <div className="support-stripe-row">
              <label className="sr-only" htmlFor="donation-amount">Montant du don (€)</label>
              <input id="donation-amount" type="number" inputMode="decimal" min="1" max="1000" step="0.5" value={donationAmount} onChange={(event) => setDonationAmount(event.target.value)} />
              <button type="button" className="button support-pay-stripe" onClick={donateByCard} disabled={donationBusy || !Number(donationAmount) || Number(donationAmount) < 1}>
                {donationBusy ? 'Redirection…' : '💳 Payer par carte'}
              </button>
            </div>
            <div className="support-centime">
              <button type="button" className="support-centime-btn" onClick={handleCentime}>🪙 Clin d’œil symbolique (1 centime)</button>
              <small>1 centime n’apporte rien (rien n’est débité), mais c’est gentil — un seul par 24 h. Le vrai don minimum est de 1 €.</small>
              {centimeNotice && <p className="support-centime-notice" role="status">{centimeNotice}</p>}
            </div>
            <p className="field-note support-fee-note">Minimum 1 € par don. Paiement sécurisé par Stripe : les frais de carte (~1,5 % + 0,25 €) sont ajoutés automatiquement, ta carte est débitée du don + frais et le site reçoit ton montant net.</p>
            {Number(donationAmount) >= 5 && <p className="field-note support-perk-note">
              {Number(donationAmount) >= 10
                ? '💎 Ton badge Top donateur et ta place dans le classement seront activés manuellement sous 24 h à 48 h selon mes disponibilités.'
                : '💖 Ton badge donateur sera activé manuellement sous 24 h à 48 h selon mes disponibilités.'}
            </p>}
            {donationError && <ErrorText>{donationError}</ErrorText>}
            <a
              href={Number(donationAmount) >= 1 ? `${DONATION_LINKS.paypal}/${Number(donationAmount)}EUR` : DONATION_LINKS.paypal}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handlePaypalClick}
              className="button support-pay-link support-pay-paypal"
            >
              🅿️ Payer par PayPal {Number(donationAmount) >= 1 ? `(${Number(donationAmount)} €)` : ''}
              <small>Compte ou carte via PayPal</small>
            </a>
            {paypalStepOpen && (
              <div className="support-paypal-confirm">
                <small>Tu viens d’envoyer ton don sur PayPal ? Confirme ton adresse e-mail PayPal pour recevoir ton badge plus vite :</small>
                <div className="support-paypal-confirm-row">
                  <input
                    type="email"
                    placeholder="Ton email PayPal…"
                    value={paypalEmailInput}
                    onChange={(event) => setPaypalEmailInput(event.target.value)}
                  />
                  <button type="button" className="button primary small" onClick={confirmPaypalDonation} disabled={paypalBusy}>
                    {paypalBusy ? 'Envoi…' : '✅ J’ai payé'}
                  </button>
                </div>
                {paypalNotice && <p className="support-paypal-notice" role="status">{paypalNotice}</p>}
              </div>
            )}
          </div>
        </div>
        <ul className="support-tiers">
          {[
            { amount: 1, perk: 'Un énorme merci, ça aide déjà à payer l’hébergement' },
            { amount: 5, perk: '💖 Badge donateur à côté de ton pseudo' },
            { amount: 10, perk: '💎 Badge Top donateur + visible dans le classement des donateurs' },
            { amount: 25, perk: '💎 Tout ça + badge custom sur-mesure (à venir)' },
          ].map(({ amount, perk }) => (
            <li key={amount} className="support-tier-row">
              <strong>{amount} €</strong><span>{perk}</span>
            </li>
          ))}
        </ul>
        <p className="field-note">Dès 5 € : badge donateur 💖. Dès 10 € : badge Top donateur 💎 et place dans le classement des donateurs (les premiers à avoir soutenu en tête). Ces avantages sont activés <strong>manuellement sous 24 h à 48 h</strong> selon mes disponibilités. Pense à indiquer l’adresse e-mail de ton compte Google après ton don.</p>
        <p className="field-note support-legal-note">En soutenant le site, tu acceptes les <a href={apiUrl('/cgv')} target="_blank" rel="noopener noreferrer">conditions de vente</a> (participation à l’activité de Malbroye Studio, <strong>sans reçu fiscal</strong>). Un souci de paiement ? <a href={apiUrl('/contact')} target="_blank" rel="noopener noreferrer">Écris-nous</a>.</p>
      </div>
    </Modal>}
    {modal === 'settings' && <Modal close={close} title="Options"><SettingsPanel settings={settingsState.settings} update={settingsState.update} reset={settingsState.reset} /></Modal>}
    {modal === 'leave' && <Modal close={close} title={onlineHost ? 'Fermer le salon ?' : 'Quitter la partie ?'}>
      <p className="modal-message">{onlineHost ? 'Tous les joueurs seront renvoyés à l’accueil.' : 'Tu vas retourner à l’accueil.'}</p>
      <ErrorText>{game.error}</ErrorText>
      <div className="flex flex-wrap gap-3"><button className="button secondary" onClick={close} disabled={game.leaving}>Rester</button><button className="button primary" onClick={leave} disabled={game.leaving}>{onlineHost ? 'Fermer le salon' : 'Quitter'}</button></div>
    </Modal>}
    {modal === 'local-profile' && <Modal close={closeLocalProfile} title="Mon profil">
      <div className="local-profile">
        <p className="field-note">Choisis ton avatar. Ton pseudo se modifie dans la barre de création.</p>
        <div className="local-avatar-grid">
          {avatars.map((avatar) => <button key={avatar} type="button" className="local-avatar-choice" aria-pressed={profile.avatar === avatar} onClick={() => setProfile({ ...profile, avatar, photo: undefined })}><span aria-hidden="true">{avatar}</span></button>)}
        </div>
        <button type="button" className="button primary w-full justify-center" onClick={closeLocalProfile}>C’est bon</button>
      </div>
    </Modal>}
    {modal === 'account' && <Modal close={close} title="Mon profil & classement" className="account-modal"><AccountPanel account={account} /></Modal>}
    {modal === 'profile' && account.session && <Backdrop onClose={close} label="Personnaliser mon profil" cardClassName="profile-editor-modal">
      <ProfileEditor account={account} player={account.session.player} onClose={close} onSaved={() => {}} />
    </Backdrop>}
    {modal === 'roles' && <Modal close={close} title="Design des rôles" className="roles-modal"><RolesDesigner account={account} /></Modal>}
    {modal === 'rooms' && <Modal close={close} title="Salons ouverts"><OpenRooms game={game} profile={profile} onClose={() => setModal('')} /></Modal>}
    {adminJumpOpen && state?.local && <Modal close={() => setAdminJumpOpen(false)} title="Admin QA · Aller à une question (F2)" className="creator-modal">
      <div className="admin-f2-box">
        {state.question && (
          <div className="admin-f2-current">
            <strong>Actuelle : {state.question.id}</strong>
            {state.question.media?.url && <small>{state.question.media.url}</small>}
          </div>
        )}
        <div className="admin-f2-bar">
          <input
            type="search"
            autoFocus
            value={adminJumpQuery}
            onChange={(e) => setAdminJumpQuery(e.target.value)}
            placeholder="Filtrer par marque, texte ou id (ex: logo-42)…"
          />
          <button type="button" className="button primary small" onClick={() => { game.action({ type: 'admin-jump' }); setAdminJumpOpen(false) }}>
            Suivante <ChevronRight size={15} />
          </button>
        </div>
        <div className="admin-f2-list">
          {questionPool(state.settings?.themes ?? [], state.settings?.blindGenres ?? [], state.settings?.adultCountries ?? [], state.settings?.adultFamousOnly, state.settings?.blindDecade)
            .filter((q) => {
              const needle = adminJumpQuery.trim().toLowerCase()
              if (!needle) return true
              const ans = q.choices?.[q.answer] ?? ''
              return q.id.toLowerCase().includes(needle) || String(q.prompt ?? '').toLowerCase().includes(needle) || String(ans).toLowerCase().includes(needle) || String(q.media?.url ?? '').toLowerCase().includes(needle)
            })
            .slice(0, 60)
            .map((q) => {
              const label = q.category === 'logos' || q.pixel ? (q.choices?.[q.answer] ?? q.id) : (q.prompt || q.choices?.[q.answer] || q.id)
              return (
                <button
                  type="button"
                  key={q.id}
                  className="admin-f2-item"
                  onClick={() => { game.action({ type: 'admin-jump', questionId: q.id }); setAdminJumpOpen(false) }}
                >
                  <span className="admin-f2-id">{q.id}</span>
                  <strong>{label}</strong>
                  {q.media?.url && <small>{q.media.url}</small>}
                </button>
              )
            })}
        </div>
      </div>
    </Modal>}
    {whatsNew && <Modal close={closeWhatsNew} title="Nouveautés" className="whats-new-modal">
      <div className="whats-new">
        <div className="whats-new-hero"><span className="whats-new-icon"><Sparkles size={24} /></span><div><strong>Grosse mise à jour · Nouveaux modes &amp; Blind Test XXL !</strong><p>De nouveaux jeux rapides entre potes, 9 playlists musicales ajoutées, des bruits d’interface et une foule d’améliorations.</p></div></div>
        <ul>
          <li><Bomb size={20} aria-hidden="true" /><div><strong>La Bombe / Mot Rapide</strong><span>Une syllabe ou un thème s’affiche : trouve un mot valide avant l’explosion pour passer la bombe ! L’hôte peut valider ou refuser chaque mot (-1 vie).</span></div></li>
          <li><MessageSquareQuote size={20} aria-hidden="true" /><div><strong>Complète la Phrase</strong><span>Une phrase absurde à trous s’affiche : écris ta meilleure chute puis votez tous ensemble pour la plus drôle.</span></div></li>
          <li><Disc3 size={20} aria-hidden="true" /><div><strong>Blind Test · +9 catégories (3 046 titres)</strong><span>Rap US, R&amp;B &amp; Soul, Metal, Reggae, Latino, K-Pop, Disney, Anime et Jeux Vidéo ! La musique continue en phase d’attente avec contrôles play/pause/avance pour l’hôte.</span></div></li>
          <li><PenLine size={20} aria-hidden="true" /><div><strong>Petit Bac · Tirage casino</strong><span>Animation roulette des lettres sans répétition, suivi de 6 catégories à remplir avant la fin du chrono.</span></div></li>
          <li><Banknote size={20} aria-hidden="true" /><div><strong>Le Juste Prix (300 objets) · Pixel · L’Intrus</strong><span>Base enrichie en français, zoom réglable, suivi des questions déjà vues et stats détaillées par mode.</span></div></li>
          <li><Volume2 size={20} aria-hidden="true" /><div><strong>Bruits d’interface &amp; confort</strong><span>Sons légers au survol, clic et en partie (réglables dans Options), pop-up quand un joueur quitte le groupe et date de dernière mise à jour en bas à droite.</span></div></li>
        </ul>
        <button className="button primary w-full justify-center" onClick={closeWhatsNew}>Découvrir <ArrowRight size={18} /></button>
      </div>
    </Modal>}
    {reportTarget && <ReportModal account={account} target={reportTarget} onClose={() => setReportTarget(null)} />}
    {needsAdultGate && <AgeGate onContinue={acceptAdult} onLeave={refuseAdult} leaving={game.leaving} />}
  </>
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error('Erreur UI attrapée :', error, info) }
  render() {
    if (this.state.error) {
      return <div style={{ minHeight: '100vh', display: 'grid', alignContent: 'center', gap: '14px', padding: '24px', background: '#0f0f12', color: '#f4f2f7', fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ fontSize: '22px' }}>Oups, une erreur est survenue</h1>
        <p style={{ opacity: .75, maxWidth: '60ch' }}>{String(this.state.error?.message || this.state.error)}</p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => location.reload()} style={{ padding: '10px 16px', borderRadius: '8px', border: '1px solid #3a3a44', background: '#1b1b22', color: '#fff', cursor: 'pointer' }}>Réessayer</button>
          <button type="button" onClick={() => { try { localStorage.removeItem('qc-account') } catch { /* ignore */ } location.reload() }} style={{ padding: '10px 16px', borderRadius: '8px', border: '1px solid #3a3a44', background: '#1b1b22', color: '#fff', cursor: 'pointer' }}>Se déconnecter et recharger</button>
        </div>
      </div>
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>)
