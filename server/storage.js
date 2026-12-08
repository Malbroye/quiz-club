import { DatabaseSync } from 'node:sqlite'

export function openStorage(filename) {
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      snapshot TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      questions TEXT NOT NULL
    );
  `)
  const save = db.prepare('INSERT INTO rooms (code, snapshot) VALUES (?, ?) ON CONFLICT (code) DO UPDATE SET snapshot = excluded.snapshot')
  const remove = db.prepare('DELETE FROM rooms WHERE code = ?')
  const saveHistoryRow = db.prepare('INSERT INTO history (id, questions) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET questions = excluded.questions')
  const loadHistoryRow = db.prepare('SELECT questions FROM history WHERE id = 1')
  return {
    load() {
      return db.prepare('SELECT snapshot FROM rooms').all().map(({ snapshot }) => {
        const { room, tokens, away } = JSON.parse(snapshot)
        room.players = new Map(room.players)
        room.ranking = room.ranking.map((id) => room.players.get(id))
        if (room.round) room.round.entries = new Map(room.round.entries)
        if (room.rents?.round) room.rents.round.entries = new Map(room.rents.round.entries)
        const disconnected = new Map(away)
        for (const player of room.players.values()) {
          player.connected = false
          if (!disconnected.has(player.id)) disconnected.set(player.id, Date.now())
        }
        return { room, tokens: new Map(tokens), sockets: new Map(), away: disconnected }
      })
    },
    loadHistory() {
      try { return JSON.parse(loadHistoryRow.get()?.questions ?? '[]') } catch { return [] }
    },
    saveHistory(questions) {
      try { saveHistoryRow.run(JSON.stringify(questions)) } catch { /* noop */ }
    },
    save({ room, tokens, away }) {
      const snapshot = {
        room: {
          ...room,
          players: [...room.players],
          ranking: room.ranking.map(({ id }) => id),
          round: room.round && { ...room.round, entries: [...room.round.entries] },
          rents: room.rents && {
            ...room.rents,
            round: room.rents.round && { ...room.rents.round, entries: [...room.rents.round.entries] },
          },
        },
        tokens: [...tokens],
        away: [...away],
      }
      save.run(room.code, JSON.stringify(snapshot))
    },
    remove(code) { remove.run(code) },
  }
}
