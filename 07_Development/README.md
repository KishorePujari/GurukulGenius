# Development Workspace (Screen-by-Screen)

This folder drives implementation from requirements to production artifacts across:
- API service
- Web UI
- Android app
- iOS app
- Windows EXE app
- Packaging outputs (iOS package, Windows installer)

## Screen Development Workflow
1. Pick next screen from `SCREEN_EXECUTION_PLAN.md`.
2. Implement API contract first in `services/api` and `shared/contracts`.
3. Implement Web UI reference screen.
4. Implement Android + iOS wrappers/native bridges.
5. Implement Windows app parity.
6. Execute UAT cases and update traceability.

## Mandatory Done Criteria Per Screen
- API endpoints implemented and authenticated.
- UI behavior implemented for default/loading/empty/error/no-access states.
- Permission checks enforced in UI + API.
- Android and iOS behavior validated in WebView/native wrapper.
- Windows EXE build path documented.
- Test evidence attached in UAT records.
