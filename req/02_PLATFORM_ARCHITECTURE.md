# 02 Platform Architecture

## Architecture Goals
- scale to lakhs of users
- reduce cost per institution
- support multi-region deployment
- central login experience
- allow regional/server sharding
- keep tenant isolation strong

## Core Topology
User Device -> Global Entry Gateway -> Central Authentication Service -> Tenant Resolver / Directory -> Region Router -> Regional API Cluster -> Domain Services -> Regional Database Cluster

## Components

### Global Entry Gateway
- first request entry point
- auth request routing
- rate limiting
- session validation handoff
- app version and device checks
- health based region routing

### Central Authentication Service
- mobile/email/username login
- password login
- OTP login
- biometric session bootstrap
- token issuance and refresh
- profile selection
- role-context selection
- password policy and lockout

### Tenant Resolver
- identify institution
- identify region cluster
- return next base URL / cluster endpoint
- return enabled modules and branding
- support migration of tenant between clusters

### Regional App Clusters
Can be divided by:
- state
- country
- customer size
- premium vs standard tier

## Routing Directory Table
- institution_id
- institution_code
- country_code
- state_code
- region_key
- cluster_base_url
- db_cluster_key
- app_tier
- active_status
- migration_status

## Mandatory Requirements
- all users must authenticate through central auth gateway
- central auth must return tenant routing metadata
- all tenant-owned records must carry institution_id
- campus-owned records should also carry campus_id where relevant
