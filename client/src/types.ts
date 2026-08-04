export type Role = 'owner' | 'admin' | 'member' | 'viewer';

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  /** Amministratore dell'istanza, non di un workspace. Si assegna da riga di comando. */
  isAdmin?: boolean;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  isAdmin: boolean;
  disabledAt: string | null;
  _count: { memberships: number; comments: number };
}

export interface AdminWorkspace {
  id: string;
  name: string;
  createdAt: string;
  _count: { members: number; boards: number };
  members: { user: Pick<User, 'id' | 'name' | 'email'> }[];
}

export interface AdminOverview {
  utenti: AdminUser[];
  workspaces: AdminWorkspace[];
  totali: {
    utenti: number;
    sospesi: number;
    workspaces: number;
    board: number;
    list: number;
    card: number;
    comment: number;
  };
}

export interface Card {
  id: string;
  title: string;
  description: string;
  position: number;
  listId: string;
  createdAt: string;
}

export interface List {
  id: string;
  title: string;
  position: number;
  boardId: string;
  cards: Card[];
}

export interface Board {
  id: string;
  title: string;
  workspaceId: string;
  createdAt: string;
  lists: List[];
  // Il ruolo arriva insieme alla board: è il server a dire cosa può fare chi
  // sta guardando, invece di lasciarlo dedurre al client.
  role: Role;
}

export interface BoardSummary {
  id: string;
  title: string;
  workspaceId: string;
  createdAt: string;
}

export interface Member {
  id: string;
  role: Role;
  createdAt: string;
  user: Pick<User, 'id' | 'name' | 'email'>;
}

export interface Workspace {
  id: string;
  name: string;
  createdAt: string;
  role: Role;
  _count: { boards: number; members: number };
}

export interface WorkspaceDetail {
  id: string;
  name: string;
  createdAt: string;
  role: Role;
  boards: BoardSummary[];
  members: Member[];
}

export interface Invitation {
  id: string;
  email: string;
  role: Role;
  token: string;
  expiresAt: string;
  createdAt: string;
  link?: string;
}

export interface Comment {
  id: string;
  body: string;
  createdAt: string;
  cardId: string;
  authorId: string;
  author: Pick<User, 'id' | 'name' | 'email'>;
}

export interface CardDetail extends Card {
  comments: Comment[];
  role: Role;
}

export interface Activity {
  id: string;
  action: string;
  targetTitle: string;
  detail: string;
  workspaceId: string;
  boardId: string | null;
  cardId: string | null;
  createdAt: string;
  actor: Pick<User, 'id' | 'name'>;
}

export interface Notification {
  id: string;
  readAt: string | null;
  createdAt: string;
  activity: Activity & { workspace: { id: string; name: string } };
}

/** Chi sta guardando la board in questo momento. */
export interface Presence {
  id: string;
  name: string;
}

/** Cosa si vede di un invito prima di accettarlo, senza esserne ancora parte. */
export interface InvitationPreview {
  workspace: { id: string; name: string };
  role: Role;
  invitedBy: string;
  email: string;
}
