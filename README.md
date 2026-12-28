# ⚡ Daily Companion

App de desktop que acompanha o dia do dev: conta o tempo de cada issue, lembra das reuniões, monta o `/status` da daily pronto para copiar no Discord e cuida da saúde com lembretes de água, visão e alongamento.

Não usa IA e não acessa nada de fora: só o que você informa, mais a data e a hora. Os dados ficam num SQLite no seu computador, sem login e sem servidor.

## O que ele faz

- **Issues com cronômetro.** Cole o link da issue: o número e o módulo são detectados. Dê play; ao dar play em outra, a anterior pausa sozinha (ou marque a issue como *paralela*).
- **Assistente de status.** Em cinco passos você preenche percentual (slider), categoria (cartões), minutos (calculados pelas sessões, com ajuste ±5/±15), atividades, impedimento e datas (mini calendário). No fim aparece cada campo do `/status` para copiar. O modo sequencial (`Ctrl+Alt+C`) copia o próximo campo mesmo com o Discord em foco.
- **Status parcial ou no fim do dia.** No almoço você escolhe entre *Enviar agora* e *Guardar para o fim do dia*. Minutos já enviados nunca são contados de novo.
- **Reuniões.** Pela agenda, o app pergunta "Daily começando, vai participar?". Entrar pausa a issue; ao sair, ela volta a contar e o status da reunião já vem preenchido.
- **Agenda semanal.** Arraste na grade para criar períodos de expediente e reuniões (recorrentes ou numa data).
- **Pop-ups no canto da tela.** Bom dia (com a lista de issues), almoço, fim do turno, "esqueceu de dar play?", ausência detectada ("descontar o tempo?"), estimativa estourada e status pendentes.
- **Saúde.** Água (com contador de copos), regra 20-20-20, alongamento, postura, caminhar, respiração 4-7-8 guiada e lembretes personalizados. Os lembretes respeitam o expediente, as reuniões e o modo foco.
- **Foco.** Pomodoro, 52/17 e Flowtime. Durante o foco os lembretes ficam guardados e chegam todos juntos na pausa.
- **Daily e encerramento.** Um resumo para falar na daily (o que foi reportado no último dia e o que está em andamento hoje) e um ritual de encerramento: revisar os status e anotar o próximo passo de cada issue.
- **Histórico, estatísticas e CSV.** Também exporta e importa as configurações para passar a um colega.

## Instalar (para quem só quer usar)

Baixe o instalador na página de releases:

- **Linux:** `daily-companion-<versão>.AppImage` (dê permissão de execução) ou `.deb`
- **Windows:** `daily-companion-<versão>-setup.exe`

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

## Arquitetura

```
src/
  shared/     tipos, presets do bot, formato do status, cálculo de minutos e agendador (lógica pura, testada)
  main/       Electron: banco (SQLite + migrações), cronômetro por sessões, agendador, pop-ups, bandeja, IPC
  preload/    ponte tipada (window.api), gerada a partir de shared/api.ts
  renderer/   React + Tailwind: páginas, assistente de status e a janelinha de pop-up (#popup)
tests/        vitest
```

O cronômetro grava **sessões com início e fim** no banco, em vez de um contador em memória. Assim o tempo sobrevive a travamentos, e os minutos de um status são as sessões do dia que ainda não pertencem a nenhum status enviado.
