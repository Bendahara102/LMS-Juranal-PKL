import { LmsProvider, useLms } from './context/LmsContext';
import { LoginView } from './components/LoginView';
import { AdminDashboard } from './components/AdminDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentDashboard } from './components/StudentDashboard';

function PortalRouter() {
  const { currentUser } = useLms();

  if (!currentUser) {
    return <LoginView />;
  }

  if (currentUser.role === 'admin') {
    return <AdminDashboard />;
  }

  if (currentUser.role === 'guru') {
    return <TeacherDashboard />;
  }

  return <StudentDashboard />;
}

export default function App() {
  return (
    <LmsProvider>
      <PortalRouter />
    </LmsProvider>
  );
}
