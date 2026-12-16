# Graph Report - jastipgo  (2026-12-16)

## Corpus Check
- 69 files · ~79,578 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 648 nodes · 1580 edges · 41 communities (38 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 30 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40

## God Nodes (most connected - your core abstractions)
1. `JastiperStudioPage()` - 41 edges
2. `Trip` - 33 edges
3. `Order` - 32 edges
4. `react` - 30 edges
5. `lucide-react` - 29 edges
6. `User` - 28 edges
7. `api` - 26 edges
8. `RequestsPage()` - 25 edges
9. `vitest` - 21 edges
10. `setStoredToken()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `HTML Document Shell (client/index.html)` --references--> `JastipGo Marketplace`  [INFERRED]
  client/index.html → PRODUCT.md
- `Google Fonts Loader` --implements--> `Bricolage Grotesque + Source Sans 3 + JetBrains Mono`  [INFERRED]
  client/index.html → .impeccable/design-full.md
- `typescript@^5.7.2` --declares--> `typescript`  [EXTRACTED]
  client/package.json → server/package.json
- `Production Tech Stack (Postgres + pg-mem)` --semantically_similar_to--> `Product Stack Specification (SQLite Baseline)`  [INFERRED] [semantically similar]
  README.md → PRODUCT.md
- `handleStartGuest()` --calls--> `setStoredToken()`  [EXTRACTED]
  client/src/pages/OrdersPage.tsx → client/src/api/client.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Full-Stack Runtime & Vercel/Neon Deployment** — readme_tech_stack, readme_vercel_neon_deployment, readme_dev_and_test_workflow, client_index_html_shell [INFERRED 0.85]
- **Dual-Mode Rekber Fulfillment Flow** — product_po_handcarry, product_ready_indo, product_rekber_escrow [INFERRED 0.95]

## Communities (41 total, 3 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (31): DisputeModal(), DisputeModalProps, REVIEW_TAGS, ReviewModal(), ReviewModalProps, AffixInputProps, ChoiceCardGroup(), ChoiceCardGroupProps (+23 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (37): dependencies, lucide-react@^0.475.0, qrcode@^1.5.4, react@^19.0.0, react-dom@^19.0.0, devDependencies, jsdom@^26.0.0, @testing-library/jest-dom@^6.6.3 (+29 more)

### Community 2 - "Community 2"
Cohesion: 0.08
Nodes (32): tsx, @types/cors, @types/express, @types/node, @types/pg, @types/supertest, dependencies, cors@^2.8.5 (+24 more)

### Community 3 - "Community 3"
Cohesion: 0.11
Nodes (17): api, TripDetailModal(), handleSubmit(), BASE_TRIP, CLIENT_USER, jastiperUser, trip, jastiperUser (+9 more)

### Community 4 - "Community 4"
Cohesion: 0.14
Nodes (17): ActorRole, EscrowStatus, OrderAction, OrderSnapshot, OrderStatus, PaymentPlan, QuotaDelta, transitionOrder() (+9 more)

### Community 5 - "Community 5"
Cohesion: 0.18
Nodes (21): ShareTripModal(), getPosterBlob(), handleCopyCaption(), handleDownload(), handleNativeShare(), handleReset(), ShareTripModalProps, STAMP_PRESETS (+13 more)

### Community 6 - "Community 6"
Cohesion: 0.22
Nodes (11): pg-mem, supertest, createApp(), createPgPool(), Db, ensureInitialized(), getDb(), initSchema() (+3 more)

### Community 7 - "Community 7"
Cohesion: 0.13
Nodes (18): AddressRegionPickerProps, FALLBACK_PROVINCES, EditTripModalProps, DEFAULT_AIRPORTS, DEFAULT_CATEGORIES, DEFAULT_CITIES, DEFAULT_COUNTRIES, DEFAULT_COURIERS (+10 more)

### Community 8 - "Community 8"
Cohesion: 0.10
Nodes (21): dependencies, cors@^2.8.5, express@^5.1.0, pg@^8.13.1, cors, express, pg, name (+13 more)

### Community 9 - "Community 9"
Cohesion: 0.25
Nodes (14): AddressRegionPicker(), CostCalculatorProps, FOREIGN_CURRENCIES, CurrencyCode, FeeType, CURRENCY_META, formatDateID(), formatFeeLabel() (+6 more)

### Community 10 - "Community 10"
Cohesion: 0.20
Nodes (16): apiFetch(), getStoredToken(), setStoredToken(), App(), handleLogout(), AuthModal(), handleDemoLogin(), handleGuestStart() (+8 more)

### Community 11 - "Community 11"
Cohesion: 0.22
Nodes (14): calculateOrderEstimate(), CostEstimateInput, CostEstimateResult, CurrencyCode, CurrencyRate, FeeType, FulfillmentMode, REFERENCE_RATES (+6 more)

### Community 12 - "Community 12"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+9 more)

### Community 13 - "Community 13"
Cohesion: 0.18
Nodes (16): AIRPORT_HUBS, AirportHub, CANONICAL_CATEGORIES, CANONICAL_COURIERS, CountryLookup, FALLBACK_COUNTRIES, FALLBACK_PROVINCES, FALLBACK_REGENCIES (+8 more)

### Community 14 - "Community 14"
Cohesion: 0.20
Nodes (10): EscrowCheckoutModal(), PAYMENT_METHODS, HelpGuideModal(), HelpGuideModalProps, SearchableOption, SearchableSelectProps, CalculatorPage(), PaymentPlan (+2 more)

### Community 15 - "Community 15"
Cohesion: 0.20
Nodes (11): BulkReceiptModal(), BulkReceiptModalProps, createSampleBatchReceiptDataUrl(), StudioOrderDrawer(), getStudioStatusBadge(), jastiperUser, buildShoppingItems(), classifyOrderFilter() (+3 more)

### Community 16 - "Community 16"
Cohesion: 0.17
Nodes (14): Google Fonts Loader, HTML Document Shell (client/index.html), TripCard + Navbar + OrderTimeline Signature Components, Design System — JastipGo, client/src/styles/tokens.css, Bricolage Grotesque + Source Sans 3 + JetBrains Mono, Option A — Boarding Pass & Travel Editorial, Bea Cukai USD 500 Check (+6 more)

### Community 17 - "Community 17"
Cohesion: 0.16
Nodes (14): AuthModalProps, CatalogManagerModalProps, PHOTO_PRESETS, NavbarProps, NavTab, TripCardProps, TripDetailModalProps, TripStorefrontViewProps (+6 more)

### Community 18 - "Community 18"
Cohesion: 0.14
Nodes (8): OrderProposalModal(), PresetChips(), JastiperStudioPage(), createListing(), handleCreateListing(), handleDisputeRefund(), handleRespondDispute(), buildClientBundles()

### Community 19 - "Community 19"
Cohesion: 0.12
Nodes (15): jobs, test-and-build, name, on, pull_request, push, branches, branches (+7 more)

### Community 20 - "Community 20"
Cohesion: 0.28
Nodes (10): attachAuth(), AuthedRequest, AuthUser, createSession(), hashPassword(), mapUserRow(), requireAuth(), scryptAsync (+2 more)

### Community 21 - "Community 21"
Cohesion: 0.25
Nodes (12): DrawerContextState, FormSection(), LOCAL_COURIERS, FulfillmentMode, filterAndSortStudioOrders(), getOrderStage(), getOrderStageCounts(), getStagePriority() (+4 more)

### Community 22 - "Community 22"
Cohesion: 0.26
Nodes (9): CostCalculator(), TripCard(), buildDefaultRates(), useLookups(), loadAll(), ExplorePage(), resetAdvancedFilters(), resetAllFilters() (+1 more)

### Community 23 - "Community 23"
Cohesion: 0.20
Nodes (6): EditTripModal(), MultiChipSelect(), MultiChipSelectProps, SearchableSelect(), jastiperUser, sampleTrip

### Community 24 - "Community 24"
Cohesion: 0.24
Nodes (10): TripStorefrontView(), handleAddCustomSubmit(), triggerBarBump(), readStoredContact(), RememberedContact, useRememberedContact(), CartItem, readStoredCart() (+2 more)

### Community 25 - "Community 25"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, module, moduleResolution, outDir, resolveJsonModule, rootDir, skipLibCheck (+3 more)

### Community 26 - "Community 26"
Cohesion: 0.29
Nodes (9): EscrowCheckoutModalProps, OrderProposalModalProps, StudioOrderDrawerProps, OrdersPageProps, Order, ProposalType, ClientBundle, PenitipOrderGroup (+1 more)

### Community 27 - "Community 27"
Cohesion: 0.27
Nodes (9): ACTOR_LABEL_MAP, EVENT_TITLE_MAP, formatDateTimeID(), isSafeImageUrl(), OrderActivityLog(), OrderActivityLogProps, resolveEventPhoto(), OrderEvent (+1 more)

### Community 29 - "Community 29"
Cohesion: 0.33
Nodes (9): AI-Generated Product Asset Characteristics, Round Lab Birch Juice Serum, Beplain Cica Soothing Toner, Manyo Galactomyces Brightening Serum (30ml), ISOI Hyaluronic Barrier Cream (50ml), Seoul Skincare Product Photography, Seoul K-Beauty Jastip Showcase Role, Minimalist K-Beauty Editorial Photography Style (+1 more)

### Community 30 - "Community 30"
Cohesion: 0.43
Nodes (8): Beige Round Zippered Nylon Shoulder Pouch, Warm Minimalist Editorial Lifestyle Photography, Curated Tokyo Shopping and Souvenir Collection, JastipGo Tokyo Trip Visual Asset, Tokyo Matcha and Souvenirs Still Life Photo, Tokyo Banana Yellow Gift Box, Travertine Table and Japanese Maple Window Setting, Uji Matcha Ceremonial Grade Green Tin

### Community 31 - "Community 31"
Cohesion: 0.36
Nodes (6): OrderTimeline(), OrderTimelineProps, PO_STEPS, READY_STEPS, EscrowStatus, OrderStatus

### Community 32 - "Community 32"
Cohesion: 0.52
Nodes (7): Chicago-Style Confectionery Branding, Natural-Light Editorial Product Photography, Matte Grey Boutique Gift Bag, Caramel and Cheddar Gourmet Popcorn Mix, Singapore Popcorn Product Image, Singapore Jastip Snack Catalog Asset, Striped Collectible Popcorn Tin

### Community 33 - "Community 33"
Cohesion: 0.33
Nodes (4): createSampleReceiptDataUrl(), ReceiptUploadModal(), handleUseSample(), ReceiptUploadModalProps

### Community 35 - "Community 35"
Cohesion: 0.60
Nodes (6): Banana Chocolate Cheese Puff Pastry Composition, Bandung Pisang Bolen Product Photo, Bandung Pisang Bolen Kraft Gift Box, Bandung Pisang Bolen Pastry, Bandung Regional Souvenir Product Listing Asset, Rustic Natural-Light Artisanal Food Photography

### Community 36 - "Community 36"
Cohesion: 0.47
Nodes (4): CatalogManagerModal(), handleDeleteItem(), handleSubmit(), resetForm()

### Community 37 - "Community 37"
Cohesion: 0.53
Nodes (5): createTripsRouter(), fetchSerializedTrip(), mapCatalogRow(), serializeTrip(), serializeTripsBatch()

### Community 38 - "Community 38"
Cohesion: 0.40
Nodes (4): buildCommand, outputDirectory, rewrites, $schema

### Community 40 - "Community 40"
Cohesion: 0.50
Nodes (4): Product Stack Specification (SQLite Baseline), Local Dev & Test Workflow, Production Tech Stack (Postgres + pg-mem), Vercel + Neon Free Tier Deployment

## Knowledge Gaps
- **10 isolated node(s):** `AI-Generated Product Asset Characteristics`, `Minimalist K-Beauty Editorial Photography Style`, `Natural-Light Editorial Product Photography`, `Rustic Natural-Light Artisanal Food Photography`, `Product Stack Specification (SQLite Baseline)` (+5 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 218 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Community 3` to `Community 0`, `Community 1`, `Community 4`, `Community 6`, `Community 39`, `Community 10`, `Community 11`, `Community 15`, `Community 22`, `Community 23`, `Community 31`?**
  _High betweenness centrality (0.229) - this node is a cross-community bridge._
- **What connects `AI-Generated Product Asset Characteristics`, `Minimalist K-Beauty Editorial Photography Style`, `Natural-Light Editorial Product Photography` to the rest of the system?**
  _10 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06037414965986394 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 14` to `Community 0`, `Community 1`, `Community 33`, `Community 5`, `Community 7`, `Community 9`, `Community 10`, `Community 15`, `Community 17`, `Community 21`, `Community 22`, `Community 24`, `Community 26`, `Community 27`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05708245243128964 - nodes in this community are weakly interconnected._
- **Why does `typescript` connect `Community 1` to `Community 2`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.07954545454545454 - nodes in this community are weakly interconnected._