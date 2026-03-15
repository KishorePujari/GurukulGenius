# 03 Deployment and Scaling

## Scale Targets
Design for:
- 1 lakh+ active users
- large attendance bursts in school start hours
- fee payment spikes on due dates
- exam result spikes
- notification fanout bursts

## Scaling Strategies
### Horizontal Scaling
- stateless API nodes
- queue workers
- background schedulers
- read replicas

### Regionalization
Examples:
- India South cluster
- India West cluster
- India North cluster
- UAE cluster
- Global default cluster

### Cost Control
- shared infra for small institutions
- premium dedicated infra only when required
- archival of historical data
- CDN for static assets
- queue-based async notifications
- use in-app and push before SMS when possible
- configurable retention for media, logs, and reports

### Reliability
- retries for transient failures
- dead-letter queue
- health and readiness checks
- rolling deploys
- backup and restore drills
