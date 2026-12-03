# Loom

A calm, local-first knowledge workspace for writing, organizing, and connecting ideas in your browser.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-8-CA4245?logo=reactrouter&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-4-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Ready-5A0FC8?logo=pwa&logoColor=white)

## Screenshots

| Editor | Board View |
| --- | --- |
| ![Loom editor in light mode](public/screenshots/01-editor-light.png) | ![Loom board view in dark mode](public/screenshots/02-board-dark.png) |

| Graph View | Database View |
| --- | --- |
| ![Loom graph view in dark mode](public/screenshots/03-graph-dark.png) | ![Loom database view in light mode](public/screenshots/04-database-light.png) |

| Search | Arabic / RTL |
| --- | --- |
| ![Loom search in dark mode](public/screenshots/05-search-dark.png) | ![Loom Arabic RTL interface](public/screenshots/06-arabic-rtl.png) |

## About the Project

Loom is a browser-based knowledge workspace that helps you capture notes, structure pages, and see how ideas connect. It combines a block editor with pages, links, databases, tasks, tags, templates, and a graph view, while keeping your data stored locally in your browser.

The project is designed to feel calm and practical: write quickly, organize with flexible views, search across your workspace, and work in English or Arabic with RTL support.

## How to Use

### 1. Prerequisites

- [Node.js](https://nodejs.org/) `22.22.2+`, `24.15.0+`, or `26.0.0+`
- npm

### 2. Install dependencies

```bash
npm install
```

### 3. Start the development server

```bash
npm run dev
```

Then open the local URL shown in your terminal.

### 4. Build for production

```bash
npm run build
npm run preview
```

### 5. Useful commands

```bash
npm run typecheck   # Run TypeScript checks
npm run lint        # Run lint checks
npm run test        # Run unit tests
npm run test:e2e    # Run Playwright end-to-end tests
```

> Loom stores workspace data locally in your browser. Use the app's import/export features to back up or move your data.
