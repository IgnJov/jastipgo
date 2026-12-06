# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React 19 + Vite + TypeScript + Vanilla CSS frontend; Node.js 22 + Express + TypeScript + SQLite (`node:sqlite`) backend; Vitest + Supertest + React Testing Library TDD test suite.

## Users

- **Penitip (Clients)** in Indonesia seeking authentic overseas goods (Japan, South Korea, Singapore, Thailand, France, USA) or ready-stock / domestic specialty items with transparent IDR costs and safe escrow protection.
- **Jastipers (Travelers & Ready Indo Sellers)** in Indonesia who monetize overseas flight baggage slots (`PO Handcarry`) or fulfill directly from their own items on hand via local couriers (`Ready Indo`).

## Product Purpose

JastipGo connects Indonesian Clients and Jastipers in a single Bahasa Indonesia marketplace that solves the three main jastip friction points: discovery/matching (Open PO trips + Ready Indo + Custom Titip Requests), payment trust (Rekber escrow with Client-selectable Bayar Lunas 100% or DP 50% + Pelunasan), and total-cost transparency (Kurs, Jastip Fee, Rekber fee, and Bea Cukai USD 500 check).

## Positioning

Unlike social-media DMs or single-mode overseas forwarders, JastipGo natively supports both **PO Handcarry** (overseas flight baggage with FX, Bea Cukai USD 500 check, and DP 50% + Pelunasan) and **Ready Indo** (Jastiper's own items on hand in Indonesia, zero flight step, direct IDR all-in pricing, manual local courier dispatch via GoSend/GrabExpress/Paxel/JNE/J&T) under one Rekber-protected roof.

## Operating Context

Used on both desktop browsers and mobile phones across Indonesia (Jakarta, Bandung, Surabaya, Bali) in bright daytime and evening shopping sessions, using IDR (`Rp`), QRIS / Virtual Account (BCA/Mandiri/BNI) checkout, receipt photo verification (`Struk Belanja`), and local courier tracking (`No. Resi`).

## Capabilities and Constraints

- Bahasa Indonesia UI copy with native jastip vocabulary (`PO Handcarry`, `Ready Indo`, `Rekber`, `DP 50%`, `Pelunasan`, `Kurs`, `Sisa Bagasi`, `Struk Belanja`, `Kurir Lokal`, `No. Resi`, `Bea Cukai`).
- Strict Rekber state machine: `PO Handcarry` enforces 6 stages and blocks local shipping until 50% Pelunasan is settled; `Ready Indo` enforces 5 streamlined stages (no flight step) with optional photo proof before local courier dispatch.
- Full mobile-responsive optimization alongside desktop layout.

## Brand Commitments

- Name: **JastipGo**
- Visual direction approved by user: **Option A — Boarding Pass & Travel Editorial** (warm alabaster `#F8F6F1`, deep maritime teal `#0F4C5C`, vermilion passport-stamp CTA `#D94E28`, notched boarding-pass cards with perforated dividers, sticky Kalkulator Cepat & Rekber Aman panel on desktop, mobile-first bottom nav & stacked ticket layout on mobile).

## Product Principles

1. **Transparansi di Depan**: Every order clearly shows Kurs, Fee Jastiper, Biaya Rekber, DP 50% split, and Bea Cukai status before checkout.
2. **Rekber Melindungi Kedua Pihak**: Clients never lose funds on sold-out items; Jastipers never ship locally until 100% Pelunasan is secured in escrow.
3. **Alur Sesuai Mode**: Never force flight steps on `Ready Indo` orders, and never skip receipt/handcarry proof on `PO Handcarry`.
4. **Cepat di Mobile & Desktop**: Effortless one-thumb browsing and tracking on phones without sacrificing full comparison power on desktop.
