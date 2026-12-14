import { renderRouter, screen } from 'expo-router/testing-library';

import VaultLayout from '@/app/(vault)/_layout';
import AccountScreen from '@/app/(vault)/account/[id]';
import AccountEditScreen from '@/app/(vault)/account/edit';
import CardScreen from '@/app/(vault)/card/[id]';
import CardEditScreen from '@/app/(vault)/card/edit';
import PaymentHistoryScreen from '@/app/(vault)/card/history';
import WalletScreen from '@/app/(vault)/index';
import ArchivedScreen from '@/app/(vault)/archived';
import BankScreen from '@/app/(vault)/bank/[id]';
import BackupScreen from '@/app/(vault)/backup';
import BanksScreen from '@/app/(vault)/banks';
import GiftBrandsScreen from '@/app/(vault)/gift-brands';
import ChangePasswordScreen from '@/app/(vault)/change-password';
import GiftScreen from '@/app/(vault)/gift/[id]';
import GiftEditScreen from '@/app/(vault)/gift/edit';
import GiftsScreen from '@/app/(vault)/gifts';
import OverviewScreen from '@/app/(vault)/overview';
import PeopleScreen from '@/app/(vault)/people';
import RecoveryKeyView from '@/app/(vault)/recovery-key';
import SecurityScreen from '@/app/(vault)/security';
import SettingsScreen from '@/app/(vault)/settings';
import RootLayout from '@/app/_layout';
import RestoreRoute from '@/app/restore';
import SetupLayout from '@/app/setup/_layout';
import CreateVaultScreen from '@/app/setup/index';
import RecoveryKeyScreen from '@/app/setup/recovery';
import UnlockLayout from '@/app/unlock/_layout';
import UnlockScreen from '@/app/unlock/index';

/** Render the real layouts and screens, routed the way the app routes them. */
export const renderApp = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: RootLayout,
      '(vault)/_layout': VaultLayout,
      '(vault)/index': WalletScreen,
      '(vault)/card/[id]': CardScreen,
      '(vault)/card/edit': CardEditScreen,
      '(vault)/card/history': PaymentHistoryScreen,
      '(vault)/account/[id]': AccountScreen,
      '(vault)/account/edit': AccountEditScreen,
      '(vault)/settings': SettingsScreen,
      '(vault)/security': SecurityScreen,
      '(vault)/people': PeopleScreen,
      '(vault)/backup': BackupScreen,
      '(vault)/archived': ArchivedScreen,
      '(vault)/banks': BanksScreen,
      '(vault)/gift-brands': GiftBrandsScreen,
      '(vault)/bank/[id]': BankScreen,
      '(vault)/change-password': ChangePasswordScreen,
      '(vault)/gifts': GiftsScreen,
      '(vault)/overview': OverviewScreen,
      '(vault)/gift/[id]': GiftScreen,
      '(vault)/gift/edit': GiftEditScreen,
      '(vault)/recovery-key': RecoveryKeyView,
      restore: RestoreRoute,
      'unlock/_layout': UnlockLayout,
      'unlock/index': UnlockScreen,
      'setup/_layout': SetupLayout,
      'setup/index': CreateVaultScreen,
      'setup/recovery': RecoveryKeyScreen,
    },
    { initialUrl },
  );

/** The wallet is showing. */
export async function expectWallet() {
  expect(await screen.findByRole('header', { name: 'Banks' })).toBeOnTheScreen();
  expect(screen.queryByText('Locked')).toBeNull();
}
