import { type ReactNode } from 'react';
import { CardApplicationProvider } from './context/CardApplicationContext';
import { ChatProvider } from './context/ChatContext';
import { ElectionProvider } from './context/ElectionContext';
import { EventsProvider } from './context/EventsContext';
import { FinanceProvider } from './context/FinanceContext';
import { GalleryProvider } from './context/GalleryContext';
import { InventoryProvider } from './context/InventoryContext';
import { MembersProvider } from './context/MembersContext';
import { NoticeMeetingProvider } from './context/NoticeMeetingContext';
import { RoleViewProvider } from './context/RoleViewContext';
import { SmsProvider } from './context/SmsContext';
import { SocialProvider } from './context/SocialContext';
import { SportsProvider } from './context/SportsContext';
import { TournamentProvider } from './context/TournamentContext';
import { ClubWorkspaceRoutes } from './components/ClubWorkspaceRoutes';
import { type ToastMessage } from './components/Toast';

export function AuthenticatedClubShell({
  showToast,
  toast,
  onDismissToast,
  gateNotice,
  clearGateNotice,
  rootElement,
}: {
  showToast: (type: 'success' | 'error', text: string) => void;
  toast: ToastMessage | null;
  onDismissToast: () => void;
  gateNotice?: string | null;
  clearGateNotice?: () => void;
  rootElement?: ReactNode;
}) {
  return (
    <RoleViewProvider>
      <MembersProvider>
        <FinanceProvider>
          <NoticeMeetingProvider>
            <EventsProvider>
              <ChatProvider>
                <SportsProvider>
                  <TournamentProvider>
                    <InventoryProvider>
                      <SocialProvider>
                        <CardApplicationProvider>
                          <ElectionProvider>
                            <GalleryProvider>
                              <SmsProvider>
                                <ClubWorkspaceRoutes
                                  showToast={showToast}
                                  toast={toast}
                                  onDismissToast={onDismissToast}
                                  gateNotice={gateNotice}
                                  clearGateNotice={clearGateNotice}
                                  rootElement={rootElement}
                                />
                              </SmsProvider>
                            </GalleryProvider>
                          </ElectionProvider>
                        </CardApplicationProvider>
                      </SocialProvider>
                    </InventoryProvider>
                  </TournamentProvider>
                </SportsProvider>
              </ChatProvider>
            </EventsProvider>
          </NoticeMeetingProvider>
        </FinanceProvider>
      </MembersProvider>
    </RoleViewProvider>
  );
}
