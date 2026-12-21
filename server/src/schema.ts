import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per game (in progress or finished). The full game state is a
// JSON document the client owns; summary columns power the history list.
export const matches = sqliteTable("matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  status: text("status", { enum: ["playing", "finished"] }).notNull(),
  player1: text("player1").notNull(),
  player2: text("player2").notNull(),
  spanStart: integer("span_start").notNull(),
  mode: text("mode"),
  leagues: text("leagues"),
  teamSize: integer("team_size"),
  winner: text("winner"),
  score1: integer("score1"),
  score2: integer("score2"),
  state: text("state").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Manager-mode careers (Tight Margins: The Long Haul). Separate from
// duel matches; full career state is a client-owned JSON document.
export const careers = sqliteTable("careers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  managerName: text("manager_name").notNull(),
  club: text("club").notNull(),
  season: integer("season").notNull(),
  state: text("state").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
