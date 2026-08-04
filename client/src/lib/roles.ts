import type { Role } from '../types';

/**
 * Copia dei permessi del server, usata solo per decidere cosa disegnare.
 *
 * Non è un controllo di sicurezza: il vero cancello è `lib/roles.js` sul
 * server, che risponde 403 a chi prova lo stesso. Serve a non mostrare pulsanti
 * che restituirebbero soltanto un errore — nascondere un'azione vietata è
 * cortesia verso chi guarda, non protezione.
 */

export const ROLES: Role[] = ['owner', 'admin', 'member', 'viewer'];

const RANK: Record<Role, number> = { owner: 3, admin: 2, member: 1, viewer: 0 };

const PERMISSIONS: Record<Role, string[]> = {
  owner: [
    'workspace:read', 'workspace:update', 'workspace:delete',
    'member:invite', 'member:role', 'member:remove',
    'board:create', 'board:update', 'board:delete',
    'content:write',
  ],
  admin: [
    'workspace:read', 'workspace:update',
    'member:invite', 'member:role', 'member:remove',
    'board:create', 'board:update', 'board:delete',
    'content:write',
  ],
  member: ['workspace:read', 'board:create', 'board:update', 'content:write'],
  viewer: ['workspace:read'],
};

export function can(role: Role | undefined, permission: string): boolean {
  return role ? PERMISSIONS[role].includes(permission) : false;
}

/** Se chi agisce può assegnare o togliere un certo ruolo. */
export function canAssignRole(actorRole: Role, targetRole: Role): boolean {
  if (targetRole === 'owner') return actorRole === 'owner';
  return RANK[actorRole] > RANK[targetRole] || actorRole === 'owner';
}
