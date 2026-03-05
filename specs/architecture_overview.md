# Gurukul Genius Architecture Overview

## Current Stack
- Backend: Node.js + TypeScript + Express + PostgreSQL.
- Web: HTML/CSS/JS with reusable `shell.js` layout and role-aware navigation.
- Android/iOS/Windows wrappers: web container + native integrations (push/biometric on Android in progress).

## Core Architecture Principles
- Multi-tenant strict isolation (`institution_id` scoped everywhere; `campus_id` scoped where applicable).
- RBAC + user override enforcement at API layer.
- Feature flags + capability mapping drive software/institution/user behavior.
- Sensitive data split into normalized tables and encrypted/masked where needed.
- Asynchronous notification delivery via queue tables (worker processing model).

## Backend Layering
- `routes/*`: request validation and response codes.
- `services/*`: business logic, role checks, tenant checks, DB operations.
- `sql/migrations/*`: schema evolution + seed rules.
- `jobs/*`: async processors (notification worker is scaffolded, to be completed).

## Data Model Direction
- Normalize by domain (students, staff, academic, communication, payroll, access control).
- Avoid wide mega-tables.
- Preserve auditability for sensitive actions and policy changes.

## UI Architecture
- Single reusable app shell (`web/shell.js`) used across pages.
- Per-module page scripts (students/staff/institution/access/notifications/etc.).
- Desktop table+advanced controls; mobile fallback uses compact/adaptive layouts.

## Pending Architecture Work
- Complete notification worker for PUSH/SMS/Email/WhatsApp dispatch retries.
- Add durable template engine for communication messages.
- Add background scheduler for reminder rules.
