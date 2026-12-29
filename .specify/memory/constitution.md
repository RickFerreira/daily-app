# Constituição do Daily Companion

Princípios que valem para toda feature. Uma spec ou um plano que contrarie um deles precisa justificar a exceção na seção "Complexidade/Exceções" do plano.

## I. Local e sem IA
O app não chama serviços externos nem modelos de IA. Ele só usa o que a pessoa informa, mais a data e a hora do sistema. Os dados ficam num SQLite local (`~/.config/Daily Companion/daily-companion.sqlite`). Não existe login nem servidor.

## II. O formato do bot é contrato
Os campos, as opções e a ordem do `/status` do bot "daily" do Discord (squad, issue, modulo, percentual, categoria, minutos_dedicados, atividades, impedimento, due_date, data_daily) são a fonte da verdade. Toda mudança no formato passa por `src/shared/status.ts` e pelos testes dele.

## III. Tempo vem de sessões, nunca de contadores
Todo tempo (issues, tarefas, reuniões, ponto) é gravado como intervalo com início e fim no banco. Totais são calculados a partir deles. Minutos já enviados num status ficam ligados a ele e nunca são contados de novo.

## IV. Lógica pura e testada em `src/shared`
Regras de negócio (cálculo de minutos, agendador de lembretes, jornada, formato do status, resumos) ficam em funções puras em `src/shared`, cobertas por testes em `tests/`. O processo `main` orquestra e o `renderer` exibe.

## V. Linux primeiro
O alvo é Ubuntu/Linux (AppImage e .deb). Windows e macOS não podem quebrar o build, mas não bloqueiam entregas.

## VI. Lembrar sem atrapalhar
Lembretes respeitam o expediente, as reuniões, o modo foco e as pausas. Pop-ups são pequenos, no canto da tela, e sempre têm "fechar" ou "depois". Nenhum timer começa sem a pessoa pedir.

## VII. Interface interativa e em pt-BR
Prefira controles visuais (slider, calendário, cartões, chips) a campos de texto livre. Todo texto da interface é em português do Brasil.

## Fluxo de trabalho (SDD)
1. **Especificar:** `specs/NNN-nome/spec.md` descreve o quê e o porquê, com histórias e critérios de aceite. Não fala de tecnologia.
2. **Planejar:** `plan.md` (como fazer, arquivos afetados, decisões) e `data-model.md`, quando o banco muda.
3. **Quebrar em tarefas:** `tasks.md`, uma lista ordenada e marcável.
4. **Implementar:** seguir as tarefas e marcar `[x]`; testes de `src/shared` junto com o código.
5. **Verificar:** `npm run typecheck && npm run lint && npm test`, mais o roteiro manual da spec.

Mudanças no banco são sempre novas migrações em `src/main/db/migrations.ts` (só acrescentar no fim).

**Versão**: 1.0 · **Ratificada**: 2026-12-29
