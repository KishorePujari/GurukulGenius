# Deployment & Routing Strategy

This document defines how Gurukul Genius should be deployed and how clients should be routed across:

- central entry services
- tenant application servers
- shared frontend/runtime assets
- APIs
- future regional or scaled deployments

The goal is to support:

- multi-tenant routing
- central authentication and tenant resolution
- hidden tenant URLs from end users in app shells
- low-cost deployment for early stages
- scalable split deployment later
- flexible routing per institution, region, or cluster

This strategy should work for:
- browser users
- Android WebView shell
- iOS WKWebView shell
- Windows shell
- macOS shell

---

# 1. Core Deployment Philosophy

Gurukul Genius should begin with a **centralized entry architecture** and evolve into a **distributed tenant-serving model** as scale grows.

This means:

## Early Stage
- fewer servers
- lower cost
- simpler ops
- central auth and app hosting

## Growth Stage
- central gateway remains
- tenants may be split across app clusters
- routing decides where each tenant should land

## Large Scale
- central gateway
- tenant-aware server assignment
- regional routing where needed
- CDN for static frontend assets
- independently scalable services

---

# 2. Core Runtime Flow

All clients should conceptually follow this path:

1. Client launches app/web
2. Client reaches central entry endpoint
3. Central services resolve:
   - user authentication
   - tenant/profile mapping
   - target app server
   - runtime config
4. Client loads or switches to the resolved tenant environment
5. All subsequent app interactions use the assigned target services

This allows full control over:
- tenant placement
- maintenance routing
- scale strategy
- feature rollout
- regional control

---

# 3. Deployment Layers

## 3.1 Central Gateway Layer

This is the common entry point.

Responsibilities:
- app entry
- auth bootstrap
- tenant resolution
- runtime config delivery
- shell compatibility policy
- maintenance handling
- demo mode entry
- feature flag bootstrap
- cluster assignment

Examples of central endpoints:
- app.gurukulgenius.com
- api.gurukulgenius.com (or central auth gateway)
- runtime.gurukulgenius.com

This layer should remain stable even as tenant deployments move.

---

## 3.2 Tenant App Layer

This layer serves tenant-specific application workloads.

Possible forms:
- dedicated tenant subdomain
- shared multi-tenant cluster endpoint
- region-specific tenant app endpoint

Examples:
- school-a.app.gurukulgenius.com
- cluster-1.app.gurukulgenius.com
- india-south.app.gurukulgenius.com

Responsibilities:
- tenant UI runtime serving (if not fully CDN-served)
- tenant APIs
- tenant branding/config
- tenant-scoped business logic
- tenant database access

---

## 3.3 Shared Asset / CDN Layer

Recommended for scale and performance.

Can serve:
- JS bundles
- CSS
- shared UI assets
- fonts/icons
- shell runtime assets

Benefits:
- faster updates
- lower origin load
- staged rollout support
- cache control
- easier multi-region scaling

This layer may be introduced later if not needed on day one.

---

## 3.4 Database / Data Layer

Tenant data may initially live on:
- shared PostgreSQL instance with tenant isolation

Later may evolve into:
- shared cluster + tenant partitions
- tenant-specific databases for large clients
- region-aware databases

Routing strategy must not assume database topology is fixed forever.

---

# 4. Recommended Phased Deployment Strategy

## Phase A: Startup / Early Clients

Use:
- one central gateway
- one shared app server cluster
- one main database cluster
- one CDN optional or later

Pros:
- cheapest
- simplest
- fast rollout

Tenant resolution may still exist logically even if all tenants land on same backend cluster.
This is important so future scaling does not require redesign.

---

## Phase B: Growing Multi-Institution Platform

Use:
- central gateway
- multiple app clusters
- tenant-to-cluster mapping table
- shared or split databases
- CDN for assets

Pros:
- scale selected tenants
- isolate noisy tenants
- improve reliability

---

## Phase C: Regional / Large Scale

Use:
- central gateway
- region-aware routing
- tenant placement by geography/load
- static assets via CDN
- app cluster by region
- optional tenant-specific dedicated instances for large customers

Pros:
- performance
- compliance flexibility
- scale control
- enterprise readiness

---

# 5. Tenant Resolution Strategy

Tenant resolution is one of the most important parts of the architecture.

The gateway should resolve tenant context from one or more of:

- login identity
- institution selection
- profile selection
- app config
- subdomain where applicable
- direct invitation or onboarding URL
- demo role selection
- stored recent tenant preference (where valid)

Output of resolution should include:
- tenant_id / institution_id
- target app host/cluster
- active profile
- allowed profile list
- module enables
- branding config
- runtime policy

---

# 6. Central Entry Response

The central runtime/auth layer should be able to return a structured bootstrap response.

Suggested fields:
- auth_status
- active_profile
- profiles
- institution_id
- campus_id if relevant
- target_app_base
- api_base
- asset_base
- feature_flags
- branding
- shell_policy
- app_version_policy
- demo_mode info if applicable

Rules:
- this response is the runtime handoff contract
- client shells should consume this to decide how to proceed
- future fields may be added without breaking existing shells

---

# 7. URL / Hostname Strategy

## 7.1 Public User Experience Goal
In native apps, users should not need to see raw URLs.

The shell should hide browser chrome and manage internal loading.

## 7.2 Browser Web Access
Browser users may still access branded URLs.
Possible models:

### Model A: Central Branded Entry
- app.gurukulgenius.com

Then user logs in and tenant is resolved centrally.

### Model B: Institution Subdomain Entry
- schoolname.gurukulgenius.com

Useful for:
- institution-branded browser access
- white-label future expansion

### Model C: Hybrid
Both central and institution-specific entry supported.

Recommended long-term:
Hybrid model.

---

# 8. Routing Models

## 8.1 Simple Shared Cluster Routing
All tenants go to same app cluster.
Tenant isolation handled in software.

Good for early stage.

## 8.2 Tenant-to-Cluster Routing
Each tenant is mapped to a cluster.

Examples:
- institution A -> cluster 1
- institution B -> cluster 2

Useful when:
- scale grows
- certain tenants are larger
- noisy neighbor isolation is needed

## 8.3 Region-Based Routing
Tenant mapped by geography.

Examples:
- India South
- India West
- International

Useful when:
- latency matters
- regulations differ
- scale increases

## 8.4 Dedicated Tenant Routing
Large institutions can have dedicated infrastructure.

Use for:
- premium enterprise customers
- compliance-heavy customers
- large school groups

---

# 9. Asset Serving Strategy

## 9.1 Initial Strategy
Serve assets from central/shared app layer if needed.

## 9.2 Scaled Strategy
Move assets to CDN.

Recommended asset categories:
- app JS
- CSS
- icons
- shared images
- help/demo assets
- shell bootstrap assets

Rules:
- use versioned asset paths or cache-busting
- support controlled rollout
- avoid stale shell/app mismatch

---

# 10. API Routing Strategy

Two broad models are possible.

## Model A: Central API Gateway + Internal Routing
Client calls one API base.
Gateway routes internally to correct service/tenant cluster.

Pros:
- simple client config
- strong control
- easy policy enforcement

## Model B: Tenant-Specific API Base
Bootstrap tells client which API base to use.

Pros:
- easier cluster separation
- simpler horizontal scale per tenant

Recommended practical model:
Use central bootstrap and allow tenant-specific API base in returned config.
This keeps flexibility.

---

# 11. Session & Token Routing Rules

Authentication should be centrally trusted, but tenant scope must remain explicit.

Rules:
- auth/session validates at central or shared auth layer
- tenant scope must always be attached in runtime context
- server routing should never trust only client-visible tenant switching without validation
- profile switch must re-resolve authorization and possibly routing

---

# 12. App Shell Routing Rules

In Android/iOS/Windows/macOS shells:

- shell opens central entry
- central resolves tenant
- shell loads target app internally
- shell does not expose manual browser navigation
- shell can refresh routing policy when session/profile changes

This lets you re-route users to new clusters/servers without reinstalling the app.

---

# 13. Dynamic Redirection Benefits

By controlling routing centrally, you can:

- move institutions to new servers
- split large customers later
- turn on region-aware routing
- perform maintenance rerouting
- migrate tenants gradually
- support server failover strategies later

This is exactly why central entry + target server resolution is a strong design choice.

---

# 14. Custom Domain Strategy

Institutions may eventually want custom domains.

Examples:
- portal.schoolname.edu
- app.schoolname.org

Recommended strategy:
- keep central auth/runtime model
- support institution custom domain as branded browser entry
- map custom domain to institution record
- still allow internal cluster routing after login/bootstrap

This should be optional, not required for MVP.

---

# 15. Demo Routing Strategy

Demo mode should be handled through central entry.

Flow:
- user clicks Try Demo
- chooses demo role
- central creates or assigns demo context
- central returns demo target config
- client loads real app screens in demo-safe mode

Rules:
- demo must not bypass central runtime policy
- demo should not have direct arbitrary tenant access
- demo writes remain blocked or locally simulated

---

# 16. Maintenance & Failover Routing

The central gateway should be able to return alternate runtime states such as:

- maintenance mode
- force update required
- failover target cluster
- temporary read-only mode
- degraded mode

Examples:
- target cluster unavailable -> route to maintenance page or backup
- shell too old -> require update
- database migration window -> read-only banner

---

# 17. Deployment Environments

At minimum, define separate environments:

- local
- development
- staging
- production
- demo/sandbox

Rules:
- never mix demo data and production tenant data unsafely
- central routing should understand environment boundaries
- staging shells/web should not accidentally point at production routing

---

# 18. Observability & Routing Analytics

Track:
- tenant-to-cluster mapping
- bootstrap latency
- app load latency
- redirect success/failure
- auth bootstrap errors
- routing change history
- per-cluster usage
- shell version by tenant
- failed tenant resolution attempts

This helps:
- support
- migration planning
- scale decisions
- outage response

---

# 19. Security Rules

- tenant routing decisions must be server-validated
- no client-controlled arbitrary tenant target host trust
- bootstrap response must be signed/trusted via standard secure transport/session
- app shells must use secure HTTPS endpoints only
- auth and routing metadata must not leak hidden tenant details unnecessarily
- custom domains must be institution-verified before routing activation

---

# 20. Recommended MVP Deployment Model

For MVP, use:

- central entry endpoint
- one shared app cluster
- one shared database cluster
- bootstrap response that already includes `target_app_base` and `api_base`
- shell/browser clients built to respect routing config

Even if all targets initially point to the same cluster, build the routing contract now.
This future-proofs the platform.

---

# 21. Recommended Growth Upgrade Path

## Stage 1
- one app cluster
- one DB cluster
- central runtime bootstrap

## Stage 2
- split large institutions to separate app clusters
- move static assets to CDN

## Stage 3
- add regional clusters
- tenant placement service
- dedicated enterprise tenant options

---

# 22. Non-Negotiable Rules

- all clients enter through central routing/bootstrap logic
- tenant resolution must be server-driven
- routing contract must support future redirection without app reinstall
- app shells must hide raw browser navigation
- target hosts must be configurable centrally
- MVP may be physically simple but logically future-ready