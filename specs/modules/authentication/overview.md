# Authentication Module Overview

The Authentication module is responsible for secure access to the Gurukul Genius platform.

It provides a centralized login mechanism for all users across all institutions.

Authentication must support multi-tenant routing, role-based access control, and mobile-first usage.

All users authenticate through the **central authentication gateway**, after which the system determines the tenant and routes the user to the correct regional server.

---

## Supported Login Methods
- Mobile Number + pass word is default. + OTP is toggle switch, depends on what you configure at software capability level.

- Email + Password
- Username + Password
- Biometric login (mobile)
- Session token refresh

---

## Supported User Types

Company Users:
- Company CEO
- Company Associates

Institution Leadership:
- Chairman
- Super Admin
- Campus Admin
- Principal
- Vice Principal

Academic Users:
- Teacher
- Student
- Parent

Operational Users:
- HR Admin
- Librarian
- Security
- Driver
- Hostel Warden
- Store Manager

All these need to be stored in database and it can grow in future based on the need.

---

## Authentication Responsibilities

Authentication module must handle:

- user login
- token issuance
- session validation
- tenant identification
- role loading
- logout
- password reset
- OTP verification

---

## Architecture Flow

User Device  
→ Global Gateway  
→ Authentication Service  
→ Tenant Resolver  
→ Regional API Server