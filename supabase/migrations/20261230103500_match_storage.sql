-- Private application storage. Only the game server connects to this schema.
create schema taqseema;
revoke all on schema taqseema from public, anon, authenticated;

create table taqseema.squads (
  id uuid primary key,
  title text not null check (char_length(title) between 1 and 32),
  manager text not null check (manager ~ '^[0-9a-f]{64}$')
);

create table taqseema.matches (
  squad uuid not null references taqseema.squads(id),
  round integer not null check (round between 1 and 1000000),
  field text not null check (char_length(field) between 1 and 55),
  photo smallint not null check (photo between 0 and 3),
  starts bigint not null check (starts > 0),
  zone text not null check (char_length(zone) between 1 and 60),
  capacity smallint not null check (capacity between 4 and 30),
  joke smallint not null check (joke >= 0),
  blue smallint check (blue between 0 and 99),
  white smallint check (white between 0 and 99),
  check ((blue is null) = (white is null)),
  primary key (squad, round)
);
create unique index one_open_round on taqseema.matches(squad) where blue is null;

create table taqseema.ballots (
  squad uuid not null,
  round integer not null,
  member text not null check (member ~ '^[0-9a-f]{64}$'),
  name text not null check (char_length(name) between 1 and 30),
  normalized text not null,
  answer text not null check (answer in ('yes', 'no')),
  rating smallint check (rating between 1 and 5),
  created bigint not null,
  primary key (squad, round, member),
  constraint unique_name unique (squad, round, normalized),
  foreign key (squad, round) references taqseema.matches(squad, round)
);

alter table taqseema.squads enable row level security;
alter table taqseema.matches enable row level security;
alter table taqseema.ballots enable row level security;
revoke all on all tables in schema taqseema from public, anon, authenticated;
