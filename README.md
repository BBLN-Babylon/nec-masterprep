# NEC 2023 MasterPrep — Full-Stack Monorepo

A complete, commercial-grade **2023 National Electrical Code (NEC)** study platform built with **pnpm + Turborepo**, **Next.js 16**, **Prisma 7 (PostgreSQL)**, and a custom **SM-2 Spaced Repetition + Exam-Date Compression** engine.

## Folder Structure

```text
/
├── apps/
│   ├── web/           # Student study app (lessons, SM-2 flashcards, calculators)
│   └── admin/         # Content & user management portal
├── packages/
│   ├── content/       # Typed loaders & schemas for NEC content
│   ├── database/      # Prisma 7 + PostgreSQL schema & client
│   └── assessment/    # SM-2 spaced repetition, deadline compression & NEC calculators
├── content/
│   ├── articles/      # High-yield 2023 NEC article summaries & tables
│   ├── lessons/       # 9 structured exam modules
│   ├── questions/     # Exam-style 2023 NEC question bank
│   └── glossary/      # Article 100 & exam-trap definitions
├── public/            # Shared static assets
├── docs/              # Architecture & GitHub Desktop guides
└── tests/             # Vitest automated test suite
```

## Quick Start (Local PC)

1. Install **Node.js 22+** and **pnpm** (`npm install -g pnpm`).
2. Inside this folder, install all dependencies:
   ```bash
   pnpm install
   ```
3. Run the unit tests to verify the SM-2 engine and NEC calculators:
   ```bash
   pnpm test
   ```
4. Launch both apps (`web` on port 3000, `admin` on port 3001):
   ```bash
   pnpm dev
   ```

## Uploading to GitHub (via GitHub Desktop)

1. Open **GitHub Desktop** -> **File** -> **New Repository** -> name it `nec-masterprep`.
2. Unzip the contents of this archive directly into your `Documents\GitHub\nec-masterprep` folder.
3. In GitHub Desktop, type `Initial NEC monorepo setup` in the Summary box and click **Commit to main**.
4. Click **Publish repository** to push everything to GitHub.
