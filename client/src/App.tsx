import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ConnectionBanner } from './components/ConnectionBanner';
import { BackgroundBlobs } from './components/Decor';
import { Home } from './pages/Home';
import { Room } from './pages/Room';

export function App() {
  return (
    <BrowserRouter>
      <BackgroundBlobs />
      <ConnectionBanner />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/salon/:code" element={<Room />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
