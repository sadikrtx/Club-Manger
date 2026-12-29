import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { ChatRoomId } from '../types/chat';

export function ChatPage() {
  const location = useLocation();
  const { firebaseUser } = useAuth();
  const { isCommittee } = useChat();
  const uid = firebaseUser?.uid || '';

  if (location.pathname !== '/chat' && location.pathname !== '/chat/') {
    return null;
  }

  let savedRoom: string | null = null;
  try {
    savedRoom =
      (uid ? localStorage.getItem(`clubmanager_last_chat_room_${uid}`) : null) ||
      localStorage.getItem('clubmanager_last_chat_room');
  } catch {
    savedRoom = null;
  }

  const targetRoom =
    isCommittee && savedRoom === ChatRoomId.COMMITTEE
      ? ChatRoomId.COMMITTEE
      : ChatRoomId.GENERAL;

  return <Navigate to={`/chat/${targetRoom}`} replace />;
}
