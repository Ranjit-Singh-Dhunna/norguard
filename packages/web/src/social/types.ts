export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
}

export interface FriendEntry {
  friendshipId: string;
  user: UserProfile;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
}

export interface GameInvite {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface SocialSnapshot {
  mode: 'supabase' | 'local';
  user: UserProfile | null;
  friends: FriendEntry[];
  incomingRequests: FriendEntry[];
  outgoingRequests: FriendEntry[];
  incomingInvites: GameInvite[];
}

export interface SocialProvider {
  readonly mode: 'supabase' | 'local';
  getSnapshot(): Promise<SocialSnapshot>;
  signUpWithEmail(email: string, password: string, displayName: string): Promise<{ message?: string }>;
  signInWithEmail(email: string, password: string): Promise<void>;
  sendMagicLink(email: string): Promise<{ message: string }>;
  signOut(): Promise<void>;
  addFriendByEmail(email: string): Promise<void>;
  respondFriendRequest(friendshipId: string, accept: boolean): Promise<void>;
  removeFriend(friendshipId: string): Promise<void>;
  sendGameInvite(recipientId: string, roomCode: string): Promise<void>;
  respondGameInvite(inviteId: string, status: 'accepted' | 'declined'): Promise<void>;
  subscribe(onChange: () => void): () => void;
}
