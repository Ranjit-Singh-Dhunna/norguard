export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
  needsNameSetup?: boolean;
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

export interface AuthFeedback {
  kind: 'ok' | 'err';
  text: string;
}

export interface SocialSnapshot {
  mode: 'supabase' | 'local';
  user: UserProfile | null;
  friends: FriendEntry[];
  incomingRequests: FriendEntry[];
  outgoingRequests: FriendEntry[];
  incomingInvites: GameInvite[];
  outgoingInvites: GameInvite[];
}

export interface SocialProvider {
  readonly mode: 'supabase' | 'local';
  getSnapshot(): Promise<SocialSnapshot>;
  requestEmailCode(email: string): Promise<{ message: string }>;
  verifyEmailCode(email: string, code: string): Promise<{ isNewUser: boolean }>;
  updateDisplayName(name: string): Promise<void>;
  signOut(): Promise<void>;
  addFriendByEmail(email: string): Promise<{ message: string }>;
  respondFriendRequest(friendshipId: string, accept: boolean): Promise<void>;
  removeFriend(friendshipId: string): Promise<void>;
  sendGameInvite(recipientId: string, roomCode: string): Promise<void>;
  respondGameInvite(inviteId: string, status: 'accepted' | 'declined'): Promise<void>;
  subscribe(onChange: () => void): () => void;
}
