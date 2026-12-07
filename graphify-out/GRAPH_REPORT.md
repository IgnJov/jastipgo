# Graph Report - jastipgo  (2026-12-06)

## Corpus Check
- Corpus is ~27,844 words - fits in a single context window. You may not need a graph.

## Summary
- 397 nodes · 814 edges · 18 communities (17 shown, 1 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 47 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Frontend App & Components
- Backend API & Domain Engine
- Client Package Manifest
- Server Package Manifest
- Root Workspace Manifest
- Product & Design Specification
- Client TypeScript Config
- GitHub Actions CI Workflow
- Server TypeScript Config
- Vercel Serverless API Entry
- Seoul Skincare Product Imagery
- Jastiper Studio & Receipts
- Tokyo Matcha Product Imagery
- Singapore Popcorn Product Imagery
- Titip Requests Board
- Bandung Bolen Product Imagery
- Vercel Routing Configuration
- Stack & Deployment Docs

## God Nodes (most connected - your core abstractions)
1. `formatIDR()` - 19 edges
2. `User` - 17 edges
3. `lucide-react` - 16 edges
4. `compilerOptions` - 16 edges
5. `react` - 13 edges
6. `Db` - 13 edges
7. `createOrdersRouter()` - 13 edges
8. `App()` - 12 edges
9. `RequestsPage()` - 12 edges
10. `CostCalculator()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `Google Fonts Loader` --implements--> `Typography System`  [INFERRED]
  client/index.html → DESIGN.md
- `HTML Document Shell (client/index.html)` --conceptually_related_to--> `Navbar & Mobile Bottom Navigation Bar`  [INFERRED]
  client/index.html → DESIGN.md
- `HTML Document Shell (client/index.html)` --references--> `JastipGo Marketplace`  [INFERRED]
  client/index.html → PRODUCT.md
- `Production Tech Stack (Postgres + pg-mem)` --semantically_similar_to--> `Product Stack Specification (SQLite Baseline)`  [INFERRED] [semantically similar]
  README.md → PRODUCT.md
- `App()` --calls--> `JastiperStudioPage()`  [EXTRACTED]
  client/src/App.tsx → client/src/pages/JastiperStudioPage.tsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Dual-Mode Rekber Fulfillment Flow** — product_po_handcarry, product_ready_indo, product_rekber_escrow, design_order_timeline [INFERRED 0.95]
- **Boarding Pass Visual & Typography System** — design_boarding_pass_visual_world, design_color_tokens, design_typography, design_trip_card, client_index_google_fonts [INFERRED 0.95]
- **Full-Stack Runtime & Vercel/Neon Deployment** — readme_tech_stack, readme_vercel_neon_deployment, readme_dev_and_test_workflow, client_index_html_shell [INFERRED 0.85]

## Communities (18 total, 1 thin omitted)

### Community 0 - "Frontend App & Components"
Cohesion: 0.08
Nodes (61): api, apiFetch(), getStoredToken(), setStoredToken(), App(), handleLogout(), AuthModal(), handleDemoLogin() (+53 more)

### Community 1 - "Backend API & Domain Engine"
Cohesion: 0.07
Nodes (50): pg-mem, createApp(), createPgPool(), Db, ensureInitialized(), getDb(), initSchema(), seedDatabase() (+42 more)

### Community 2 - "Client Package Manifest"
Cohesion: 0.06
Nodes (34): dependencies, lucide-react@^0.475.0, react@^19.0.0, react-dom@^19.0.0, devDependencies, jsdom@^26.0.0, @testing-library/jest-dom@^6.6.3, @testing-library/react@^16.2.0 (+26 more)

### Community 3 - "Server Package Manifest"
Cohesion: 0.07
Nodes (35): supertest, tsx, @types/cors, @types/express, @types/node, @types/pg, @types/supertest, dependencies (+27 more)

### Community 4 - "Root Workspace Manifest"
Cohesion: 0.10
Nodes (21): dependencies, cors@^2.8.5, express@^5.1.0, pg@^8.13.1, cors, express, pg, name (+13 more)

### Community 5 - "Product & Design Specification"
Cohesion: 0.18
Nodes (15): Google Fonts Loader, HTML Document Shell (client/index.html), Color Tokens (tokens.css), Responsive Modals & Mobile Bottom Sheet, Navbar & Mobile Bottom Navigation Bar, OrderTimeline (Adaptive Order Timeline), TripCard (Boarding-Pass Ticket Card), Typography System (+7 more)

### Community 6 - "Client TypeScript Config"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+9 more)

### Community 7 - "GitHub Actions CI Workflow"
Cohesion: 0.12
Nodes (15): jobs, test-and-build, name, on, pull_request, push, branches, branches (+7 more)

### Community 8 - "Server TypeScript Config"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, outDir, resolveJsonModule, rootDir, skipLibCheck (+3 more)

### Community 10 - "Seoul Skincare Product Imagery"
Cohesion: 0.33
Nodes (9): AI-Generated Product Asset Characteristics, Round Lab Birch Juice Serum, Beplain Cica Soothing Toner, Manyo Galactomyces Brightening Serum (30ml), ISOI Hyaluronic Barrier Cream (50ml), Seoul Skincare Product Photography, Seoul K-Beauty Jastip Showcase Role, Minimalist K-Beauty Editorial Photography Style (+1 more)

### Community 11 - "Jastiper Studio & Receipts"
Cohesion: 0.22
Nodes (4): createSampleReceiptDataUrl(), ReceiptUploadModal(), handleUseSample(), JastiperStudioPage()

### Community 12 - "Tokyo Matcha Product Imagery"
Cohesion: 0.43
Nodes (8): Beige Round Zippered Nylon Shoulder Pouch, Warm Minimalist Editorial Lifestyle Photography, Curated Tokyo Shopping and Souvenir Collection, JastipGo Tokyo Trip Visual Asset, Tokyo Matcha and Souvenirs Still Life Photo, Tokyo Banana Yellow Gift Box, Travertine Table and Japanese Maple Window Setting, Uji Matcha Ceremonial Grade Green Tin

### Community 13 - "Singapore Popcorn Product Imagery"
Cohesion: 0.52
Nodes (7): Chicago-Style Confectionery Branding, Natural-Light Editorial Product Photography, Matte Grey Boutique Gift Bag, Caramel and Cheddar Gourmet Popcorn Mix, Singapore Popcorn Product Image, Singapore Jastip Snack Catalog Asset, Striped Collectible Popcorn Tin

### Community 14 - "Titip Requests Board"
Cohesion: 0.38
Nodes (4): RequestsPage(), handleCreateRequest(), handleSubmitOffer(), loadRequests()

### Community 15 - "Bandung Bolen Product Imagery"
Cohesion: 0.60
Nodes (6): Banana Chocolate Cheese Puff Pastry Composition, Bandung Pisang Bolen Product Photo, Bandung Pisang Bolen Kraft Gift Box, Bandung Pisang Bolen Pastry, Bandung Regional Souvenir Product Listing Asset, Rustic Natural-Light Artisanal Food Photography

### Community 16 - "Vercel Routing Configuration"
Cohesion: 0.40
Nodes (4): buildCommand, outputDirectory, rewrites, $schema

### Community 17 - "Stack & Deployment Docs"
Cohesion: 0.50
Nodes (4): Product Stack Specification (SQLite Baseline), Local Dev & Test Workflow, Production Tech Stack (Postgres + pg-mem), Vercel + Neon Free Tier Deployment

## Knowledge Gaps
- **11 isolated node(s):** `TripCard (Boarding-Pass Ticket Card)`, `Responsive Modals & Mobile Bottom Sheet`, `Penitip (Clients)`, `Jastipers (Travelers & Ready Indo Sellers)`, `Product Stack Specification (SQLite Baseline)` (+6 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 132 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg-mem` connect `Backend API & Domain Engine` to `Server Package Manifest`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **What connects `TripCard (Boarding-Pass Ticket Card)`, `Responsive Modals & Mobile Bottom Sheet`, `Penitip (Clients)` to the rest of the system?**
  _11 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Frontend App & Components` be split into smaller, more focused modules?**
  _Cohesion score 0.07751937984496124 - nodes in this community are weakly interconnected._
- **Why does `supertest` connect `Server Package Manifest` to `Backend API & Domain Engine`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Should `Backend API & Domain Engine` be split into smaller, more focused modules?**
  _Cohesion score 0.07075624797143784 - nodes in this community are weakly interconnected._
- **Why does `OrderTimeline()` connect `Frontend App & Components` to `Client Package Manifest`, `Jastiper Studio & Receipts`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `Client Package Manifest` be split into smaller, more focused modules?**
  _Cohesion score 0.05757575757575758 - nodes in this community are weakly interconnected._