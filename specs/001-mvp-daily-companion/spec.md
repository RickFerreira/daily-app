# Spec: MVP do Daily Companion

**Pasta**: `specs/001-mvp-daily-companion` · **Status**: implementada (retroativa) · **Data**: 2026-12-28

## Contexto
Todo dia a equipe manda, no bot "daily" do Discord, um `/status` por tarefa e por reunião (squad, issue, módulo, percentual, categoria, minutos, atividades, impedimento, due date, data da daily). Montar essas mensagens dá trabalho e é fácil esquecer. Não se pode usar IA para isso. O objetivo é um app de desktop que acompanha o dia: conta o tempo por tarefa, lembra de reuniões e pausas e entrega o status pronto para copiar.

## Histórias de usuário
### HU-1: Cronometrar issues (P1)
Como dev, quero cadastrar as issues em que trabalho e dar play/pausa em cada uma, para saber quanto tempo dediquei a cada uma no dia.
1. Dado um link do GitLab, quando cadastro a issue, então o número é detectado.
2. Dado que uma issue está rodando, quando dou play em outra, então a primeira pausa.

### HU-2: Preparar o status (P1)
Como dev, quero um assistente visual que monte o `/status` com os minutos calculados, para só copiar e colar no Discord.
1. Os minutos vêm das sessões ainda não reportadas do dia.
2. Posso enviar agora (parcial) ou guardar para o fim do dia; minutos enviados não contam de novo.
3. Cada campo tem botão de copiar, e há uma prévia no formato do bot.

### HU-3: Agenda e reuniões (P1)
Como dev, quero cadastrar meu expediente e as reuniões fixas, para ser lembrado delas e ter o status da reunião pronto.
1. No início da reunião, um pop-up pergunta se vou entrar; entrar pausa a issue.
2. No fim, a issue volta a contar e o status da reunião vem preenchido.

### HU-4: Lembretes de saúde e foco (P2)
Como dev, quero lembretes de água, visão, alongamento e caminhada, e modos de foco (Pomodoro, 52/17, Flowtime).

### HU-5: Histórico, estatísticas e compartilhamento (P3)
Como dev, quero ver o histórico, exportar CSV e passar minha configuração para colegas.

## Requisitos funcionais
- **RF-001**: dados locais em SQLite, sem login.
- **RF-002**: pop-ups próprios no canto da tela, que abrem o app ao clicar.
- **RF-003**: o app fica na bandeja e abre junto com o sistema.
- **RF-004**: ausência detectada com o cronômetro rodando pergunta se deve descontar o tempo.

## Fora de escopo
- Integração com GitLab ou com o Discord (o envio é manual, por regra da empresa).
