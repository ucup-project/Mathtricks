import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AuthModal } from './components/AuthModal';
import { CheckoutModal } from './components/CheckoutModal';
import { FeedbackWidget } from './components/FeedbackWidget';
import { ToastContainer } from './components/ToastContainer';
import { LandingPage } from './pages/LandingPage';
import { LearnPage } from './pages/LearnPage';
import { AdminPage } from './pages/AdminPage';
import { TermsPage } from './pages/TermsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/belajar" element={<Navigate to="/learn" replace />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/syarat-ketentuan" element={<Navigate to="/terms" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <FeedbackWidget />
        <AuthModal />
        <CheckoutModal />
        <ToastContainer />
      </AppProvider>
    </BrowserRouter>
  );
}
