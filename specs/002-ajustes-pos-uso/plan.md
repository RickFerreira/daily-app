# Plano: ajustes pós-uso

**Spec**: `./spec.md` · **Dados**: `./data-model.md`

## Resumo da abordagem
Novas regras puras em `src/shared` (`jornada.ts` para o ponto, `summary.ts` para os resumos, extensão do `scheduler.ts` com ponto, café e itens planejados), com testes. No `main`, o `TimerEngine` ganha o modo pausar/paralelo, a pausa café e o auto-ponto; o `Scheduler` gera os pop-ups novos. No renderer: diálogo de paralelo, card de ponto, planejamento do dia, linha do tempo em faixas e página Resumos.

## Checagem da constituição
| Princípio | Atende? | Observação |
|---|---|---|
| I. Local e sem IA | ✅ | nada externo; resumos montados por regras |
| II. Formato do bot | ✅ | comando completo e campos via `status.ts`; atividade usa issue `-` |
| III. Tempo por sessões | ✅ | o ponto também é intervalo (entrada/saída) |
| IV. Lógica pura testada | ✅ | `jornada.ts`, `summary.ts` e `scheduler.ts` com testes |
| V. Linux primeiro | ✅ | build .deb/AppImage |
| VI. Lembrar sem atrapalhar | ✅ | timers só começam com clique; café e foco seguram lembretes |
| VII. Interface pt-BR | ✅ | |

## Mudanças por camada
- **shared**: `types.ts` (Plan, ClockEntry, settings novas, `tipo`), `presets.ts` (lembretes padrão), `status.ts` (linha única), `jornada.ts` (novo), `summary.ts` (novo), `scheduler.ts` (ponto, café, planos, `inWork` pelo ponto), `api.ts`.
- **main**: `db/migrations.ts` (migração 2), `db/repo.ts` (plans, clock, resumos), `timer/engine.ts` (start com modo, pausa café, auto-ponto), `scheduler/index.ts` (pop-ups novos, timers e sons), `notify/popup.ts` (`hold` durante o timer), `tray.ts` (café, ponto), `index.ts` (API).
- **renderer**: `IssueEditor` (tipo, sem paralelo, sem sugestão de módulo, tempo planejado), `IssueCard` (barra planejado), `ParallelPrompt`, `StatusWizard` (barra única, copiar comando em destaque), `DayTimeline` (faixas, legenda, detalhes), `PlanList`/`PlanEditor`, `ClockCard`, páginas `Summaries` (nova), `Today`, `Health` (sem respiração), `Settings` (jornada, café, dados, Sobre), `WeekGrid`/`WeekdayPicker` (domingo primeiro), `PopupApp` (timer e sons).

## Decisões
- **Ponto x expediente**: se houve batida hoje, "está trabalhando" = estar com entrada aberta; senão vale a agenda. Assim atrasos e almoço longo se ajustam sozinhos.
- **Fim do dia**: se há ponto, o aviso vem quando a jornada se completa; sem ponto, no fim do último bloco da agenda.
- **Café**: não bate saída (pausa curta dentro da jornada). Ao terminar, zera a contagem de visão, alongamento, postura e caminhada.
- **Foco**: os lembretes guardados são entregues quando o foco termina, o que já inclui cada pausa do pomodoro.

## Verificação
`npm run typecheck && npm run lint && npm test`; roteiro e2e em tela virtual com `DAILY_FAKE_NOW` (bom dia com ponto, paralelo, reunião mantendo a tarefa, café, item planejado, resumo); build `.deb`.
