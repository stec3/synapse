/**
 * Chi puo' fare cosa dentro un workspace.
 *
 * I permessi sono definiti una volta sola, qui, come elenco di azioni per
 * ruolo. Sparpagliare controlli tipo `if (role === 'admin' || role === 'owner')`
 * dentro le rotte e' il modo sicuro per ritrovarsi, sei mesi dopo, con un
 * endpoint che ha dimenticato un ruolo e lascia passare chi non dovrebbe.
 */

const ROLES = ['owner', 'admin', 'member', 'viewer'];

// L'ordine conta: un ruolo puo' assegnarne solo di rango inferiore o pari al
// proprio, cosi' un admin non puo' nominare owner qualcun altro (nemmeno se
// stesso) e nessuno puo' scavalcare chi lo ha invitato.
const RANK = { owner: 3, admin: 2, member: 1, viewer: 0 };

const PERMISSIONS = {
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
    member: [
        'workspace:read',
        'board:create', 'board:update',
        'content:write',
    ],
    viewer: [
        'workspace:read',
    ],
};

function can(role, permission) {
    return Boolean(PERMISSIONS[role]?.includes(permission));
}

/** Se chi agisce puo' assegnare o togliere un certo ruolo. */
function canAssignRole(actorRole, targetRole) {
    if (!ROLES.includes(targetRole)) return false;
    // Solo un owner puo' creare un altro owner: e' l'unico grado che da'
    // anche il potere di cancellare il workspace.
    if (targetRole === 'owner') return actorRole === 'owner';
    return RANK[actorRole] > RANK[targetRole] || actorRole === 'owner';
}

module.exports = { ROLES, RANK, PERMISSIONS, can, canAssignRole };
