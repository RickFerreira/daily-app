# ⚡ Daily Companion

App de desktop que acompanha o dia do dev: conta o tempo de cada issue, lembra das reuniões, monta o `/status` da daily pronto para copiar no Discord e cuida da saúde com lembretes de água, visão e alongamento.

Não usa IA e não acessa nada de fora: só o que você informa, mais a data e a hora. Os dados ficam num SQLite no seu computador, sem login e sem servidor.

## O que ele faz

- **Tarefas com cronômetro.** Uma tarefa pode ser uma **issue** (cole o link; o número é detectado, o módulo você escolhe) ou uma **atividade** sem link (code review, estudo, suporte). Ao dar play com outra coisa rodando, o app pergunta: *pausar a atual* ou *manter em paralelo*.
- **Tempo planejado.** Diga quanto quer dedicar a uma tarefa e acompanhe numa barra o que já foi e quanto falta. Um aviso aparece quando chegar lá.
- **Planejamento do dia.** Agende o que pretende fazer (com ou sem horário de fim) e receba um lembrete na hora ou alguns minutos antes. Se o item estiver ligado a uma tarefa, o lembrete oferece dar play.
- **Seu dia em faixas.** Ponto, planejado, reuniões e tempo registrado lado a lado; clique num bloco para ver os detalhes.
- **Ponto e jornada.** Bata entrada e saída (ou deixe o play bater sozinho). Defina a jornada (8h, 6h, 4h…) e veja a **saída prevista**, que se ajusta se você entrar mais tarde ou voltar tarde do almoço.
- **Assistente de status.** Percentual (slider), categoria (cartões), minutos (calculados pelas sessões, com ajuste), atividades, impedimento e datas (mini calendário). No fim, **Copiar comando /status completo**: cole no Discord e o bot preenche tudo. Também dá para copiar campo a campo (`Ctrl+Alt+C` copia o próximo).
- **Status parcial ou no fim do dia.** Minutos já enviados nunca são contados de novo. O que não foi enviado continua pendente nos dias seguintes, e o bom dia avisa.
- **Reuniões.** "Daily começando, vai participar?": entre pausando a tarefa (ela volta sozinha no fim) ou mantendo-a em paralelo. O status da reunião já vem preenchido.
- **Resumos do dia e da semana.** Tudo o que você fez, com tempo, percentual e o que escreveu nos status. Atualiza sozinho e copia num clique, para a daily ou para a weekly.
- **Saúde.** Água, visão (20-20-20, a cada 45 min), alongamento (1h30), postura (1h), caminhada e lembretes personalizados. As pausas guiadas só começam quando você clica e tocam um som diferente ao terminar.
- **Pausa para o café.** Duração e horários configuráveis: pausa o cronômetro, retoma depois e conta como descanso de visão, alongamento, postura e caminhada.
- **Foco.** Pomodoro, 52/17 e Flowtime. Durante o foco os lembretes ficam guardados e aparecem juntos em cada intervalo.
- **Histórico, estatísticas e CSV.** Também exporta e importa as configurações para passar a um colega.

## Instalar (para quem só quer usar)

Baixe o instalador na página de releases:

- **Linux:** `daily-companion-<versão>.AppImage` (dê permissão de execução) ou `.deb`

O app fica na bandeja do sistema. Fechar a janela só a esconde; para sair de verdade, use **Sair** no menu da bandeja.

## Desenvolvimento

```bash
npm install        # também recompila o better-sqlite3 para o Electron
npm run dev        # app em modo desenvolvimento
npm test           # testes (vitest) da lógica de tempo, agenda e formato do status
npm run typecheck
npm run lint
```

### Testar lembretes sem esperar o horário

Duas variáveis de ambiente ajudam nos testes:

- `DAILY_FAKE_NOW="2026-12-28T08:58"` faz o app começar nesse horário (e o tempo segue andando a partir dele).
- `DAILY_USER_DATA=./.devdata` usa uma pasta de dados separada, sem misturar com os seus dados reais.

```bash
npm run dev:fake
```

### Gerar instaladores

```bash
npm run build:linux   # AppImage + deb em dist/
npm run build:win     # nsis (melhor rodar no Windows por causa do better-sqlite3 nativo)
```

## Como o projeto é mantido (SDD)

Este repositório segue **Spec-Driven Development**: toda mudança de comportamento começa numa especificação, e o código vem depois.

- `.specify/memory/constitution.md`: os princípios do projeto (local e sem IA, formato do bot como contrato, tempo por sessões…)
- `specs/NNN-nome/`: `spec.md` (o quê e por quê), `plan.md` (como), `data-model.md` (mudanças no banco) e `tasks.md` (lista marcável)
- `.specify/templates/`: modelos para uma nova spec
- `CLAUDE.md` / `AGENTS.md`: guia para agentes de IA que trabalharem no código

Para propor algo novo: copie os modelos para `specs/00X-sua-ideia/`, descreva o problema e os critérios de aceite, e só então implemente.

## Arquitetura

```
src/
  shared/     tipos, presets do bot, formato do status, minutos, agendador, jornada e resumos (lógica pura, testada)
  main/       Electron: banco (SQLite + migrações), cronômetro por sessões, agendador, pop-ups, bandeja, IPC
  preload/    ponte tipada (window.api), gerada a partir de shared/api.ts
  renderer/   React + Tailwind: páginas, assistente de status e a janelinha de pop-up (#popup)
tests/        vitest
```

O cronômetro grava **sessões com início e fim** no banco, em vez de um contador em memória. Assim o tempo sobrevive a travamentos, e os minutos de um status são as sessões do dia que ainda não pertencem a nenhum status enviado.

## Onde ficam os dados

Num SQLite em `~/.config/Daily Companion/daily-companion.sqlite` (o caminho aparece em **Configurações → Onde ficam seus dados**). Para trocar de máquina, use **Backup completo do banco**.

## Autor

Feito por **Richard Salviano** ([github.com/RickFerreira](https://github.com/RickFerreira)) no estilo vibecoding, usando SDD.
