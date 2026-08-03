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
  createdAt: string;
  lists: List[];
}
