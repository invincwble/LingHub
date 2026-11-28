# LingHub — Flashcards & Idiomas (Estilo Anki)

Aplicativo multiplataforma (Site para PC + APK Universal para Android) para estudo de idiomas com repetição espaçada (SM-2) e autonomia total do usuário.

## Funcionalidades
- **Autonomia total:** crie, edite e exclua baralhos e cards livremente.
- **Baralhos iniciais de Inglês:** já vem com frases essenciais e *phrasal verbs* prontos para estudar.
- **Repetição Espaçada (SM-2 estilo Anki):** botões *Errei*, *Difícil*, *Bom* e *Fácil* com prévia do próximo intervalo.
- **Áudio integrado (TTS):** pronúncia normal e lenta para praticar escuta.
- **Importação em lote:** cole listas separadas por `;`, `,` ou `TAB` (formato Anki).
- **Backup & Sincronização manual (PC ↔ Android):** exporte e importe seus baralhos e progresso em `.json`.

## Rodar o Site (PC) localmente
```bash
npm install
npm run dev
```

## Gerar apenas o APK Universal (Android) via GitHub Actions
O workflow [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml) compila o projeto React/Vite dentro do Capacitor e gera **apenas o arquivo `LingHub-universal.apk`** (sem splits por ABI).

1. Envie o código para o GitHub (`main` ou `master`), ou execute manualmente em **Actions → Build Android Universal APK → Run workflow**.
2. Ao finalizar, baixe o artefato **`LingHub-universal-apk`** e instale o `LingHub-universal.apk` no seu Android.
