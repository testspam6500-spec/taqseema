import { integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const squads = sqliteTable("squads", {
  id: text("id").primaryKey(),
  manager: text("manager").notNull(),
  title: text("title").notNull(),
});

export const matches = sqliteTable("matches", {
  squad: text("squad").notNull().references(() => squads.id),
  round: integer("round").notNull(),
  field: text("field").notNull(),
  photo: integer("photo").notNull(),
  starts: integer("starts").notNull(),
  zone: text("zone").notNull(),
  capacity: integer("capacity").notNull(),
  joke: integer("joke").notNull(),
  blue: integer("blue"),
  white: integer("white"),
}, table => [primaryKey({columns: [table.squad, table.round]})]);

export const ballots = sqliteTable("ballots", {
  squad: text("squad").notNull().references(() => squads.id),
  round: integer("round").notNull(),
  member: text("member").notNull(),
  name: text("name").notNull(),
  normalized: text("normalized").notNull(),
  answer: text("answer", { enum: ["yes", "maybe", "no"] }).notNull(),
  rating: integer("rating"),
  created: integer("created").notNull(),
}, table => [
  primaryKey({columns: [table.squad, table.round, table.member]}),
  uniqueIndex("unique_name").on(table.squad, table.round, table.normalized),
]);
