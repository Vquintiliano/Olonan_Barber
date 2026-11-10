CREATE TABLE IF NOT EXISTS agendamentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  telefone TEXT NOT NULL,
  servico TEXT NOT NULL,
  data TEXT NOT NULL,      -- AAAA-MM-DD
  hora TEXT NOT NULL,      -- HH:MM
  duracao INTEGER NOT NULL, -- minutos
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_agendamentos_data ON agendamentos (data);
