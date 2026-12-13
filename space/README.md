---
title: Science Video Database
emoji: 🔬
colorFrom: blue
colorTo: purple
sdk: static
pinned: false
license: mit
---

# 🔬 Science Video Database

A curated catalog of 582 science videos across 11 YouTube channels (biology, chemistry, computer science, mathematics, physics), searchable by title/description/channel and filterable by discipline, year, and caption availability.

## 📚 Current Status

### Overview
The Science Video Database is a curated catalog of scientific YouTube content: 582 videos across 11 channels as of a 2026-07-30 data audit (down from an original 753 after removing 171 videos found to be mislabeled or off-topic — see Data Integrity below). It is not yet linked to the CopernicusAI Knowledge Engine's papers, podcasts, or processes at the data layer; that integration is planned, not built.

### 🔍 Data Integrity (2026-07-30 audit)
An audit found 43% of the original 753-video catalog had incorrect channel attribution — a batch ingestion bug had mapped several target channels to the wrong YouTube channel entirely. Verified against each video's real channel via YouTube's oEmbed endpoint:
- **171 videos removed**: 66 were actually SSSniperWolf content (labeled "Khan Academy"), 54 were actually Chandoo Excel tutorials (labeled "Caltech"), 50 were actually OpenAI product/business content (labeled "SciShow"), and 1 was a dead link — none of this is science-education content.
- **202 videos re-attributed and recategorized**: videos labeled "Khan Academy" that were really Google for Developers content (50, → computer_science), videos labeled "UC Berkeley" that were really ElectroBOOM electronics demos (53, → physics), and videos labeled "FuseSchool" that were really Domain of Science content (50, category kept as each video's actual topic already matched).
- **53 Numberphile videos recategorized** from `chemistry` to `mathematics` — channel attribution was correct, category was not.

### 🔬 What This Is
- **Curated Video Collection:** Filtered scientific videos from YouTube across multiple disciplines, channel-verified
- **Keyword Search:** matches title, description, and channel name — not full-text transcript search
- **Multi-Disciplinary Coverage:** Biology, chemistry, computer science, mathematics, physics
- **Not yet built:** integration with CopernicusAI Knowledge Engine components (schema has reserved, currently-empty fields for this)

### ⚙️ Technical Status
- **Client-Side Search:** keyword search with category/discipline/year/caption-availability filtering, running entirely in-browser against a static JSON catalog
- **Ingestion:** the current catalog was populated by a now-inactive process; no automated re-ingestion is running
- **Caption-Availability Flag:** ~72% of videos are flagged as caption-available at ingestion time — a stored flag, not independently re-verified, and not the same as searchable transcript text (none is stored)
- **Not yet built:** vector/semantic search embeddings

### 🎯 Position Within CopernicusAI Knowledge Engine
The Science Video Database is a standalone catalog today:

- **Video Content Discovery:** browsable and searchable independent of other Knowledge Engine surfaces
- **Keyword Search:** across title/description/channel, not transcript text
- **Research Tools Dashboard** (✅ verified live 2026-07-30) - a separate unified dashboard covering papers, podcasts, and process charts exists and is live at: https://copernicus-frontend-phzp4ie2sq-uc.a.run.app/knowledge-engine. Whether this specific video catalog is surfaced within it hasn't been separately confirmed.
- **Research Paper Linking:** planned, not built — the schema reserves `related_papers`/`related_processes` fields, currently empty for all 582 videos
- **AI Podcast Enhancement:** planned, not built

This is a working catalog for curating and searching scientific YouTube content. Cross-linking it into the rest of the CopernicusAI Knowledge Engine, and verifying caption/transcript claims against YouTube directly, are both future work, not current capabilities.

## 🎯 Project Overview

A curated catalog for technical science enthusiasts, featuring:
- Biology, chemistry, computer science, mathematics, and physics videos
- YouTube video sources, channel-verified as of 2026-07-30
- Keyword search (title/description/channel), not transcript search
- Filtered and curated scientific content

## 🚀 Project Milestones

### Live (Current Phase)
- 11 channels, 582 videos (channel-verified 2026-07-30)
- Static JSON catalog on Google Cloud Storage
- Caption-availability flag (~72%), not full-text transcript search
- Client-side keyword search UI with filters

### Alpha (Planned, Unscheduled)
- More channels, larger catalog
- Full-text transcript search
- Cross-linking to CopernicusAI papers/processes
- Improved UX polish

### Scaling (Future, Unscheduled)
- Semantic/vector search
- Automated ingestion pipeline (current catalog's ingestion process is inactive)
- Admin dashboard
- Automated QA / periodic re-verification against YouTube

## 🔧 Technical Architecture

What's actually live today is deliberately simple — a static page and a JSON file, no backend service.
A separate, dormant monorepo (see Resources below, last active December 2025) contains real,
tested ingestion code that was never connected to a working database, search engine, or frontend.

### Live Today
- Static HTML page (this HF Space)
- JSON catalog on Google Cloud Storage
- Client-side JavaScript search/filter (title, description, channel; category/discipline/year/caption-flag filters)
- No backend server, no database

### Built But Disconnected (separate repo, dormant since December 2025)
- YouTube API client (tested, 10/10 passing) — channel/video metadata, transcript fetching
- GCP Secrets Manager / Cloud Storage / Vertex AI utility wiring
- Next.js scaffold (App Router structure only, no working pages)

### Planned, Never Built
- PostgreSQL database (Supabase/Neon)
- Vector DB (Pinecone/Weaviate/Qdrant) for semantic search
- Search engine (OpenSearch/Elasticsearch/Meilisearch)
- Vercel deployment

## 🔗 Related Projects

- [CopernicusAI](https://huggingface.co/spaces/garywelz/copernicusai) - Main knowledge engine; video integration is planned, not yet built
- [Research Paper Metadata Database](https://huggingface.co/spaces/garywelz/metadata_database) - Potential future integration for linking videos to papers
- [GLMP](https://huggingface.co/spaces/garywelz/glmp) - Biological process visualization; no current link to this catalog
- [Programming Framework](https://huggingface.co/spaces/garywelz/programming_framework) - Process analysis tool; no current link to this catalog

## 💻 Technology Stack

**Live:** static HTML/CSS/JS, JSON catalog on Google Cloud Storage.

**Built but disconnected** (separate dormant repo): TypeScript YouTube ingestion client, GCP utility wrappers (Secrets Manager, Cloud Storage, Vertex AI), Next.js scaffold.

**Planned, never built:** PostgreSQL, a vector DB (Pinecone/Weaviate/Qdrant), a search engine (OpenSearch/Elasticsearch/Meilisearch), Vercel deployment.

## 🔗 Resources

- **GitHub Repository:** [garywelz/sciencevideodb](https://github.com/garywelz/sciencevideodb)
- **Hugging Face Space:** [garywelz/sciencevideodb](https://huggingface.co/spaces/garywelz/sciencevideodb)

### How to Cite This Work

Welz, G. (2024–2025). *Science Video Database*.
Hugging Face Spaces. https://huggingface.co/spaces/garywelz/sciencevideodb

This project is a curated, channel-verified catalog of scientific YouTube video content, searchable by keyword. Cross-linking it into the wider CopernicusAI Knowledge Engine is a planned future step, not a current capability.

---

**A standalone catalog, potentially part of the CopernicusAI Knowledge Engine in the future**

© 2025–2026 Gary Welz. Released under the MIT License.

