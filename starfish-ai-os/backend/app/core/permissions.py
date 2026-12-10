"""Role based access control.

Milestone 1 keeps the role to permission map in code so it is reviewable and testable.
Milestone 2 moves roles, permissions and branch access into the roles, permissions and
user_branch_access tables, with this map as the seed.
"""

from enum import StrEnum


class Role(StrEnum):
    CEO = "ceo"
    BOARD = "board"
    ADMIN = "admin"
    BRANCH_MANAGER = "branch_manager"
    DEPARTMENT_MANAGER = "department_manager"
    EMPLOYEE = "employee"
    AUDITOR = "auditor"


class Permission(StrEnum):
    DASHBOARD_VIEW = "dashboard:view"
    COMPANY_VIEW_ALL_BRANCHES = "company:view_all_branches"
    AGENTS_VIEW = "agents:view"
    AGENTS_MANAGE = "agents:manage"
    AI_KILL_SWITCH = "ai:kill_switch"
    TASKS_VIEW = "tasks:view"
    TASKS_MANAGE = "tasks:manage"
    APPROVALS_DECIDE = "approvals:decide"
    AUDIT_VIEW = "audit:view"
    SETTINGS_MANAGE = "settings:manage"


_ALL = frozenset(Permission)

ROLE_PERMISSIONS: dict[Role, frozenset[Permission]] = {
    Role.CEO: _ALL,
    Role.BOARD: frozenset(
        {
            Permission.DASHBOARD_VIEW,
            Permission.COMPANY_VIEW_ALL_BRANCHES,
            Permission.AGENTS_VIEW,
            Permission.TASKS_VIEW,
            Permission.AUDIT_VIEW,
        }
    ),
    Role.ADMIN: frozenset(
        {
            Permission.DASHBOARD_VIEW,
            Permission.COMPANY_VIEW_ALL_BRANCHES,
            Permission.AGENTS_VIEW,
            Permission.AGENTS_MANAGE,
            Permission.TASKS_VIEW,
            Permission.SETTINGS_MANAGE,
            Permission.AUDIT_VIEW,
        }
    ),
    Role.BRANCH_MANAGER: frozenset(
        {
            Permission.DASHBOARD_VIEW,
            Permission.AGENTS_VIEW,
            Permission.TASKS_VIEW,
            Permission.TASKS_MANAGE,
            Permission.APPROVALS_DECIDE,
        }
    ),
    Role.DEPARTMENT_MANAGER: frozenset(
        {
            Permission.DASHBOARD_VIEW,
            Permission.TASKS_VIEW,
            Permission.TASKS_MANAGE,
            Permission.APPROVALS_DECIDE,
        }
    ),
    Role.EMPLOYEE: frozenset({Permission.TASKS_VIEW}),
    Role.AUDITOR: frozenset(
        {Permission.DASHBOARD_VIEW, Permission.COMPANY_VIEW_ALL_BRANCHES, Permission.AUDIT_VIEW}
    ),
}


def permissions_for(roles: list[Role]) -> frozenset[Permission]:
    granted: set[Permission] = set()
    for role in roles:
        granted |= ROLE_PERMISSIONS.get(role, frozenset())
    return frozenset(granted)
