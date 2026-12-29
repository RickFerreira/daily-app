# Modelo de dados: ajustes pós-uso (migração 2)

## Alterações
- `issues.tipo TEXT NOT NULL DEFAULT 'issue'`: `'issue'` (com link) ou `'atividade'` (sem link). A coluna `parallel` continua no banco, mas não é mais usada.
- `issues.estimate_min` passa a significar "tempo planejado total" (o nome da coluna é mantido).

## Novas tabelas

### plans (itens planejados do dia)
| coluna | tipo | |
|---|---|---|
| id | INTEGER PK | |
| day | TEXT | yyyy-MM-dd |
| inicio | TEXT | HH:mm |
| fim | TEXT NULL | HH:mm opcional |
| titulo | TEXT | vazio quando usa o título da tarefa |
| issue_id | INTEGER NULL | FK issues (SET NULL) |
| lembrar_min | INTEGER NULL | minutos antes; NULL = sem lembrete |
| done | INTEGER | 0/1 |
| created_at | INTEGER | |

### clock (batidas de ponto)
| coluna | tipo | |
|---|---|---|
| id | INTEGER PK | |
| day | TEXT | yyyy-MM-dd |
| entrada | INTEGER | ms |
| saida | INTEGER NULL | ms; NULL = ainda dentro |

## Dados
- Lembretes padrão: `visao` 20→45 min, `alongamento` 75→90, `postura` 45→60 (só se ainda estiverem no valor antigo; a postura também é ligada); `respirar` é removido.

## Configurações novas (JSON em settings)
- `jornadaMin` (480), `autoPonto` (true), `coffee: { minutes: 15, horarios: [] }`.
