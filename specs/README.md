# Specs Index

This `Specs` folder is organized in EasyBiz-style with:
- top-level platform requirements and architecture docs
- module-wise screen and technical specs under `modules/`

## Top-level docs
- `GURUKUL_REQUIREMENTS.md`
- `SCREENS.md`
- `system_architecture.md`
- `api_overview.md`
- `API_TEST_CHECKLIST.md`
- `data_model_overview.md`
- `testing_strategy.md`
- `platform/UI_IMPLEMENTATION_AGENT_GUIDE.md` (current UI implementation cheat sheet for AI agents)
- `platform/UI_TOKENS_REFERENCE.md` (current CSS token dictionary + mode/theming contract)

## Module docs
Each module folder contains:
- `screens.md` (user-facing screen scope)
- `technical_spec.md` (API/schema/enforcement scope)
- `api_contracts.md` (endpoint inventory, payload skeletons, RBAC/error notes)
- optional `workflows.md` where needed

## Important
These docs are implementation-aligned to current codebase state, not only long-term target scope.
