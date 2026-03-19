# Demo UI Flow

This document defines the complete demo experience for first-time users.

Goal:

- deliver “WOW” in < 60 seconds
- avoid empty states
- showcase key features
- guide user naturally toward signup/contact

---

# Implemented Flow (Current)

1. User opens `index.html` and clicks **Try Demo Experience**.
2. User lands on `demo_login.html`.
3. System fetches allowed demo roles from `GET /v1/auth/demo/roles`.
4. User selects role and clicks **Start Demo**.
5. System starts demo session using `POST /v1/auth/demo/start`.
6. User is redirected to `dashboard.html` with demo auth context.
7. Persistent demo banner is shown in shell.

Current role policy:
- Demo roles intentionally exclude company roles.
- `COMPANY_CEO` and `COMPANY_ASSOCIATE` must never be returned by demo roles API.

---

# Planned Enhancements (Not Yet Implemented)

- `demo_loading.html` animated setup transition.
- Guided tour overlays (dashboard -> attendance -> guru -> notifications).
- Conversion prompt screen after engagement.
- Contextual demo walkthrough by selected role.

---

# 1. Entry Point (Login Screen)

## UI Elements

- Login button
- Try Demo Experience (primary highlight)

## CTA

Try Demo Experience must be visually attractive:

- glowing button
- subtle animation
- tagline:

"Explore a live school in seconds ✨"

---

# 2. Demo Setup Animation Screen

## Screen: demo_loading.html

Purpose:
Create illusion of real system setup

## Sequence (2–4 seconds max)

Step animation:

1. "Creating your school..."
2. "Adding students..."
3. "Configuring attendance..."
4. "Preparing dashboard..."
5. "Loading AI insights..."

## UI Elements

- progress bar or circular loader
- animated icons
- subtle motion background

## Rules

- must feel fast
- must not exceed 4 seconds
- skippable after 1st second

---

# 3. Demo Dashboard Landing

## Screen: demo_dashboard.html

## First Impression (CRITICAL)

User must instantly see:

- colorful KPI cards
- charts
- notifications
- AI insights

## Overlay (auto-show)

"Welcome to your demo school 🎓  
Let me show you around"

Buttons:

- Start Tour
- Skip

---

# 4. Guided Demo Tour (Core WOW)

## Step 1: Dashboard

Highlight:

- attendance %
- fee collection
- alerts

Message:

"Everything you need is here — live insights in one place"

---

## Step 2: Take Attendance (BIG WOW)

Auto-navigate or highlight button:

"Let’s take attendance 👇"

Click → open attendance screen

---

# 5. Attendance Demo Screen

## Screen: demo_attendance.html

## UI Mode

- circular student images
- carousel focus (mobile)
- bulk actions

## Interaction

User taps:

- green = present
- red = absent

## Animation

- smooth color transitions
- ripple effect on selection
- progress indicator updates

## Overlay Tip

"Tap students to mark attendance  
Try marking a few 👇"

---

## After 3–5 actions

Show:

"Nice! Attendance updated 🎉"

---

# 6. Instant Insight Moment

Auto-trigger:

- attendance chart updates
- show:

"Live reports update instantly"

---

# 7. AI Guru Demo

## Trigger

Floating Guru icon pulses

User clicks OR auto prompt:

"Ask me anything 👋"

---

## Pre-filled suggestion:

"Show low attendance students"

## Response:

- list appears
- explanation shown

---

# 8. Fees Demo (Optional Step)

Navigate or highlight:

"Track fees easily"

Show:

- dues
- paid
- overdue

---

# 9. Notification Demo

Trigger:

- “Parent notified for absence”

Show:

- notification panel
- message preview

---

# 10. Conversion Screen (VERY IMPORTANT)

## Trigger

After 1–2 minutes OR when user exits flow

## Screen: demo_exit_prompt.html

Message:

"You just explored a live school system 🎓

Ready to create your own?"

Buttons:

- Create My School
- Talk to Sales
- Continue Exploring

---

# 11. Persistent Demo Banner

Always show:

"Demo Mode — data resets automatically"

---

# 12. Demo Restrictions

- no real data saved permanently
- limited export features
- limited admin actions

---

# 13. Demo Reset Rules

- session-based reset OR
- periodic reset (every X minutes)

---

# 14. Mobile Experience

- carousel-first UI
- bottom actions
- swipe interactions

---

# 15. UX Rules

- no empty screens
- no dead ends
- always guide next action
- animations must be smooth
- loading must feel instant

---

# 16. Key “WOW Moments”

- animated onboarding
- circular attendance UI
- real-time dashboard update
- AI Guru interaction
- smooth transitions

---

# 17. Success Criteria

User must:

- interact within 5 seconds
- perform at least 1 action
- understand value quickly
- feel system is powerful yet simple

---

# 18. Anti-Patterns (Avoid)

- blank dashboard
- too many forms
- long setup
- no guidance
- static demo (non-clickable)
