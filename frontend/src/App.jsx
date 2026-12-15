import { Loader2, MessageCircle } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import AuthPage from './components/AuthPage';
import ChatLayout from './components/ChatLayout';
import ScreenSecurityGuard from './components/ScreenSecurityGuard';

function AppShell() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center stage-bg text-[#6A040F] dark:text-[#FFBA08]">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#FFBA08] via-[#E85D04] to-[#9D0208] flex items-center justify-center mb-4 shadow-lg">
          <MessageCircle className="w-8 h-8 text-white" />
        </div>
        <div className="flex items-center gap-2 text-sm font-bold">
          <Loader2 className="w-4 h-4 animate-spin text-[#E85D04] dark:text-[#FFBA08]" />
          <span>Connecting to ChatWave...</span>
        </div>
      </div>
    );
  }

  return isAuthenticated ? (
    <ScreenSecurityGuard>
      <ChatLayout />
    </ScreenSecurityGuard>
  ) : (
    <AuthPage />
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
