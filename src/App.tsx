/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import type { AppView, GamePort } from './types/platform';
import { usePlatformStore } from './hooks/usePlatformStore';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { LobbyView } from './components/LobbyView';
import { GamePortsView } from './components/GamePortsView';
import { PortWorkspaceView } from './components/PortWorkspaceView';
import { WalletView } from './components/WalletView';
import { SwapView } from './components/SwapView';
import { FairnessView } from './components/FairnessView';
import { LedgerView } from './components/LedgerView';
import { SdkDocsView } from './components/SdkDocsView';
import { WalletModal, type WalletTab } from './components/WalletModal';
import { CurrencyPickerOverlay } from './components/CurrencyPickerOverlay';
import { ProfileMenuOverlay } from './components/ProfileMenuOverlay';
import { LoginModal } from './components/LoginModal';
import { ChatDrawer } from './components/ChatDrawer';
import { RegisterPortModal } from './components/RegisterPortModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ToastStack } from './components/ToastStack';

export default function App() {
  const store = usePlatformStore();
  const { state } = store;

  const [activeView, setActiveView] = useState<AppView>('lobby');
  const [selectedPortId, setSelectedPortId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalTab, setWalletModalTab] = useState<WalletTab>('deposit');
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);

  const [portModalOpen, setPortModalOpen] = useState(false);
  const [editingPort, setEditingPort] = useState<GamePort | null>(null);

  const [pendingDeletePortId, setPendingDeletePortId] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const selectedPort = selectedPortId
    ? state.gamePorts.find((p) => p.id === selectedPortId) || null
    : null;

  const closeAllOverlays = () => {
    setMobileMenuOpen(false);
    setWalletModalOpen(false);
    setCurrencyPickerOpen(false);
    setProfileMenuOpen(false);
    setLoginModalOpen(false);
    setChatDrawerOpen(false);
  };

  const openPortWorkspace = (portId: string) => {
    closeAllOverlays();
    setSelectedPortId(portId);
    setActiveView('port-workspace');
  };

  const openWalletModal = (tab: WalletTab = 'deposit') => {
    closeAllOverlays();
    setWalletModalTab(tab);
    setWalletModalOpen(true);
  };

  const openNewPortModal = () => {
    closeAllOverlays();
    setEditingPort(null);
    setPortModalOpen(true);
  };

  const openEditPortModal = (port: GamePort) => {
    setEditingPort(port);
    setPortModalOpen(true);
  };

  const handleConfirmDeletePort = () => {
    if (!pendingDeletePortId) return;
    store.deleteGamePort(pendingDeletePortId);
    if (selectedPortId === pendingDeletePortId) {
      setSelectedPortId(null);
      setActiveView('ports');
    }
    setPendingDeletePortId(null);
  };

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-canvas text-ink-primary">
      <Sidebar
        activeView={activeView}
        mobileOpen={mobileMenuOpen}
        gamePorts={state.gamePorts}
        onNavigate={(view) => {
          setActiveView(view);
          if (view !== 'port-workspace') setSelectedPortId(null);
        }}
        onOpenPort={openPortWorkspace}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeCurrency={state.activeCurrency}
          displayInUsd={state.displayInUsd}
          walletBalances={state.walletBalances}
          user={state.userProfile}
          onGoHome={() => {
            closeAllOverlays();
            setActiveView('lobby');
          }}
          onOpenCurrencyPicker={() => {
            closeAllOverlays();
            setCurrencyPickerOpen(true);
          }}
          onOpenWalletModal={() => openWalletModal('deposit')}
          onOpenProfileMenu={() => {
            closeAllOverlays();
            setProfileMenuOpen(true);
          }}
          onOpenLogin={() => {
            closeAllOverlays();
            setLoginModalOpen(true);
          }}
          onOpenMobileMenu={() => {
            closeAllOverlays();
            setMobileMenuOpen(true);
          }}
        />

        <main className="flex-1 w-full max-w-[1320px] mx-auto px-3.5 py-4 sm:px-6 sm:py-6">
          {activeView === 'lobby' && (
            <LobbyView
              gamePorts={state.gamePorts}
              chatCount={state.chatMessages.length}
              onNavigate={setActiveView}
              onOpenPort={openPortWorkspace}
              onOpenWalletModal={openWalletModal}
              onOpenChat={() => {
                closeAllOverlays();
                setChatDrawerOpen(true);
              }}
              onOpenRegisterPort={openNewPortModal}
            />
          )}

          {activeView === 'ports' && (
            <GamePortsView
              gamePorts={state.gamePorts}
              onOpenPort={openPortWorkspace}
              onEditPort={openEditPortModal}
              onOpenRegisterPort={openNewPortModal}
            />
          )}

          {activeView === 'port-workspace' && selectedPort && (
            <PortWorkspaceView
              port={selectedPort}
              activeCurrency={state.activeCurrency}
              walletBalances={state.walletBalances}
              activeSeedPair={state.activeSeedPair}
              bridgeLogs={store.bridgeLogs}
              onBack={() => setActiveView('ports')}
              onEditPort={openEditPortModal}
              onDeletePort={(portId) => setPendingDeletePortId(portId)}
              onSendBridgeMessage={store.handleBridgeMessage}
              onClearLogs={store.clearBridgeLogs}
              onOpenFairness={() => setActiveView('fairness')}
            />
          )}

          {activeView === 'wallet' && (
            <WalletView
              activeCurrency={state.activeCurrency}
              walletBalances={state.walletBalances}
              vaultBalances={state.vaultBalances}
              onSelectCurrency={store.setActiveCurrency}
              onOpenWalletModal={openWalletModal}
              onExportJson={store.exportStateJson}
              onImportJson={store.importStateJson}
              onRequestReset={() => setConfirmResetOpen(true)}
            />
          )}

          {activeView === 'swap' && (
            <SwapView
              activeCurrency={state.activeCurrency}
              walletBalances={state.walletBalances}
              ledger={state.ledger}
              onExecuteSwap={store.executeSwap}
            />
          )}

          {activeView === 'fairness' && (
            <FairnessView
              activeSeedPair={state.activeSeedPair}
              revealedSeedPairs={state.revealedSeedPairs}
              rollHistory={state.rollHistory}
              onUpdateClientSeed={store.updateClientSeed}
              onRotateSeedPair={store.rotateSeedPair}
            />
          )}

          {activeView === 'ledger' && <LedgerView ledger={state.ledger} />}

          {activeView === 'sdk' && (
            <SdkDocsView
              gamePorts={state.gamePorts}
              bridgeLogs={store.bridgeLogs}
              onOpenPort={openPortWorkspace}
            />
          )}
        </main>

        <footer className="border-t border-white/5 px-4 py-4 sm:px-6 text-[11px] text-ink-muted">
          <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2">
            <span>NanoVault · Local demo wallet, swap &amp; open game port hub</span>
            <span>No real currency · Local HMAC-SHA256 provably fair verification</span>
          </div>
        </footer>
      </div>

      {/* Overlays & Modals matching reference screenshots */}
      <WalletModal
        open={walletModalOpen}
        initialTab={walletModalTab}
        activeCurrency={state.activeCurrency}
        walletBalances={state.walletBalances}
        vaultBalances={state.vaultBalances}
        twoFactorEnabled={state.userProfile.twoFactorEnabled}
        onClose={() => setWalletModalOpen(false)}
        onOpenTransactions={() => setActiveView('ledger')}
        onToggleTwoFactor={store.toggleTwoFactor}
        onDeposit={store.depositCredits}
        onWithdraw={store.withdrawCredits}
        onTransferVault={store.transferVault}
        onSwap={store.executeSwap}
      />

      <CurrencyPickerOverlay
        open={currencyPickerOpen}
        activeCurrency={state.activeCurrency}
        displayInUsd={state.displayInUsd}
        hiddenCurrencies={state.hiddenCurrencies}
        walletBalances={state.walletBalances}
        onSelect={store.setActiveCurrency}
        onToggleUsd={store.toggleDisplayInUsd}
        onToggleHidden={store.toggleHiddenCurrency}
        onClose={() => setCurrencyPickerOpen(false)}
      />

      <ProfileMenuOverlay
        open={profileMenuOpen}
        user={state.userProfile}
        onClose={() => setProfileMenuOpen(false)}
        onNavigate={setActiveView}
        onOpenWallet={openWalletModal}
        onOpenLogin={() => setLoginModalOpen(true)}
        onSignOut={store.signOutLocal}
      />

      <LoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSignIn={store.signInLocal}
      />

      <ChatDrawer
        open={chatDrawerOpen}
        messages={state.chatMessages}
        rollHistory={state.rollHistory}
        onClose={() => setChatDrawerOpen(false)}
        onSendMessage={store.sendChatMessage}
      />

      <RegisterPortModal
        open={portModalOpen}
        existingPorts={state.gamePorts}
        editingPort={editingPort}
        onClose={() => {
          setPortModalOpen(false);
          setEditingPort(null);
        }}
        onSave={store.upsertGamePort}
      />

      <ConfirmModal
        open={Boolean(pendingDeletePortId)}
        title="Remove Custom Port?"
        description="This removes the port configuration from your local registry. Existing ledger records referencing its port ID will remain intact."
        confirmLabel="Remove Port"
        destructive
        onConfirm={handleConfirmDeletePort}
        onCancel={() => setPendingDeletePortId(null)}
      />

      <ConfirmModal
        open={confirmResetOpen}
        title="Reset Demo Data?"
        description="All local wallet balances, vault savings, swap history, fairness seeds, and custom ports will be restored to default allocations."
        confirmLabel="Reset Everything"
        destructive
        onConfirm={async () => {
          await store.resetPlatformData();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ToastStack toasts={store.toasts} onDismiss={store.dismissToast} />
    </div>
  );
}
