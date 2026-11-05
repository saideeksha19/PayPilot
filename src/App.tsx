/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { ToastContainer } from './components/common/ToastContainer';
import { LoginScreen } from './components/auth/LoginScreen';
import { LandingPage } from './components/landing/LandingPage';

// Pages
import { DashboardPage } from './pages/DashboardPage';
import { AgentsPage } from './pages/AgentsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { PoliciesPage } from './pages/PoliciesPage';
import { SecurityPage } from './pages/SecurityPage';
import { AttackLabPage } from './pages/AttackLabPage';
import { AuditPage } from './pages/AuditPage';
import { SettingsPage } from './pages/SettingsPage';

// Modals
import { SimulateSpendModal } from './components/modals/SimulateSpendModal';
import { CreateAgentModal } from './components/modals/CreateAgentModal';
import { CreatePolicyModal } from './components/modals/CreatePolicyModal';
import { AIPolicyAssistantModal } from './components/modals/AIPolicyAssistantModal';
import { ApprovalDetailModal } from './components/modals/ApprovalDetailModal';
import { ApprovalRequest } from './types';

const MainLayout: React.FC = () => {
  const { currentPage, approvals, dataError, isLoadingData, refreshData } = useApp();

  // Modals state
  const [isSimulateModalOpen, setIsSimulateModalOpen] = useState(false);
  const [isCreateAgentModalOpen, setIsCreateAgentModalOpen] = useState(false);
  const [isCreatePolicyModalOpen, setIsCreatePolicyModalOpen] = useState(false);
  const [isAIAssistantModalOpen, setIsAIAssistantModalOpen] = useState(false);
  const [activeApproval, setActiveApproval] = useState<ApprovalRequest | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleOpenApprovalModal = (approvalOrTxId: string) => {
    const found = approvals.find(a => a.id === approvalOrTxId || a.transactionId === approvalOrTxId);
    if (found) {
      setActiveApproval(found);
    }
  };

  return (      <div className="dashboard-shell flex h-screen overflow-hidden font-sans bg-white text-primary">
      {/* Sidebar Navigation */}
      <Sidebar mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-[#071426]/60 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <Header 
          onOpenSimulateModal={() => setIsSimulateModalOpen(true)}
          onOpenCreateAgentModal={() => setIsCreateAgentModalOpen(true)}
          onOpenNav={() => setMobileNavOpen(true)}
        />

        {isLoadingData && (
          <div className="h-0.5 bg-moonlight/60 overflow-hidden shrink-0">
            <div className="h-full w-1/3 bg-electric animate-pulse" />
          </div>
        )}

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto">
          {dataError && (              <div className="m-4 p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
              <span>Server data refresh failed: {dataError}</span>
              <button
                onClick={() => void refreshData().catch(() => undefined)}
                className="px-2.5 py-1 rounded font-semibold bg-white border border-rose-200 hover:bg-rose-100"
              >
                Retry
              </button>
            </div>
          )}

          {currentPage === 'dashboard' && (
            <DashboardPage 
              onOpenSimulateModal={() => setIsSimulateModalOpen(true)}
              onOpenApprovalModal={handleOpenApprovalModal}
            />
          )}

          {currentPage === 'agents' && (
            <AgentsPage 
              onOpenCreateAgentModal={() => setIsCreateAgentModalOpen(true)}
              onOpenSimulateModal={() => setIsSimulateModalOpen(true)}
            />
          )}

          {currentPage === 'transactions' && (
            <TransactionsPage 
              onOpenSimulateModal={() => setIsSimulateModalOpen(true)}
              onOpenApprovalModal={handleOpenApprovalModal}
            />
          )}

          {currentPage === 'approvals' && (
            <ApprovalsPage 
              onOpenApprovalModal={handleOpenApprovalModal}
            />
          )}

          {currentPage === 'policies' && (
            <PoliciesPage 
              onOpenCreatePolicyModal={() => setIsCreatePolicyModalOpen(true)}
              onOpenAIAssistantModal={() => setIsAIAssistantModalOpen(true)}
            />
          )}

          {currentPage === 'risk' && (
            <SecurityPage />
          )}

          {currentPage === 'attack-lab' && (
            <AttackLabPage />
          )}

          {currentPage === 'audit' && (
            <AuditPage />
          )}

          {currentPage === 'settings' && (
            <SettingsPage />
          )}
        </main>
      </div>

      {/* Modals */}
      <SimulateSpendModal
        isOpen={isSimulateModalOpen}
        onClose={() => setIsSimulateModalOpen(false)}
      />

      <CreateAgentModal
        isOpen={isCreateAgentModalOpen}
        onClose={() => setIsCreateAgentModalOpen(false)}
      />

      <CreatePolicyModal
        isOpen={isCreatePolicyModalOpen}
        onClose={() => setIsCreatePolicyModalOpen(false)}
      />

      <AIPolicyAssistantModal
        isOpen={isAIAssistantModalOpen}
        onClose={() => setIsAIAssistantModalOpen(false)}
      />

      <ApprovalDetailModal
        approval={activeApproval}
        onClose={() => setActiveApproval(null)}
      />
    </div>
  );
};

const AuthGate: React.FC = () => {
  const { authUser, isBootstrapping } = useApp();
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    if (!authUser) {
      setShowLogin(false);
    }
  }, [authUser]);

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-moonlight">
        <div className="flex flex-col items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-electric text-white shadow-[0_0_40px_rgba(57,120,246,0.32)]">
            <span className="h-5 w-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
          </div>
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-electric">
            Connecting to PayPilot
          </div>
        </div>
      </div>
    );
  }

  if (!authUser) {
    if (showLogin) {
      return <LoginScreen onBack={() => setShowLogin(false)} />;
    }
    return (
      <LandingPage
        isAuthenticated={false}
        onSignIn={() => setShowLogin(true)}
        onEnterDashboard={() => setShowLogin(true)}
      />
    );
  }

  return <MainLayout />;
};

export default function App() {
  return (
    <AppProvider>
      <AuthGate />
      <ToastContainer />
    </AppProvider>
  );
}
