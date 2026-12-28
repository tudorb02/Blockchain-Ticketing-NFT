import { BrowserRouter, Route, Routes } from 'react-router';
import Layout from './components/Layout';
import { TransactionProvider } from './components/TransactionDialog';
import CheckInPage from './pages/CheckInPage';
import EventPage from './pages/EventPage';
import EventsPage from './pages/EventsPage';
import MyTicketsPage from './pages/MyTicketsPage';
import NotFoundPage from './pages/NotFoundPage';
import OrganizerPage from './pages/OrganizerPage';
import { ChainProvider } from './state/ChainProvider';
import { WalletProvider } from './state/WalletProvider';

export default function App() {
  return (
    <ChainProvider>
      <WalletProvider>
        <TransactionProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<EventsPage />} />
                <Route path="eveniment/:id" element={<EventPage />} />
                <Route path="biletele-mele" element={<MyTicketsPage />} />
                <Route path="organizator" element={<OrganizerPage />} />
                <Route path="intrare" element={<CheckInPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </TransactionProvider>
      </WalletProvider>
    </ChainProvider>
  );
}
