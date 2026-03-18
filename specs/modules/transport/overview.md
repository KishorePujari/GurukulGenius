# Transport Module Overview

The Transport module manages vehicles, routes, stops, trips, boarding/deboarding, driver compliance, vehicle compliance, live map visibility, and parent/student transport alerts.

This module is responsible for:

- vehicle master
- driver assignment
- route and stop management
- route planning and optimization readiness
- trip schedules
- live vehicle tracking
- boarding/deboarding records
- transport attendance visibility
- parent alerts
- panic / SOS support
- driver compliance monitoring
- vehicle document compliance monitoring
- map-based fleet overview
- trip history and operational reporting

This module supports:

- schools
- colleges
- universities
- training institutes where transport is offered

It integrates with:

- institution management
- master data
- students
- staff HR
- communication
- notification architecture
- reporting framework
- security / visitor / pickup workflows

---

# Core Concepts

## Vehicle
A transport asset such as a bus, van, or other institution-operated vehicle.

## Driver
A staff member assigned to operate a vehicle or route.

## Route
An ordered stop sequence for pickup/drop.

## Trip
A dated or scheduled route execution.

## Boarding / Deboarding
Events recording when a student boarded or left the vehicle.

## Compliance
Validity and status tracking for:
- driving license
- insurance
- pollution certificate
- fitness certificate
- permit
- registration
- other required vehicle/driver documents

## Fleet View
A map-based operational overview of all active vehicles in the institution.

---

# Key Rules

- all transport data is tenant-scoped
- campus must align to institution
- vehicle and driver assignments must be valid and active
- document expiry and compliance must be tracked and alertable
- boarding/deboarding must remain auditable
- live map views must remain institution-scoped
- parent-facing location/alert visibility must only expose authorized child-related data