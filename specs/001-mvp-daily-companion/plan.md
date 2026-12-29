# Plano: MVP do Daily Companion (retroativo)

## Abordagem
Electron + React 19 + TypeScript + Tailwind v4 (electron-vite). SQLite com better-sqlite3 e migrações versionadas por `PRAGMA user_version`. Estado no renderer com Zustand. Contrato IPC tipado em `src/shared/api.ts`; o preload gera `window.api` a partir da lista de métodos.

## Camadas
- `src/shared`: tipos, presets do bot, `status.ts` (campos e comando), `time.ts` (minutos por dia), `scheduler.ts` (agendador puro).
- `src/main`: `db/` (conexão, migrações, repo), `timer/` (sessões e pomodoro), `scheduler/` (eventos → pop-ups), `notify/popup.ts` (janela de pop-up), `status-service.ts`, `tray.ts`, `autostart.ts`, `clock.ts` (`DAILY_FAKE_NOW`).
- `src/renderer`: páginas, `StatusWizard`, `IssueCard`, `WeekGrid`, `DayTimeline`, rota `#popup`.

## Verificação
`npm test` (minutos, agendador, formato do status) e roteiro manual com `npm run dev:fake`.
