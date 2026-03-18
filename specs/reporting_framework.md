# Reporting Framework

The Gurukul Genius platform must support a configurable reporting system.

Reports must be customizable per institution without requiring code changes.

The system must support:

- PDF reports
- Excel exports
- CSV exports
- dashboard reports
- printable certificates
- fee receipts
- report cards
- ID cards

Reports must scale across institutions while respecting tenant isolation.

---

# 1. Reporting Architecture

Reports follow a template-driven architecture.

Report Generation Flow:

User Request
→ Report Engine
→ Data Query Layer
→ Template Renderer
→ Output Generator
→ Download / Email / Print

Reports must not be hardcoded in backend code.

Templates must define layout and rendering rules.

---

# 2. Report Template System

Each report must be driven by templates.

Template types:

- PDF template
- Excel template
- HTML template

Templates must support:

- layout configuration
- field bindings
- table definitions
- formatting rules
- institution branding

Templates must be customizable per institution.

---

# 3. Report Template Structure

Templates must define:

- report name
- report code
- supported output formats
- data source
- layout definition
- fields and bindings
- filters

Example:

Report: Student Attendance Report

Fields:

student_name  
class  
attendance_percentage  
present_days  
absent_days

---

# 4. Template Customization

Institutions may customize:

- report header
- logo
- footer text
- field labels
- visible columns
- column ordering
- color scheme
- watermark
- page orientation

Example:

School A:

"Attendance Report – ABC School"

School B:

"Student Attendance Statement"

Same underlying data, different presentation.

---

# 5. Report Categories

Reports belong to domains.

## Academic Reports

- report cards
- attendance reports
- subject performance
- student progress analytics

## Finance Reports

- fee receipts
- fee payment history
- fee defaulters
- income reports
- expense reports

## HR Reports

- staff attendance
- payroll summaries
- leave reports

## Operational Reports

- transport usage
- library activity
- hostel occupancy
- visitor logs

## Institutional Reports

- admission analytics
- enrollment statistics
- academic trends

---

# 6. Report Output Formats

Supported formats:

PDF  
Excel  
CSV  
HTML

Rules:

- PDF must be printable
- Excel must support pivot/analysis
- CSV must support bulk export
- HTML must support browser preview

---

# 7. Report Filters

Reports must support filters.

Common filters:

institution  
campus  
academic_year  
course  
class  
section  
date_range

Filters must be defined in template metadata.

---

# 8. Report Scheduling

Reports may be scheduled.

Examples:

- daily attendance summary
- weekly transport report
- monthly fee summary

Scheduled reports may:

- email administrators
- appear in dashboard
- generate downloadable files

---

# 9. Report Access Control

RBAC permissions must control report access.

Example permissions:

reports.view  
reports.generate  
reports.export  
reports.configure

Example:

Teacher may view class attendance reports.

Finance admin may generate fee reports.

---

# 10. Tenant Isolation

Reports must enforce tenant boundaries.

Rules:

- all report queries must filter by `institution_id`
- cross-institution reporting allowed only for company roles
- exported data must not mix tenants

---

# 11. Report Performance Strategy

Large reports must use optimized queries.

Strategies:

- indexed query filters
- summary tables
- precomputed analytics tables
- async report generation for heavy reports

Example:

Large attendance report → generated as background job.

---

# 12. Report Branding

Each institution may configure:

- logo
- header text
- footer text
- signature lines
- watermark
- seal/stamp

These must render automatically in templates.

---

# 13. Certificate Templates

Certain reports are certificates.

Examples:

- transfer certificate
- bonafide certificate
- conduct certificate

Certificate templates must support:

- text blocks
- field placeholders
- signature areas
- official seal images

---

# 14. Template Storage

Report templates must be stored in database.

Suggested tables:

report_templates  
report_template_fields  
report_template_layouts

Templates may include:

- HTML layout
- JSON layout metadata

---

# 15. Export Logging

All report exports must be logged.

Log entries must include:

- user_id
- institution_id
- report type
- timestamp
- filter parameters

Sensitive reports must log export events.

---

# 16. Report Preview Mode

Users must preview reports before exporting.

Preview supports:

- HTML rendering
- filter adjustments
- template selection

---

# 17. Non-Negotiable Reporting Rules

All reports must:

- enforce tenant isolation
- respect RBAC permissions
- use template-driven layouts
- support institutional customization
- support PDF/Excel export
- log sensitive exports