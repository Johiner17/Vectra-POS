import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import PwaUpdateBanner from './components/PwaUpdateBanner';
import LaunchSplash from './components/LaunchSplash';
import { PwaInstallProvider } from './contexts/PwaInstallContext';
import LicenseGate from './components/LicenseGate';
import SafeModeRoute from './components/SafeModeRoute';
import Dashboard from './pages/Dashboard';
import POS from './pages/POS';
import Inventory from './pages/Inventory';
import Sales from './pages/Sales';
import CurrencyPage from './pages/CurrencyPage';
import Settings from './pages/Settings';
import Layout from './components/Layout';
import Customization from './pages/Customization';
import Reports from './pages/Reports';
import CashFlow from './pages/CashFlow';

function App() {
    return (
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <PwaInstallProvider>
                <Toaster position="top-right" />
                <PwaUpdateBanner />
                <LaunchSplash />
                <LicenseGate>
                    <Routes>
                        <Route path="/login" element={<Navigate to="/pos" replace />} />

                        <Route path="/" element={<Layout />}>
                            <Route index element={<Navigate to="/pos" replace />} />
                            <Route path="dashboard" element={<SafeModeRoute><Dashboard /></SafeModeRoute>} />
                            <Route path="pos" element={<POS />} />
                            <Route path="inventory" element={<SafeModeRoute><Inventory /></SafeModeRoute>} />
                            <Route path="sales" element={<SafeModeRoute><Sales /></SafeModeRoute>} />
                            <Route path="currency" element={<SafeModeRoute><CurrencyPage /></SafeModeRoute>} />
                            <Route path="settings" element={<SafeModeRoute><Settings /></SafeModeRoute>} />
                            <Route path="customization" element={<SafeModeRoute><Customization /></SafeModeRoute>} />
                            <Route path="reports" element={<SafeModeRoute><Reports /></SafeModeRoute>} />
                            <Route path="cash-flow" element={<SafeModeRoute><CashFlow /></SafeModeRoute>} />
                            <Route path="*" element={<Navigate to="/pos" replace />} />
                        </Route>
                    </Routes>
                </LicenseGate>
            </PwaInstallProvider>
        </BrowserRouter>
    )
}

export default App;
