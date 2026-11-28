# ADR-013: Access Control by Role

**Date**: November 28, 2026
**Status**: Accepted (describes what is in production)
**Decision Makers**: Frontend development team
**Supersedes**: ADR-009 (RBAC System; removed on November 28, 2026)
**Related**: ADR-001 (Clean Architecture), ADR-004 (httpOnly Cookies)

## Context and Problem

ADR-009 described a Zustand `authStore` that kept the roles in `localStorage`, and admin
endpoints to grant and revoke roles. None of that was built: Zustand is not a dependency,
roles are never stored on the device, and the backend has no role-management endpoints.
ADR-009 described something that does not exist, so it was removed and this ADR records
how access is decided today.

The app has two different kinds of role:

- **Administrator**: global, a flag on the user (`user.is_admin`).
- **Organiser (CREATOR) and player (PLAYER)**: not global. They are the user's relation
  with **one** competition.

## Decision

### The backend decides; the frontend only adapts the UI

Every request is authorised by the API. The frontend hides what the user cannot do and
redirects away from screens they cannot use, but nothing it does grants access.

### Global administrator: `RoleGuard` on the route

- `user.is_admin` comes with the session (`useAuth`).
- `/admin/:seccion?` is wrapped in `ProtectedRoute` + `RoleGuard allowedRoles={Role.ADMIN}`.
  Without the role, `RoleGuard` redirects to `/unauthorized`.
- While the session is still unconfirmed, `RoleGuard` waits instead of deciding: the
  session kept on the device carries no privileges on purpose (`is_admin: false`), so
  deciding with it would send an administrator to `/unauthorized` after a network hiccup
  (FE #529).
- An administrator passes any `RoleGuard`.

### Per-competition roles: asked for each competition

- `useUserRoles(competitionId, userId)` calls `GET /api/v1/users/me/roles/{competitionId}`
  through `getUserRolesUseCase` (composition root) and returns `isAdmin`, `isCreator` and
  `isPlayer`.
- Until the answer for the current competition and user arrives, all three are `false`.
  An answer for another competition or another user is never shown, and on any error the
  result is no role at all.
- Who manages a competition is one rule, `puedeGestionarLaCompeticion`: whoever created
  it, whoever has the organiser role in it, or an administrator, and never without an
  identified user. The competition page, the schedule and "can be finished" all use it.
- Routes under `/creator/competitions/:id/...` are protected by `ProtectedRoute` only:
  the screen asks for the roles in that competition and shows management controls only
  with `canManage`. The schedule is also reachable read-only at `/competitions/:id/schedule`.

### Role names

`src/domain/value_objects/Role.js` holds the names (`ADMIN`, `CREATOR`, `PLAYER`), frozen.
The hierarchy Admin > Creator > Player is applied by `RoleGuard`: an administrator passes
every guard, and an organiser passes a guard that asks for `PLAYER`.

## Consequences

### Positive

1. Roles never live on the device: there is nothing in `localStorage` to tamper with, and
   a stale role cannot outlive the session.
2. Organiser rights are exactly the backend's, competition by competition.
3. One rule for "who manages" instead of several copies that could drift apart.

### Negative

1. Each competition screen makes one extra request for the roles.
   - *Mitigation*: it is cancelled when the competition or the user changes, and controls
     stay hidden (not flickering) until it answers.
2. `RoleGuard` still accepts a `user.roles` array that the backend does not send today.
   - It is harmless (it only adds names) and would let global roles arrive later without
     changing the guard.

## Rejected Alternatives

- **A global store for roles (Zustand or similar, as ADR-009 proposed)**: it would cache
  per-competition roles across competitions and keep privileges on the device. Context +
  hooks (ADR-002) is enough.
- **Fine-grained permissions (PBAC)**: three roles cover every screen; revisit if
  different kinds of administrator are ever needed.

## Change History

- **2026-11-28**: Created, superseding ADR-009.
